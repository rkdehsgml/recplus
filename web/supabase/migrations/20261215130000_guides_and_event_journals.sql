-- Editorial overrides preserve the imported catalog and allow intentionally empty lists.
create table public.game_guides (
  game_id text primary key references public.games(id) on delete cascade,
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 120000),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.game_guides enable row level security;
revoke all on public.game_guides from public, anon, authenticated;
grant select on public.game_guides to anon, authenticated;
grant insert, update on public.game_guides to authenticated;
create policy "read published guides" on public.game_guides for select to anon, authenticated
using (exists (select 1 from public.games g where g.id = game_id and g.source = 'official'
  and g.visibility = 'public' and g.moderation_status = 'published'));
create policy "edit official guides" on public.game_guides for all to authenticated
using ((select private.is_game_admin()))
with check ((select private.is_game_admin()) and exists (
  select 1 from public.games g where g.id = game_id and g.source = 'official'
));
create trigger stamp_game_guides before update on public.game_guides
for each row execute function public.set_updated_at();

-- Owner-only notebook. Independent from the moderated game_reviews pilot.
create table public.event_journal_entries (
  plan_id uuid not null references public.event_plans(id) on delete cascade,
  entry_key text not null check (entry_key = 'overview' or entry_key ~ '^[a-f0-9-]{36}$'),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 500000),
  updated_at timestamptz not null default now(),
  primary key (plan_id,entry_key)
);
alter table public.event_journal_entries enable row level security;
revoke all on public.event_journal_entries from public, anon, authenticated;
grant select, insert, update on public.event_journal_entries to authenticated;
create policy "own event journal" on public.event_journal_entries for all to authenticated
using (owner_id = (select auth.uid()) and exists (
  select 1 from public.event_plans p where p.id = plan_id and p.owner_id = (select auth.uid())
));
create trigger stamp_event_journal_entries before update on public.event_journal_entries
for each row execute function public.set_updated_at();

-- Keep schedule and per-game mode in the same transaction as the revisioned plan.
alter table public.event_plans add column scheduled_for date;
alter table public.event_plan_games add column play_mode text check (play_mode in ('team','personal'));
create function public.save_event_plan_details(p_plan jsonb,p_expected_revision integer,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
  plan uuid;
begin
  result := public.save_event_plan(p_plan,p_expected_revision,p_request_id);
  if coalesce((result->>'reused')::boolean,false) then return result; end if;
  plan := (result->>'id')::uuid;
  update public.event_plans set scheduled_for = nullif(p_plan->>'scheduled_for','')::date
    where id = plan and owner_id = auth.uid() and revision = (result->>'revision')::integer;
  if not found then raise exception 'plan_not_found'; end if;
  update public.event_plan_games g set play_mode = item->>'play_mode'
    from jsonb_array_elements(p_plan->'games') item
    where g.event_plan_id = plan and g.plan_item_id = (item->>'plan_item_id')::uuid;
  return result;
end;
$$;
revoke all on function public.save_event_plan_details(jsonb,integer,uuid) from public,anon;
grant execute on function public.save_event_plan_details(jsonb,integer,uuid) to authenticated;

-- Only allow the precise owner-initiated restore transition on archived plans.
create or replace function private.prevent_archived_event_plan_mutation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.archived_at is not null and not (
    new.archived_at is null and old.owner_id is not distinct from auth.uid()
    and new.revision = old.revision + 1
    and (to_jsonb(new) - array['archived_at','revision','updated_at'])
      = (to_jsonb(old) - array['archived_at','revision','updated_at'])
  ) then raise exception 'event_plan_archived'; end if;
  return new;
end;
$$;

create function public.restore_event_plan(p_event_plan_id uuid, p_expected_revision integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  restored integer;
begin
  update public.event_plans set archived_at = null, revision = revision + 1
  where id = p_event_plan_id and owner_id = auth.uid()
    and archived_at is not null and revision = p_expected_revision
  returning revision into restored;
  if not found then raise exception 'restore_conflict'; end if;
  return restored;
end;
$$;
revoke all on function public.restore_event_plan(uuid,integer) from public,anon;
grant execute on function public.restore_event_plan(uuid,integer) to authenticated;
