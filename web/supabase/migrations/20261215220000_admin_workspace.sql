-- Keep raw journals and reversible snapshots out of the public API.
create table private.catalog_backups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null,
  reason text not null,
  payload jsonb not null
);
revoke all on private.catalog_backups from public, anon, authenticated;
create index catalog_backup_time on private.catalog_backups(created_at desc);

create function private.official_content(p_game text)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'game',to_jsonb(g) - array['updated_at','created_at','revision','current_version_id','moderation_status',
      'visibility','trashed_at','published_at','reviewed_at'],
    'items',coalesce((select jsonb_agg(to_jsonb(i) order by i.position,i.id)
      from public.game_items i where i.game_id=g.id),'[]'),
    'guide',(select jsonb_build_object('body',d.body) from public.game_guides d where d.game_id=g.id),
    'appearances',coalesce((select jsonb_agg(to_jsonb(a) order by a.id)
      from public.game_appearances a where a.game_id=g.id),'[]'),
    'links',coalesce((select jsonb_agg(to_jsonb(m) order by m.item_id,m.stage,m.position)
      from public.game_item_media m join public.game_items i on i.id=m.item_id where i.game_id=g.id),'[]'),
    'answers',coalesce((select jsonb_agg(to_jsonb(a) order by a.item_id,a.alias)
      from public.game_item_answers a join public.game_items i on i.id=a.item_id where i.game_id=g.id),'[]')
  ) from public.games g where g.id=p_game and g.source='official'
$$;
revoke all on function private.official_content(text) from public,anon,authenticated;

create function public.admin_backup(p_game text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
  snapshot jsonb;
begin
  if not private.is_game_admin() then raise exception 'admin_required'; end if;
  select jsonb_object_agg(id,private.official_content(id)) into snapshot
    from public.games where source='official' and (p_game is null or id=p_game);
  if snapshot is null then raise exception 'no_games'; end if;
  insert into private.catalog_backups(created_by,reason,payload)
    values(auth.uid(),'manual',snapshot) returning id into result;
  return result;
end $$;

create function public.admin_backups(p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_game_admin() then raise exception 'admin_required'; end if;
  if p_id is not null then
    return (select jsonb_build_object('format',1,'created_at',created_at,'games',payload)
      from private.catalog_backups where id=p_id);
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',b.id,'created',b.created_at,'reason',b.reason,'games',(
      select jsonb_agg(jsonb_build_object('id',key,'name',value#>>'{game,name}',
        'count',jsonb_array_length(value->'items')) order by value#>>'{game,name}')
      from jsonb_each(b.payload)
    )) order by b.created_at desc),'[]') from private.catalog_backups b);
end $$;

-- Restore only server-created snapshots. A preview token covers all editable data,
-- including changes to links and classifications that do not bump games.revision.
create function public.admin_restore(p_id uuid,p_game text,p_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  snapshot jsonb;
  previous jsonb;
  token text;
  backup_id uuid;
  entry record;
  g public.games;
  body jsonb;
  restored integer := 0;
begin
  if not private.is_game_admin() then raise exception 'admin_required'; end if;
  select payload into strict snapshot from private.catalog_backups where id=p_id;
  if p_game is not null then
    if not snapshot ? p_game then raise exception 'unknown_game'; end if;
    snapshot := jsonb_build_object(p_game,snapshot->p_game);
  end if;
  if p_token is not null then
    lock table public.games,public.game_items,public.game_guides,public.game_appearances,
      public.game_item_media,public.game_item_answers in share row exclusive mode;
  end if;
  select jsonb_object_agg(key,private.official_content(key)) into previous from jsonb_each(snapshot);
  token := md5(p_id::text || previous::text);
  if p_token is null then
    return jsonb_build_object('token',token,
      'current_items',(select sum(jsonb_array_length(value->'items')) from jsonb_each(previous)),
      'changed',(select count(*) from jsonb_each(snapshot) where value is distinct from previous->key));
  end if;
  if token <> p_token then raise exception 'restore_conflict'; end if;
  insert into private.catalog_backups(created_by,reason,payload)
    values(auth.uid(),'before_restore',previous) returning id into backup_id;
  for entry in select * from jsonb_each(snapshot) loop
    if previous->entry.key = entry.value then continue; end if;
    g := jsonb_populate_record(null::public.games,entry.value->'game');
    update public.games set name=g.name, description=g.description, host_script=g.host_script,
      rule_steps=g.rule_steps, archetype=g.archetype, phase=g.phase, energy=g.energy, mode=g.mode,
      duration_minutes=g.duration_minutes, places=g.places, people_min=g.people_min, people_max=g.people_max,
      recommended_teams_min=g.recommended_teams_min,recommended_teams_max=g.recommended_teams_max,
      contexts=g.contexts, preparations=g.preparations, difficulty=g.difficulty, origin=g.origin, series=g.series
      where id=entry.key and source='official';
    if not found then raise exception 'missing_game'; end if;

    delete from public.game_items where game_id=g.id;
    insert into public.game_items select * from jsonb_populate_recordset(null::public.game_items,entry.value->'items');
    insert into public.game_item_media select * from jsonb_populate_recordset(null::public.game_item_media,entry.value->'links');
    insert into public.game_item_answers select * from jsonb_populate_recordset(null::public.game_item_answers,entry.value->'answers');
    delete from public.game_appearances where game_id=g.id;
    insert into public.game_appearances select * from jsonb_populate_recordset(null::public.game_appearances,entry.value->'appearances');
    body := entry.value#>'{guide,body}';
    if body is null then
      delete from public.game_guides where game_id=g.id;
    else
      insert into public.game_guides(game_id,body) values(g.id,body)
        on conflict(game_id) do update set body=excluded.body, revision=public.game_guides.revision+1;
    end if;
    restored := restored+1;
  end loop;
  return jsonb_build_object('restored',restored,'backup_id',backup_id);
end $$;

create function public.admin_usage(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_game_admin() then raise exception 'admin_required'; end if;
  if p_days is null or p_days not in (0,7,30,90) then raise exception 'invalid_period'; end if;
  return (
    with runs as (
      select plan_id,entry_key,body->'games' as games
      from public.event_journal_entries
      where body->>'kind'='run' and entry_key <> 'overview'
        and jsonb_typeof(body->'games')='array'
        and (p_days=0 or (body->>'date' collate "C" between
          to_char((now()-make_interval(days=>p_days)) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
          and to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
    ), per_run as (
      select plan_id,entry_key,g.id,
        bool_or(card->>'status'='completed') as done,
        bool_or(card->>'status'='skipped') as skipped
      from runs cross join lateral jsonb_array_elements(games) card
      join public.games g on g.id=card->>'id' and (g.source='official' or g.moderation_status='published')
      group by plan_id,entry_key,g.id
    ), totals as (
      select id,count(*) as planned,count(*) filter(where done) as completed,
        count(*) filter(where skipped and not done) as skipped
      from per_run group by id
    )
    select jsonb_build_object('runs',(select count(*) from runs),
      'games',coalesce((select jsonb_agg(to_jsonb(t)) from totals t),'[]'))
  );
end $$;

revoke all on function public.admin_backup(text),public.admin_backups(uuid),
  public.admin_restore(uuid,text,text),public.admin_usage(integer) from public,anon;
grant execute on function public.admin_backup(text),public.admin_backups(uuid),
  public.admin_restore(uuid,text,text),public.admin_usage(integer) to authenticated;
