-- Run against a seeded test DB in an authenticated administrator session.
-- No durable writes. Exercise the same RPCs as the editor.
begin;
do $$
declare
  actor uuid := auth.uid();
  r jsonb;
  after_save jsonb;
  body jsonb;
  v uuid;
  gid text := 'balance';
  pack uuid := gen_random_uuid();
  member text;
begin
  r := public.studio_catalog(actor,gid)->0;
  if r is null or r->>'version' is not null then raise exception 'requires a clean test game'; end if;
  member := r#>>'{live,items,0,id}';
  if member is null then raise exception 'requires seed items'; end if;
  body := jsonb_set(r->'live','{game,name}','"작업본 확인"');
  body := jsonb_set(body,'{groups}',jsonb_build_array(jsonb_build_object(
    'id',pack,'kind','pack','name','Test','members',jsonb_build_array(member))));
  v := public.studio_save(actor,gid,r->>'base',null,body);
  if v is distinct from public.studio_save(actor,gid,r->>'base',null,body) then raise exception 'retry'; end if;
  after_save := public.studio_catalog(actor,gid)->0;
  if after_save->'live' is distinct from r->'live' then raise exception 'draft leaked'; end if;
  begin
    perform public.studio_save(actor,gid,r->>'base',null,r->'live');
    raise exception 'stale write accepted';
  exception when others then if sqlerrm<>'draft_conflict' then raise; end if;
  end;
  perform public.studio_publish(actor,gid,r->>'base',v,(r->>'updated')::timestamptz);
  after_save := public.studio_catalog(actor,gid)->0;
  if after_save#>>'{live,game,name}' is distinct from '작업본 확인'
    or after_save#>>'{live,groups,0,members,0}' is distinct from member
    or after_save->>'version' is not null then raise exception 'publish failed'; end if;
end $$;
rollback;
