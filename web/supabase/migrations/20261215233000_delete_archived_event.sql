-- Account plans can only be removed by their owner after a separate archive.
create function public.delete_archived_event_plan(p_event_plan_id uuid, p_expected_revision integer)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.event_plans
    where id = p_event_plan_id and owner_id = auth.uid()
      and archived_at is not null and revision = p_expected_revision
    for update;
  if not found then raise exception 'archived_plan_conflict'; end if;

  -- Protected run/audit records must retain their original plan reference.
  if exists (select 1 from public.event_runs where event_plan_id = p_event_plan_id) then
    raise exception 'protected_run_history';
  end if;
  delete from public.event_plan_command_receipts where event_plan_id = p_event_plan_id;
  -- Plan games, play sessions and journal entries have cascading foreign keys.
  delete from public.event_plans where id = p_event_plan_id and owner_id = auth.uid();
  if not found then raise exception 'archived_plan_conflict'; end if;
  return p_event_plan_id;
end;
$$;
revoke all on function public.delete_archived_event_plan(uuid,integer) from public,anon;
grant execute on function public.delete_archived_event_plan(uuid,integer) to authenticated;
