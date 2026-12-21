SET local check_function_bodies = off;

DROP FUNCTION "finance"."reserve_balances"(text);

DROP FUNCTION "public"."get_emergency_fund"(text);

DROP FUNCTION "public"."save_emergency_fund"(date, text, integer, integer, uuid, integer, text, uuid[], jsonb);

CREATE OR REPLACE FUNCTION finance.reserve_balances (
  p_currency text,
  p_date     date
)
  RETURNS TABLE (
    holding_id     uuid,
    name           text,
    category       text,
    institution    text,
    account_type   text,
    valuation_date date,
    balance        bigint,
    closed_on      date,
    reserved       bigint
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select h.id,h.name,h.category,h.institution,h.account_type,b.effective_date,b.amount,
    case when h.closed_on<=p_date then h.closed_on end,coalesce(p.amount,0)
  from finance.holdings h
  left join lateral (
    select e.amount,e.effective_date from finance.balance_entries e
    where e.owner_id=h.owner_id and e.holding_id=h.id and e.effective_date<=p_date
    order by e.effective_date desc,e.save_order desc limit 1
  ) b on true
  left join finance.emergency_portions p on p.owner_id=h.owner_id and p.holding_id=h.id
  where h.category in ('bank','cash') and h.currency=p_currency and
    (p.amount is not null or (b.amount is not null and (h.closed_on is null or h.closed_on>p_date)))
$function$;

CREATE OR REPLACE FUNCTION public.get_emergency_fund (
  p_currency  text,
  p_time_zone text DEFAULT 'UTC'::text,
  p_month     date DEFAULT NULL::date
)
  RETURNS TABLE (
    version       integer,
    target_months integer,
    method        text,
    categories    uuid[],
    holdings      jsonb,
    as_of         date,
    plan_version  integer
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select coalesce(f.version,0),coalesce(f.target_months,6),coalesce(f.method,'plan'),
    coalesce(f.categories,'{}'::uuid[]),
    coalesce((select jsonb_agg(to_jsonb(b) order by b.name,b.holding_id)
      from finance.reserve_balances(p_currency,u.as_of) b),'[]'::jsonb),u.as_of,
    coalesce((select version from finance.monthly_budgets where month=p_month and currency=p_currency),0)
  from (select auth.uid() owner_id,(statement_timestamp() at time zone p_time_zone)::date as_of) u
  left join finance.emergency_funds f on f.owner_id=u.owner_id and f.currency=p_currency
  where u.owner_id is not null and p_currency in ('EUR','DZD')
$function$;

REVOKE ALL ON FUNCTION "public"."get_emergency_fund"(text, text, date) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.save_emergency_fund (
  p_month         date,
  p_currency      text,
  p_plan_version  integer,
  p_version       integer,
  p_request       uuid,
  p_target_months integer,
  p_method        text,
  p_categories    uuid[],
  p_portions      jsonb,
  p_time_zone     text    DEFAULT 'UTC'::text
)
  RETURNS integer
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  prior finance.emergency_funds;
  selected_budget uuid;
  payload jsonb := jsonb_build_array(p_month,p_currency,p_plan_version,p_version,
    p_target_months,p_method,p_categories,p_portions);
begin
  if p_time_zone is null or auth.uid() is null or p_request is null or p_version is null or p_month is null
    or p_currency is null or p_currency not in ('EUR','DZD')
    or p_target_months is null or p_target_months<=0 or p_method is null or p_method not in ('plan','median')
    or jsonb_typeof(p_portions) is distinct from 'array' then
    raise exception 'Invalid emergency settings';
  end if;
  -- Serialize with reviews and the selected plan before checking either.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_month::text,0));
  select * into prior from finance.emergency_funds where currency=p_currency;
  if prior.last_request=p_request then
    if prior.last_payload<>payload then
      raise exception 'Emergency request already used';
    end if;
    return prior.version;
  end if;
  if coalesce(prior.version,0)<>p_version then
    raise exception 'Emergency settings changed. Reload.';
  end if;
  select id into selected_budget from finance.monthly_budgets
    where month=p_month and currency=p_currency and version=p_plan_version;
  if not found then
    raise exception 'Budget changed. Reload the month.';
  end if;
  if coalesce(cardinality(p_categories),0)=0 or array_ndims(p_categories)<>1 or
    cardinality(p_categories)<>(select count(*) from finance.budget_lines l
      where l.budget_id=selected_budget and l.category_id=any(p_categories) and l.kind<>'savings') then
    raise exception 'Invalid expense selection';
  end if;

  if exists (select 1 from jsonb_array_elements(p_portions) item
    where jsonb_typeof(item->'amount') is distinct from 'number'
      or jsonb_typeof(item->'holding_id') is distinct from 'string') then
    raise exception 'Invalid reserve portion';
  end if;
  if (select count(distinct b.holding_id) from jsonb_to_recordset(p_portions) as r(holding_id uuid,amount bigint)
      join finance.reserve_balances(p_currency,(statement_timestamp() at time zone p_time_zone)::date) b using(holding_id)
      where b.closed_on is null and r.amount between 1 and b.balance)<>jsonb_array_length(p_portions) then
    raise exception 'Invalid reserve portion';
  end if;
  if (select sum(amount) from jsonb_to_recordset(p_portions) as r(amount bigint))>9007199254740991 then
    raise exception 'Total exceeds the supported amount';
  end if;

  insert into finance.emergency_funds(currency,target_months,method,categories,version,last_request,last_payload)
    values(p_currency,p_target_months,p_method,p_categories,p_version+1,p_request,payload)
    on conflict(owner_id,currency) do update set target_months=excluded.target_months,
      method=excluded.method,categories=excluded.categories,version=excluded.version,
      last_request=excluded.last_request,last_payload=excluded.last_payload;
  delete from finance.emergency_portions where currency=p_currency;
  insert into finance.emergency_portions(currency,holding_id,amount)
    select p_currency,r.holding_id,r.amount from jsonb_to_recordset(p_portions) as r(holding_id uuid,amount bigint);
  return p_version+1;
end
$function$;

REVOKE ALL ON FUNCTION "public"."save_emergency_fund"(date, text, integer, integer, uuid, integer, text, uuid[], jsonb, text) FROM PUBLIC, "anon", "service_role";

REVOKE ALL ON FUNCTION "finance"."reserve_balances"(text, date) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "finance"."reserve_balances"(text, date) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."get_emergency_fund"(text, text, date) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."get_emergency_fund"(text, text, date) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."get_emergency_fund"(text, text, date) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_emergency_fund"(date, text, integer, integer, uuid, integer, text, uuid[], jsonb, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_emergency_fund"(date, text, integer, integer, uuid, integer, text, uuid[], jsonb, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_emergency_fund"(date, text, integer, integer, uuid, integer, text, uuid[], jsonb, text) TO "postgres";
