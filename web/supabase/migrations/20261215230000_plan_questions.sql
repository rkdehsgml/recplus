-- Null follows the live pool. An explicit selection belongs to one plan slot.
alter table public.event_plan_games add column selected_item_ids text[]
  check (selected_item_ids is null or (cardinality(selected_item_ids) > 0 and array_position(selected_item_ids,null) is null));

create function public.save_event_plan_questions(p_plan jsonb,p_expected_revision integer,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
begin
  result := public.save_event_plan_details(p_plan,p_expected_revision,p_request_id);
  if coalesce((result->>'reused')::boolean,false) then return result; end if;
  update public.event_plan_games g set selected_item_ids =
    case when nullif(item->'selected_item_ids','null'::jsonb) is not null then
      array(select distinct id from jsonb_array_elements_text(item->'selected_item_ids') as ids(id))
    end
    from public.event_plans p, jsonb_array_elements(p_plan->'games') item
    where p.id = (result->>'id')::uuid and p.owner_id = auth.uid()
      and p.revision = (result->>'revision')::integer and g.event_plan_id = p.id
      and g.plan_item_id = (item->>'plan_item_id')::uuid;
  return result;
end;
$$;
revoke all on function public.save_event_plan_questions(jsonb,integer,uuid) from public,anon;
grant execute on function public.save_event_plan_questions(jsonb,integer,uuid) to authenticated;
