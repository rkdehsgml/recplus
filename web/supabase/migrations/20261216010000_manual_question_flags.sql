-- Editorial notes stay out of the public catalog, version snapshots and backups.
create table private.game_question_flags (
  game_id text primary key references public.games(id) on delete cascade
);
revoke all on private.game_question_flags from public, anon, authenticated;

create function public.admin_question_flags()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_game_admin() then raise exception 'admin_required'; end if;
  return (select coalesce(jsonb_agg(game_id),'[]'::jsonb) from private.game_question_flags);
end $$;

create function public.set_question_flag(p_game text, p_expected timestamptz,
  p_previous boolean, p_flag boolean, p_hide boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_game_admin() then raise exception 'admin_required'; end if;
  if p_flag is null or p_hide is null or (p_hide and not p_flag) then
    raise exception 'invalid_flag';
  end if;
  perform 1 from public.games where id=p_game and source='official' and trashed_at is null
    and updated_at=p_expected for update;
  if not found or p_previous is distinct from
    (exists(select 1 from private.game_question_flags where game_id=p_game)) then
    raise exception 'flag_conflict';
  end if;
  if p_flag then
    insert into private.game_question_flags values(p_game) on conflict do nothing;
  else
    delete from private.game_question_flags where game_id=p_game;
  end if;
  if p_hide then
    update public.games set moderation_status='draft',visibility='private',reviewed_at=now()
      where id=p_game and moderation_status='published';
    if not found then raise exception 'flag_conflict'; end if;
  end if;
  return p_flag;
end $$;

revoke all on function public.admin_question_flags(), public.set_question_flag(text,timestamptz,boolean,boolean,boolean) from public, anon;
grant execute on function public.admin_question_flags(), public.set_question_flag(text,timestamptz,boolean,boolean,boolean) to authenticated;
