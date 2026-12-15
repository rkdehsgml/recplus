-- Private Supabase Storage bucket. Only finalized, linked assets are playable.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('game-media','game-media',false,26214400,
  array['image/jpeg','image/webp','image/png','audio/mpeg','audio/wav','audio/mp4','audio/ogg']);

create function public.play_item_media(p_item text)
returns table (stage text, media_position integer, kind text, object_path text, start_ms integer, clip_ms integer)
language sql stable security definer set search_path = '' as $$
  select m.stage,m.position,a.kind,a.object_path,m.start_ms,m.clip_ms
  from public.game_item_media m
  join public.media_assets a on a.id=m.asset_id
  join public.game_items i on i.id=m.item_id
  join public.games g on g.id=i.game_id
  where i.id=p_item and g.source='official' and g.visibility='public'
    and g.moderation_status='published' and a.state='ready' and a.kind in ('audio','image')
  order by m.stage,m.position
$$;
revoke all on function public.play_item_media(text) from public;
grant execute on function public.play_item_media(text) to anon, authenticated;

create function private.playable_media(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.media_assets a
    join public.game_item_media m on m.asset_id=a.id
    join public.game_items i on i.id=m.item_id
    join public.games g on g.id=i.game_id
    where a.object_path=path and a.state='ready' and a.kind in ('audio','image')
      and g.source='official' and g.visibility='public' and g.moderation_status='published'
  )
$$;
revoke all on function private.playable_media(text) from public;
grant execute on function private.playable_media(text) to anon, authenticated;

create policy game_media_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id='game-media' and (select private.is_game_admin()));
create policy game_media_admin_read on storage.objects for select to authenticated
  using (bucket_id='game-media' and (select private.is_game_admin()));
create policy game_media_play on storage.objects for select to anon,authenticated
  using (bucket_id='game-media' and private.playable_media(name));
