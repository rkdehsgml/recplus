-- Run against a disposable database after applying migrations.
begin;
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
insert into auth.users(id,email) values (auth.uid(), auth.uid()::text || '@example.test');
set local role authenticated;
do $$
declare
  account uuid := auth.uid();
  v1 uuid := gen_random_uuid();
  v2 uuid := gen_random_uuid();
  v3 uuid := gen_random_uuid();
  body jsonb := '{"id":"test","slots":[{"id":"balance","name":"밸런스 게임"}]}';
  changed jsonb := '{"id":"test","slots":[]}';
  snapshot jsonb;
begin
  if has_function_privilege('anon','public.sync_event_draft(uuid,uuid,uuid,jsonb)','execute')
    or has_table_privilege('authenticated','public.event_drafts','select') then
    raise exception 'Unexpected access to event drafts';
  end if;
  begin
    perform public.sync_event_draft(gen_random_uuid(),null,null,null);
    raise exception 'Cross-account access allowed';
  exception when insufficient_privilege then null;
  end;

  snapshot := public.sync_event_draft(account,null,v1,body);
  if snapshot->'draft' is distinct from body then raise exception 'Create failed'; end if;
  if public.sync_event_draft(account,null,v1,body) is distinct from snapshot then
    raise exception 'Replay failed';
  end if;
  snapshot := public.sync_event_draft(account,v1,v2,changed);
  if snapshot->'draft' is distinct from changed then raise exception 'Update failed'; end if;
  if public.sync_event_draft(account,v1,gen_random_uuid(),body) is distinct from snapshot then
    raise exception 'Stale device overwrote newer data';
  end if;
  snapshot := public.sync_event_draft(account,v2,v3,null);
  if snapshot->'draft' is distinct from 'null'::jsonb or (snapshot->>'version')::uuid is distinct from v3
    or public.sync_event_draft(account,v1,gen_random_uuid(),body) is distinct from snapshot then
    raise exception 'Deleted draft restored by an old device';
  end if;
end;
$$;
rollback;
