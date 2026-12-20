-- The Data API exposes the RPC only. Writes run under the same RLS and
-- owner/month lock as save_budget, sharing its version and retry state.
grant update (actual) on finance.budget_lines to authenticated;

create function public.save_budget_actuals(p_month date, p_version int, p_request uuid, p_changes jsonb)
returns int language plpgsql security invoker set search_path = ''
as $$
declare
  budget finance.monthly_budgets;
  payload jsonb := jsonb_build_object('changes',p_changes,'version',p_version);
  changed int;
begin
  if auth.uid() is null or p_month is null or p_request is null or p_version is null
     or jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) = 0 then
    raise exception 'Invalid actuals';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_month::text, 0));
  select * into budget from finance.monthly_budgets where month = p_month;
  if not found then
    raise exception 'Budget changed. Reload the month.';
  end if;
  if budget.last_request = p_request then
    if budget.last_payload <> payload then
      raise exception 'Request ID already used for a different report';
    end if;
    return budget.version;
  end if;
  if budget.version <> p_version then
    raise exception 'Budget changed. Reload the month.';
  end if;

  -- Only explicit null clears a report. A missing key is a malformed request.
  if exists (select 1 from jsonb_array_elements(p_changes) item
    where jsonb_typeof(item) <> 'object' or not (item ? 'actual')
      or jsonb_typeof(item->'actual') not in ('number','null')
      or item - 'id' - 'actual' <> '{}'::jsonb) then
    raise exception 'Invalid actuals';
  end if;
  update finance.budget_lines l set actual = change.actual
    from jsonb_to_recordset(p_changes) as change(id uuid, actual bigint)
    where l.budget_id = budget.id and l.id = change.id and l.kind <> 'savings';
  get diagnostics changed = row_count;
  -- Duplicate, unrelated, and derived line IDs all fail the entire batch.
  if changed <> jsonb_array_length(p_changes) then
    raise exception 'Invalid actuals';
  end if;
  if (select sum(actual) from finance.budget_lines where budget_id = budget.id) > 9007199254740991 then
    raise exception 'Total exceeds the supported amount';
  end if;
  update finance.monthly_budgets set version=budget.version+1, last_request=p_request,
    last_payload=payload where id=budget.id;
  return budget.version + 1;
end
$$;
revoke execute on function public.save_budget_actuals(date,int,uuid,jsonb) from public,anon,service_role;
grant execute on function public.save_budget_actuals(date,int,uuid,jsonb) to authenticated;
