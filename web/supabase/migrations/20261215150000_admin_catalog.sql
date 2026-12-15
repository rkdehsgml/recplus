-- Keep historical game versions and event references intact.
alter table public.games add column trashed_at timestamptz,
  add constraint trash_is_private check (trashed_at is null or
    (source = 'official' and visibility = 'private' and moderation_status = 'archived'));

-- A committed receipt survives a lost response and subsequent edits to the game.
create table private.admin_game_creations (
  game_id text primary key references public.games(id) on delete restrict,
  actor uuid not null,
  fingerprint text not null
);
revoke all on private.admin_game_creations from public, anon, authenticated;

create function public.create_official_game_once(p_actor uuid, p_game jsonb, p_items jsonb, p_publish boolean)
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
  perform public.save_admin_game(p_game,p_items,p_publish);
  insert into private.admin_game_creations values (gid,p_actor,digest);
  return gid;
end;
$$;
revoke all on function public.create_official_game_once(uuid,jsonb,jsonb,boolean) from public, anon;
grant execute on function public.create_official_game_once(uuid,jsonb,jsonb,boolean) to authenticated;

create function public.copy_official_game(p_id text, p_updated timestamptz)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  original public.games;
  gid text := 'official-' || gen_random_uuid();
begin
  if not coalesce(private.is_game_admin(),false) then raise exception 'admin required'; end if;
  select * into strict original from public.games where id=p_id and updated_at=p_updated
    and source='official' and trashed_at is null for update;
  perform public.save_admin_game(to_jsonb(original) || jsonb_build_object(
    'id',gid,'name',left(original.name,94) || ' 복사본'), '[]', false);
  insert into public.game_items(id,game_id,kind,prompt,answer,hint,position,category,difficulty)
    select gen_random_uuid()::text,gid,kind,prompt,answer,hint,position,category,difficulty
    from public.game_items where game_id=p_id;
  return gid;
end;
$$;
revoke all on function public.copy_official_game(text,timestamptz) from public, anon;
grant execute on function public.copy_official_game(text,timestamptz) to authenticated;
