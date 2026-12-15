-- Store binary objects separately. A media row identifies one immutable file.
create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  object_path text not null unique check (length(btrim(object_path)) > 0),
  sha256 text not null unique check (sha256 ~ '^[a-f0-9]{64}$'),
  title text not null check (length(btrim(title)) between 1 and 200),
  kind text not null check (kind in ('image','audio','video')),
  mime_type text not null check (split_part(mime_type, '/', 1) = kind),
  size_bytes bigint not null check (size_bytes > 0),
  duration_ms integer check (duration_ms > 0),
  width_px integer check (width_px > 0),
  height_px integer check (height_px > 0),
  artist text,
  release_year integer check (release_year between 1000 and 9999),
  source_url text,
  rights_note text,
  state text not null default 'pending' check (state in ('pending','ready','archived')),
  created_at timestamptz not null default now(),
  check (state <> 'ready' or nullif(btrim(rights_note),'') is not null),
  check ((kind = 'image') = (duration_ms is null)),
  check (kind = 'audio' or (width_px is not null and height_px is not null))
);
create index media_library on public.media_assets(kind,state,created_at desc);

-- One asset may be used at different offsets for the question, hints and reveal.
create table public.game_item_media (
  item_id text not null references public.game_items(id) on delete cascade,
  stage text not null check (stage in ('question','hint','answer')),
  position integer not null default 0 check (position >= 0),
  asset_id uuid not null references public.media_assets(id) on delete restrict,
  start_ms integer not null default 0 check (start_ms >= 0),
  clip_ms integer check (clip_ms > 0),
  zoom numeric(5,2) check (zoom between 1 and 100),
  mosaic_steps integer check (mosaic_steps between 1 and 100),
  alt_text text,
  primary key (item_id,stage,position)
);
create index media_usage on public.game_item_media(asset_id);

create function private.validate_media_link() returns trigger
language plpgsql set search_path = '' as $$
declare
  asset public.media_assets;
begin
  select * into strict asset from public.media_assets where id=new.asset_id for share;
  if asset.kind = 'image' then
    if new.start_ms <> 0 or new.clip_ms is not null then raise exception 'image_has_no_timeline'; end if;
  elsif new.start_ms >= asset.duration_ms or new.start_ms::bigint + coalesce(new.clip_ms,0) > asset.duration_ms
    or new.zoom is not null or new.mosaic_steps is not null then
    raise exception 'invalid_clip';
  end if;
  return new;
end;
$$;
create trigger check_media_link before insert or update on public.game_item_media
for each row execute function private.validate_media_link();

-- Keep canonical game_items.answer for existing clients.
create table public.game_item_answers (
  item_id text not null references public.game_items(id) on delete cascade,
  alias text not null check (length(btrim(alias)) between 1 and 300),
  primary key (item_id,alias)
);
alter table public.media_assets enable row level security;
alter table public.game_item_media enable row level security;
alter table public.game_item_answers enable row level security;
revoke all on public.media_assets, public.game_item_media, public.game_item_answers from public, anon, authenticated;
grant select,insert on public.media_assets to authenticated;
grant update(title,artist,release_year,source_url,rights_note,state) on public.media_assets to authenticated;
grant select,insert,update,delete on public.game_item_media, public.game_item_answers to authenticated;
create policy media_admin on public.media_assets for all to authenticated
  using ((select private.is_game_admin())) with check ((select private.is_game_admin()));
create policy media_link_admin on public.game_item_media for all to authenticated
  using ((select private.is_game_admin())) with check ((select private.is_game_admin()));
create policy answer_admin on public.game_item_answers for all to authenticated
  using ((select private.is_game_admin())) with check ((select private.is_game_admin()));
