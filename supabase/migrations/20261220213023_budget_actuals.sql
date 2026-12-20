SET local check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.save_budget (
  p_month   date,
  p_version integer,
  p_request uuid,
  p_plan    jsonb,
  p_lines   jsonb
)
  RETURNS integer
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  budget finance.monthly_budgets;
  plan record;
  line record;
  payload jsonb := jsonb_build_object('plan',p_plan,'lines',p_lines,'version',p_version);
  line_ids uuid[];
begin
  if auth.uid() is null or p_month is null or not isfinite(p_month) or extract(day from p_month) <> 1
    or p_version is null or p_request is null or jsonb_typeof(p_plan) is distinct from 'object'
    or jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'Invalid monthly plan';
  end if;
  -- Serialize both first saves and edits for the same owner/month.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_month::text, 0));
  select * into budget from finance.monthly_budgets where month = p_month;
  if found and budget.last_request = p_request then
    if budget.last_payload <> payload then
      raise exception 'Request ID already used for a different plan';
    end if;
    return budget.version;
  end if;
  if coalesce(budget.version,0) <> p_version then
    raise exception 'Budget changed. Reload the month.';
  end if;

  select * into plan from jsonb_to_record(p_plan) as r(
    currency text, expected_pay bigint, received_pay bigint, annual_tax bigint, targets int[]
  );
  select coalesce(array_agg(id),'{}'::uuid[]) into line_ids
    from jsonb_to_recordset(p_lines) as r(id uuid);
  if array_position(line_ids,null) is not null or cardinality(line_ids) <>
    (select count(distinct id) from unnest(line_ids) as id) then
    raise exception 'Invalid line identity';
  end if;
  if (select sum(planned) from jsonb_to_recordset(p_lines) as r(planned bigint)) > 9007199254740991 then
    raise exception 'Total exceeds the supported amount';
  end if;

  if budget.id is null then
    insert into finance.monthly_budgets (month,currency,expected_pay,received_pay,annual_tax,targets,last_request,last_payload)
      values (p_month,plan.currency,plan.expected_pay,plan.received_pay,plan.annual_tax,plan.targets,p_request,payload)
      returning * into budget;
  else
    if exists (select 1 from finance.budget_lines where budget_id=budget.id and actual is not null
        and not (id = any(line_ids))) then
      raise exception 'A line with a reported actual cannot be removed';
    end if;
    if plan.currency <> budget.currency and exists (
      select 1 from finance.budget_lines where budget_id=budget.id and actual is not null
    ) then
      raise exception 'Currency cannot change after actuals are reported';
    end if;
    update finance.monthly_budgets set currency=plan.currency,expected_pay=plan.expected_pay,
      received_pay=plan.received_pay,annual_tax=plan.annual_tax,targets=plan.targets,
      version=budget.version+1,last_request=p_request,last_payload=payload where id=budget.id
      returning * into budget;
  end if;

  for line in select r.*, ordinality::int as position
    from rows from (jsonb_to_recordset(p_lines) as (id uuid,category_id uuid,category text,kind text,planned bigint))
      with ordinality as r
  loop
    if exists (select 1 from finance.budget_lines l where l.budget_id=budget.id and l.id=line.id
        and l.actual is not null and (l.category,l.kind) is distinct from (btrim(line.category),line.kind)) then
      raise exception 'Clear the reported actual before changing its category';
    end if;
    update finance.budget_lines set category=btrim(line.category),kind=line.kind,
      planned=line.planned,position=line.position where id=line.id and budget_id=budget.id;
    if not found then
      -- A copied category must come from this owner's immediately preceding month.
      if line.category_id is not null and (p_version <> 0 or not exists (
        select 1 from finance.budget_lines prior
        join finance.monthly_budgets source on source.id=prior.budget_id
        where prior.category_id=line.category_id and source.month=(p_month - interval '1 month')::date
          and source.currency=plan.currency
      )) then
        raise exception 'Invalid source category';
      end if;
      insert into finance.budget_lines (id,budget_id,category_id,category,kind,planned,position)
        values (line.id,budget.id,coalesce(line.category_id,gen_random_uuid()),
          btrim(line.category),line.kind,line.planned,line.position);
    end if;
  end loop;
  delete from finance.budget_lines where budget_id=budget.id and not (id = any(line_ids));
  return budget.version;
end
$function$;

CREATE OR REPLACE FUNCTION public.save_budget_actuals (
  p_month   date,
  p_version integer,
  p_request uuid,
  p_changes jsonb
)
  RETURNS integer
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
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
$function$;

REVOKE ALL ON FUNCTION "public"."save_budget_actuals"(date, integer, uuid, jsonb) FROM PUBLIC, "anon", "service_role";

ALTER TABLE "finance"."budget_lines"
  ADD CONSTRAINT "budget_lines_budget_id_category_id_key" UNIQUE (budget_id, category_id);

GRANT EXECUTE ON FUNCTION "public"."save_budget_actuals"(date, integer, uuid, jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_budget_actuals"(date, integer, uuid, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_budget_actuals"(date, integer, uuid, jsonb) TO "postgres";

REVOKE ALL ("actual") ON TABLE "finance"."budget_lines" FROM "authenticated";

GRANT UPDATE ("actual") ON TABLE "finance"."budget_lines" TO "authenticated";
