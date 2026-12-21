SET local check_function_bodies = off;

CREATE TABLE "finance"."emergency_funds" (
  "currency"      text    NOT NULL,
  "target_months" integer NOT NULL DEFAULT 6,
  "method"        text    NOT NULL,
  "categories"    uuid[]  NOT NULL,
  "version"       integer NOT NULL,
  "last_request"  uuid    NOT NULL,
  "last_payload"  jsonb   NOT NULL,
  CONSTRAINT "emergency_funds_categories_check" CHECK ((cardinality(categories) > 0)),
  CONSTRAINT "emergency_funds_currency_check" CHECK ((currency = ANY (ARRAY['EUR'::text, 'DZD'::text]))),
  CONSTRAINT "emergency_funds_method_check" CHECK ((method = ANY (ARRAY['plan'::text, 'median'::text]))),
  CONSTRAINT "emergency_funds_target_months_check" CHECK ((target_months > 0)),
  CONSTRAINT "emergency_funds_version_check" CHECK ((version > 0)),
  "owner_id"      uuid    NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "emergency_funds_pkey" PRIMARY KEY (owner_id, currency)
);

ALTER TABLE "finance"."emergency_funds"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "finance"."emergency_portions" (
  "currency"   text   NOT NULL,
  "holding_id" uuid   NOT NULL,
  "amount"     bigint NOT NULL,
  CONSTRAINT "emergency_portions_amount_check" CHECK (((amount >= 1) AND (amount <= '9007199254740991'::bigint))),
  "owner_id"   uuid   NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "emergency_portions_pkey" PRIMARY KEY (owner_id, holding_id)
);

ALTER TABLE "finance"."emergency_portions"
  ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION finance.reserve_balances (
  p_currency text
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
    case when h.closed_on<=current_date then h.closed_on end,coalesce(p.amount,0)
  from finance.holdings h
  left join lateral (
    select e.amount,e.effective_date from finance.balance_entries e
    where e.owner_id=h.owner_id and e.holding_id=h.id and e.effective_date<=current_date
    order by e.effective_date desc,e.save_order desc limit 1
  ) b on true
  left join finance.emergency_portions p on p.owner_id=h.owner_id and p.holding_id=h.id
  where h.category in ('bank','cash') and h.currency=p_currency and
    (p.amount is not null or (b.amount is not null and (h.closed_on is null or h.closed_on>current_date)))
$function$;

CREATE OR REPLACE FUNCTION public.expense_history (
  p_month date
)
  RETURNS TABLE (
    month    date,
    currency text,
    lines    jsonb
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select b.month,b.currency,details.lines from finance.monthly_budgets b
  cross join lateral public.get_budget(b.month) details
  where b.month<p_month order by b.month desc
$function$;

REVOKE ALL ON FUNCTION "public"."expense_history"(date) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.get_emergency_fund (
  p_currency text
)
  RETURNS TABLE (
    version       integer,
    target_months integer,
    method        text,
    categories    uuid[],
    holdings      jsonb,
    as_of         date
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select coalesce(f.version,0),coalesce(f.target_months,6),coalesce(f.method,'plan'),
    coalesce(f.categories,'{}'::uuid[]),
    coalesce((select jsonb_agg(to_jsonb(b) order by b.name,b.holding_id)
      from finance.reserve_balances(p_currency) b),'[]'::jsonb),current_date
  from (select auth.uid() owner_id) u
  left join finance.emergency_funds f on f.owner_id=u.owner_id and f.currency=p_currency
  where u.owner_id is not null and p_currency in ('EUR','DZD')
$function$;

REVOKE ALL ON FUNCTION "public"."get_emergency_fund"(text) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.save_emergency_fund (
  p_month         date,
  p_currency      text,
  p_plan_version  integer,
  p_version       integer,
  p_request       uuid,
  p_target_months integer,
  p_method        text,
  p_categories    uuid[],
  p_portions      jsonb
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
  if auth.uid() is null or p_request is null or p_version is null or p_month is null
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
      join finance.reserve_balances(p_currency) b using(holding_id)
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

REVOKE ALL ON FUNCTION "public"."save_emergency_fund"(date, text, integer, integer, uuid, integer, text, uuid[], jsonb) FROM PUBLIC, "anon", "service_role";

REVOKE ALL ON FUNCTION "finance"."reserve_balances"(text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION "finance"."reserve_balances"(text) TO "authenticated";

GRANT EXECUTE ON FUNCTION "public"."expense_history"(date) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."expense_history"(date) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."expense_history"(date) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."get_emergency_fund"(text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."get_emergency_fund"(text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."get_emergency_fund"(text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_emergency_fund"(date, text, integer, integer, uuid, integer, text, uuid[], jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_emergency_fund"(date, text, integer, integer, uuid, integer, text, uuid[], jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_emergency_fund"(date, text, integer, integer, uuid, integer, text, uuid[], jsonb) TO "postgres";

GRANT UPDATE ("categories") ON TABLE "finance"."emergency_funds" TO "authenticated";

GRANT UPDATE ("last_payload") ON TABLE "finance"."emergency_funds" TO "authenticated";

GRANT UPDATE ("last_request") ON TABLE "finance"."emergency_funds" TO "authenticated";

GRANT UPDATE ("method") ON TABLE "finance"."emergency_funds" TO "authenticated";

GRANT UPDATE ("target_months") ON TABLE "finance"."emergency_funds" TO "authenticated";

GRANT UPDATE ("version") ON TABLE "finance"."emergency_funds" TO "authenticated";

GRANT INSERT, SELECT ON TABLE "finance"."emergency_funds" TO "authenticated";

GRANT DELETE, INSERT, SELECT ON TABLE "finance"."emergency_portions" TO "authenticated";

ALTER TABLE "finance"."emergency_funds"
  ADD CONSTRAINT "emergency_funds_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id);

CREATE POLICY "own_emergency_funds" ON "finance"."emergency_funds"
  FOR ALL
  TO "authenticated"
  USING ((owner_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE "finance"."emergency_portions"
  ADD CONSTRAINT "emergency_portions_owner_id_currency_fkey" FOREIGN KEY (owner_id, currency) REFERENCES finance.emergency_funds(owner_id, currency);

ALTER TABLE "finance"."emergency_portions"
  ADD CONSTRAINT "emergency_portions_owner_id_holding_id_fkey" FOREIGN KEY (owner_id, holding_id) REFERENCES finance.holdings(owner_id, id);

CREATE POLICY "own_emergency_portions" ON "finance"."emergency_portions"
  FOR ALL
  TO "authenticated"
  USING ((owner_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));
