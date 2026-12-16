-- Keep the version even after clearing a draft so a stale device cannot recreate it.
create table public.event_drafts (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  version uuid not null,
  body jsonb,
  updated_at timestamptz not null default now(),
  constraint event_draft_shape check (body is null or (
    jsonb_typeof(body) = 'object' and body ?& array['id','slots'] and
    jsonb_typeof(body->'id') = 'string' and jsonb_typeof(body->'slots') = 'array'
    and octet_length(body::text) <= 1048576
  ))
);
alter table public.event_drafts enable row level security;
revoke all on public.event_drafts from public, anon, authenticated;

-- A null mutation is a read. A non-null mutation with a null body is a deletion.
create function public.sync_event_draft(p_owner uuid, p_base uuid, p_mutation uuid, p_body jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_draft public.event_drafts%rowtype;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'Invalid draft owner' using errcode = '42501';
  end if;
  if p_mutation is not null then
    if p_base is null then
      insert into public.event_drafts(owner_id, version, body)
        values (p_owner, p_mutation, p_body) on conflict (owner_id) do nothing;
    elsif p_base <> p_mutation then
      update public.event_drafts set version = p_mutation, body = p_body, updated_at = now()
        where owner_id = p_owner and version = p_base;
    end if;
  end if;
  select * into current_draft from public.event_drafts where owner_id = p_owner;
  return jsonb_build_object('version', current_draft.version, 'draft', current_draft.body);
end;
$$;
revoke all on function public.sync_event_draft(uuid,uuid,uuid,jsonb) from public, anon;
grant execute on function public.sync_event_draft(uuid,uuid,uuid,jsonb) to authenticated;
