-- One shared draft per official game. Access only via admin-checked RPCs.
create table private.game_drafts (
  game_id text primary key references public.games(id) on delete cascade,
  base text not null, version uuid not null default gen_random_uuid(),
  body jsonb not null, editor uuid not null, saved_at timestamptz not null default now()
);
-- Game-specific, many-to-many classification. Membership is not an entitlement.
create unique index item_game_pair on public.game_items(game_id,id);
create table private.question_groups (
  game_id text references public.games(id) on delete cascade,
  id uuid not null, kind text not null check(kind in ('tag','pack')),
  name text not null check(length(btrim(name)) between 1 and 60),
  primary key(game_id,id), unique(game_id,kind,name)
);
create table private.question_members (
  game_id text not null, group_id uuid not null, item_id text not null,
  primary key(game_id,group_id,item_id),
  foreign key(game_id,group_id) references private.question_groups on delete cascade,
  foreign key(game_id,item_id) references public.game_items(game_id,id) on delete cascade
);
create index question_members_item on private.question_members(game_id,item_id);
-- Immutable history can later anchor a contributor attribution or an unlocked pack edition.
create table private.game_releases (
  id uuid primary key default gen_random_uuid(), game_id text not null references public.games(id),
  draft_version uuid not null, publisher uuid not null, published_at timestamptz not null default now(),
  content jsonb not null, unique(game_id,draft_version)
);
-- A pack keeps a stable identity across renames. A sale or grant can reference
-- a specific edition without depending on mutable membership or the pack name.
create table private.pack_editions (
  id uuid primary key default gen_random_uuid(),
  release_id uuid not null references private.game_releases(id),
  pack_id uuid not null, name text not null, item_ids text[] not null,
  unique(release_id,pack_id)
);
create index pack_editions_history on private.pack_editions(pack_id,release_id);
revoke all on private.pack_editions from public,anon,authenticated;
revoke all on private.game_drafts,private.question_groups,private.question_members,private.game_releases from public,anon,authenticated;

alter function private.official_content(text) rename to base_game_content;
create function private.official_content(p_game text) returns jsonb language sql stable set search_path='' as $$
  select private.base_game_content(p_game) || jsonb_build_object('groups',coalesce((
    select jsonb_agg(jsonb_build_object('id',g.id,'kind',g.kind,'name',g.name,'members',
      coalesce((select jsonb_agg(item_id order by item_id) from private.question_members m
        where m.game_id=g.game_id and m.group_id=g.id),'[]')) order by g.kind,g.name)
    from private.question_groups g where g.game_id=p_game),'[]'))
$$;
revoke all on function private.official_content(text) from public,anon,authenticated;

create function private.studio_record(gid text) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',g.id,'live',s.content,'base',md5(s.content::text),
    'status',g.moderation_status,'updated',g.updated_at,'version',d.version,
    'draft',d.body,'stale',coalesce(d.base<>md5(s.content::text),false),
    'flagged',exists(select 1 from private.game_question_flags f where f.game_id=g.id))
  from public.games g left join private.game_drafts d on d.game_id=g.id
    cross join lateral (select private.official_content(g.id) content offset 0) s
  where g.id=gid and g.source='official' and g.trashed_at is null
$$;
revoke all on function private.studio_record(text) from public,anon,authenticated;

create function public.studio_catalog(p_owner uuid,p_game text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is distinct from p_owner or not private.is_game_admin() then raise exception 'admin_required'; end if;
  return (select coalesce(jsonb_agg(private.studio_record(id) order by name),'[]') from public.games
    where source='official' and trashed_at is null and (p_game is null or id=p_game));
end $$;

create function public.studio_save(p_owner uuid,p_game text,p_base text,p_version uuid,p_body jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare d private.game_drafts; v uuid;
begin
  if auth.uid() is distinct from p_owner or not private.is_game_admin() then raise exception 'admin_required'; end if;
  perform 1 from public.games where id=p_game and source='official' and trashed_at is null for update;
  if not found or md5(private.official_content(p_game)::text) is distinct from p_base then raise exception 'draft_conflict'; end if;
  select * into d from private.game_drafts where game_id=p_game;
  if d.body=p_body and d.base=p_base then return d.version; end if;
  if d.version is distinct from p_version then raise exception 'draft_conflict'; end if;
  if p_body#>>'{game,id}' is distinct from p_game or jsonb_typeof(p_body->'items') is distinct from 'array'
     or jsonb_typeof(p_body->'groups') is distinct from 'array'
     or jsonb_typeof(p_body->'links') is distinct from 'array' then raise exception 'invalid_draft'; end if;
  insert into private.game_drafts(game_id,base,body,editor) values(p_game,p_base,p_body,p_owner)
    on conflict(game_id) do update set version=gen_random_uuid(),base=p_base,body=p_body,editor=p_owner,saved_at=now()
    returning version into v;
  return v;
end $$;

create function public.studio_publish(p_owner uuid,p_game text,p_base text,p_version uuid,p_updated timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d private.game_drafts; live jsonb; g public.games; b jsonb; release_id uuid;
begin
  if auth.uid() is distinct from p_owner or not private.is_game_admin() then raise exception 'admin_required'; end if;
  perform 1 from public.games where id=p_game and source='official' and trashed_at is null and updated_at=p_updated for update;
  if not found then raise exception 'draft_conflict'; end if;
  select * into d from private.game_drafts where game_id=p_game;
  live := private.official_content(p_game);
  if d.version is distinct from p_version or md5(live::text) is distinct from p_base
    or (d.version is not null and d.base<>p_base) then raise exception 'draft_conflict'; end if;
  b := coalesce(d.body,live);
  g := jsonb_populate_record(null::public.games,b->'game');
  if nullif(btrim(g.name),'') is null or nullif(btrim(g.description),'') is null or
    exists(select from jsonb_array_elements(b->'items') i where nullif(btrim(i->>'prompt'),'') is null)
    or exists(select from jsonb_array_elements(b->'links') l where not exists(
      select from jsonb_array_elements(b->'items') i where i->>'id'=l->>'item_id'))
    then raise exception 'invalid_content'; end if;
  insert into private.catalog_backups(created_by,reason,payload)
    values(p_owner,'before_publish',jsonb_build_object(p_game,live));
  update public.games set name=g.name, description=g.description, host_script=g.host_script,
    rule_steps=g.rule_steps, archetype=g.archetype, phase=g.phase, energy=g.energy, mode=g.mode,
    duration_minutes=g.duration_minutes, places=g.places, people_min=g.people_min, people_max=g.people_max,
    recommended_teams_min=g.recommended_teams_min,recommended_teams_max=g.recommended_teams_max,
    contexts=g.contexts, preparations=g.preparations, difficulty=g.difficulty, origin=g.origin, series=g.series,
    visibility='public',moderation_status='published',published_at=now(),reviewed_at=now()
    where id=p_game;
  if d.version is not null then
    delete from public.game_items i where game_id=p_game and not exists
      (select from jsonb_array_elements(b->'items') j where j->>'id'=i.id);
    if exists(select from jsonb_array_elements(b->'items') j join public.game_items i on i.id=j->>'id'
      where i.game_id<>p_game) then raise exception 'foreign_item'; end if;
    insert into public.game_items(id,game_id,kind,prompt,answer,hint,category,difficulty,position)
      select j->>'id',p_game,(j->>'kind')::public.game_item_kind,j->>'prompt',nullif(j->>'answer',''),
        nullif(j->>'hint',''),nullif(j->>'category',''),nullif(j->>'difficulty',''),n-1
      from jsonb_array_elements(b->'items') with ordinality as r(j,n)
      on conflict(id) do update set kind=excluded.kind,prompt=excluded.prompt,answer=excluded.answer,
        hint=excluded.hint,category=excluded.category,difficulty=excluded.difficulty,position=excluded.position
        where game_items.game_id=p_game;
    delete from public.game_item_media m using public.game_items i where i.game_id=p_game and i.id=m.item_id;
    insert into public.game_item_media select m.* from jsonb_populate_recordset(null::public.game_item_media,b->'links') m
      join public.game_items i on i.id=m.item_id and i.game_id=p_game;
    delete from public.game_item_answers a using public.game_items i where i.game_id=p_game and i.id=a.item_id;
    insert into public.game_item_answers select a.* from jsonb_populate_recordset(null::public.game_item_answers,b->'answers') a
      join public.game_items i on i.id=a.item_id and i.game_id=p_game;
    if b->'appearances' is distinct from live->'appearances' then
      delete from public.game_appearances where game_id=p_game;
      insert into public.game_appearances select * from jsonb_populate_recordset(null::public.game_appearances,b->'appearances')
        where game_id=p_game;
    end if;
    if b#>'{guide,body}' is null then delete from public.game_guides where game_id=p_game;
    else
      insert into public.game_guides(game_id,body) values(p_game,b#>'{guide,body}')
        on conflict(game_id) do update set body=excluded.body,revision=game_guides.revision+1;
    end if;
    delete from private.question_groups where game_id=p_game;
    insert into private.question_groups(game_id,id,kind,name)
      select p_game,(j->>'id')::uuid,j->>'kind',btrim(j->>'name') from jsonb_array_elements(b->'groups') j;
    insert into private.question_members(game_id,group_id,item_id)
      select p_game,(j->>'id')::uuid,m from jsonb_array_elements(b->'groups') j
      cross join lateral jsonb_array_elements_text(j->'members') m;
    delete from private.game_drafts where game_id=p_game;
  end if;
  insert into private.game_releases(game_id,draft_version,publisher,content)
    values(p_game,coalesce(p_version,gen_random_uuid()),p_owner,private.official_content(p_game)) returning id into release_id;
  insert into private.pack_editions(release_id,pack_id,name,item_ids)
    select release_id,q.id,q.name,array(select m.item_id from private.question_members m
      join public.game_items i on i.id=m.item_id
      where m.game_id=p_game and m.group_id=q.id order by i.position,i.id)
    from private.question_groups q where q.game_id=p_game and q.kind='pack';
  return jsonb_build_object('release',release_id);
end $$;
revoke all on function public.studio_catalog(uuid,text), public.studio_save(uuid,text,text,uuid,jsonb),
 public.studio_publish(uuid,text,text,uuid,timestamptz) from public,anon;
grant execute on function public.studio_catalog(uuid,text), public.studio_save(uuid,text,text,uuid,jsonb),
 public.studio_publish(uuid,text,text,uuid,timestamptz) to authenticated;

-- Restore into drafts. Preserve overwritten work as a separate backup.
create or replace function public.admin_restore(p_id uuid,p_game text,p_token text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare src jsonb; prev jsonb; token text; bid uuid; e record; changed integer;
begin
  if not private.is_game_admin() then raise exception 'admin_required'; end if;
  select payload into strict src from private.catalog_backups where id=p_id;
  if p_game is not null then
    if not src ? p_game then raise exception 'unknown_game'; end if;
    src:=jsonb_build_object(p_game,src->p_game);
  end if;
  perform 1 from public.games where source='official' and src ? id order by id for update;
  select jsonb_object_agg(g.id,coalesce(d.body,private.official_content(g.id))) into prev
    from public.games g left join private.game_drafts d on d.game_id=g.id
    where src ? g.id and g.source='official';
  token:=md5(p_id::text||prev::text);
  select count(*) into changed from jsonb_each(src) where value is distinct from prev->key;
  if p_token is null then return jsonb_build_object('token',token,'changed',changed,
    'current_items',(select sum(jsonb_array_length(value->'items')) from jsonb_each(prev))); end if;
  if token is distinct from p_token then raise exception 'restore_conflict'; end if;
  insert into private.catalog_backups(created_by,reason,payload) values(auth.uid(),'before_restore',prev) returning id into bid;
  for e in select * from jsonb_each(src) loop
    if prev->e.key=e.value then continue; end if;
    insert into private.game_drafts(game_id,base,body,editor)
      values(e.key,md5(private.official_content(e.key)::text),'{"groups":[]}'::jsonb||e.value,auth.uid())
      on conflict(game_id) do update set body=excluded.body,base=excluded.base,editor=auth.uid(),version=gen_random_uuid(),saved_at=now();
  end loop;
  return jsonb_build_object('restored',changed,'backup_id',bid);
end $$;

-- Block legacy browser writes even from old open tabs. Status-only withdrawal stays available.
create function private.enforce_studio() returns trigger language plpgsql set search_path='' as $$
begin
  if current_user in ('anon','authenticated') then
    if tg_table_name='games' then
      if tg_op='UPDATE' and (old.source='official' or new.source='official') and
        ((new.moderation_status='published' and old.moderation_status<>'published')
        or (to_jsonb(new)-array['visibility','moderation_status','trashed_at','reviewed_at','updated_at'])
          is distinct from (to_jsonb(old)-array['visibility','moderation_status','trashed_at','reviewed_at','updated_at']))
        then raise exception 'studio_required'; end if;
      if tg_op='INSERT' and new.source='official' and new.moderation_status='published' then raise exception 'studio_required'; end if;
      if tg_op='DELETE' and old.source='official' then raise exception 'studio_required'; end if;
    elsif exists(select 1 from public.games where source='official' and
      id in (case when tg_op<>'INSERT' then old.game_id end,case when tg_op<>'DELETE' then new.game_id end)) then
      raise exception 'studio_required';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create trigger require_studio before insert or update or delete on public.games
 for each row execute function private.enforce_studio();
create trigger require_studio before insert or update or delete on public.game_items
 for each row execute function private.enforce_studio();
revoke insert,update,delete on public.game_item_media,public.game_item_answers,public.game_guides from authenticated;
alter function public.copy_official_game(text,timestamptz) security definer;

create or replace function public.create_official_game_once(p_actor uuid, p_game jsonb, p_items jsonb, p_publish boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  gid text := p_game->>'id';
  digest text := md5(jsonb_build_array(p_game,p_items,p_publish)::text);
begin
  if auth.uid() is null or auth.uid() is distinct from p_actor or not coalesce(private.is_game_admin(),false)
    then raise exception 'admin required'; end if;
  if gid is null or gid !~ '^official-[0-9a-f-]{36}$' then raise exception 'invalid game id'; end if;
  perform pg_advisory_xact_lock(hashtextextended(gid,0));
  if exists (select from private.admin_game_creations where game_id=gid and actor=p_actor and fingerprint=digest)
    then return gid; end if;
  if exists (select from public.games where id=gid) then raise exception 'creation_conflict'; end if;
  perform public.save_admin_game(p_game,p_items,false);
  insert into private.admin_game_creations values (gid,p_actor,digest);
  return gid;
end;
$$;
