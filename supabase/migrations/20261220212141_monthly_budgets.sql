SET local check_function_bodies = off;

CREATE TABLE "finance"."budget_lines" (
  "id"          uuid    NOT NULL,
  "budget_id"   uuid    NOT NULL,
  "category_id" uuid    NOT NULL DEFAULT gen_random_uuid(),
  "category"    text    NOT NULL,
  "kind"        text    NOT NULL,
  "planned"     bigint  NOT NULL,
  "actual"      bigint,
  "position"    integer NOT NULL,
  CONSTRAINT "budget_lines_actual_check" CHECK (((actual >= 0) AND (actual <= '9007199254740991'::bigint))),
  CONSTRAINT "budget_lines_category_check" CHECK ((btrim(category) <> ''::text)),
  CONSTRAINT "budget_lines_kind_check"
    CHECK
    ((kind = ANY (ARRAY['essentials'::text, 'required_debt'::text, 'taxes'::text, 'discretionary'::text, 'occasional'::text, 'asset_purchase'::text, 'savings'::text,
    'extra_debt'::text]))),
  CONSTRAINT "budget_lines_pkey" PRIMARY KEY (id),
  CONSTRAINT "budget_lines_planned_check" CHECK (((planned >= 0) AND (planned <= '9007199254740991'::bigint))),
  CONSTRAINT "budget_lines_position_check" CHECK (("position" > 0)),
  "owner_id"    uuid    NOT NULL DEFAULT auth.uid()
);

ALTER TABLE "finance"."budget_lines"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "finance"."monthly_budgets" (
  "id"           uuid      NOT NULL DEFAULT gen_random_uuid(),
  "month"        date      NOT NULL,
  "currency"     text      NOT NULL,
  "expected_pay" bigint,
  "received_pay" bigint,
  "annual_tax"   bigint,
  "targets"      integer[],
  "version"      integer   NOT NULL DEFAULT 1,
  "last_request" uuid      NOT NULL,
  "last_payload" jsonb     NOT NULL,
  CONSTRAINT "monthly_budgets_annual_tax_check" CHECK (((annual_tax >= 0) AND (annual_tax <= '9007199254740991'::bigint))),
  CONSTRAINT "monthly_budgets_currency_check" CHECK ((currency = ANY (ARRAY['EUR'::text, 'DZD'::text]))),
  CONSTRAINT "monthly_budgets_expected_pay_check" CHECK (((expected_pay >= 0) AND (expected_pay <= '9007199254740991'::bigint))),
  CONSTRAINT "monthly_budgets_month_check" CHECK ((isfinite(month) AND (EXTRACT(day FROM month) = (1)::numeric))),
  CONSTRAINT "monthly_budgets_pkey" PRIMARY KEY (id),
  CONSTRAINT "monthly_budgets_received_pay_check" CHECK (((received_pay >= 0) AND (received_pay <= '9007199254740991'::bigint))),
  CONSTRAINT "monthly_budgets_targets_check"
    CHECK
    (((targets IS NULL) OR ((cardinality(targets) = 3) AND (array_dims(targets) = '[1:3]'::text) AND (array_position(targets, NULL::integer) IS NULL) AND (0 <= ALL (targets)) AND (100 >= ALL (targets)) AND
    (((targets[1] + targets[2]) + targets[3]) = 100)))),
  CONSTRAINT "monthly_budgets_version_check" CHECK ((version > 0)),
  "owner_id"     uuid      NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "monthly_budgets_owner_id_id_key" UNIQUE (owner_id, id),
  CONSTRAINT "monthly_budgets_owner_id_month_key" UNIQUE (owner_id, month)
);

ALTER TABLE "finance"."monthly_budgets"
  ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.get_budget (
  p_month date
)
  RETURNS TABLE (
    month        date,
    currency     text,
    expected_pay bigint,
    received_pay bigint,
    annual_tax   bigint,
    targets      integer[],
    version      integer,
    lines        jsonb
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select b.month,b.currency,b.expected_pay,b.received_pay,b.annual_tax,b.targets,b.version,
    coalesce((select jsonb_agg(jsonb_build_object(
      'id',l.id,'category_id',l.category_id,'category',l.category,'kind',l.kind,
      'planned',l.planned,'actual',l.actual
    ) order by l.position,l.id) from finance.budget_lines l where l.budget_id = b.id),'[]'::jsonb)
  from finance.monthly_budgets b where b.month = p_month
$function$;

REVOKE ALL ON FUNCTION "public"."get_budget"(date) FROM PUBLIC, "anon", "service_role";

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
    from rows from (jsonb_to_recordset(p_lines) as (id uuid,category text,kind text,planned bigint))
      with ordinality as r
  loop
    update finance.budget_lines set category=btrim(line.category),kind=line.kind,
      planned=line.planned,position=line.position where id=line.id and budget_id=budget.id;
    if not found then
      insert into finance.budget_lines (id,budget_id,category,kind,planned,position)
        values (line.id,budget.id,btrim(line.category),line.kind,line.planned,line.position);
    end if;
  end loop;
  delete from finance.budget_lines where budget_id=budget.id and not (id = any(line_ids));
  return budget.version;
end
$function$;

REVOKE ALL ON FUNCTION "public"."save_budget"(date, integer, uuid, jsonb, jsonb) FROM PUBLIC, "anon", "service_role";

GRANT EXECUTE ON FUNCTION "public"."get_budget"(date) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."get_budget"(date) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."get_budget"(date) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_budget"(date, integer, uuid, jsonb, jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_budget"(date, integer, uuid, jsonb, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_budget"(date, integer, uuid, jsonb, jsonb) TO "postgres";

GRANT UPDATE ("category") ON TABLE "finance"."budget_lines" TO "authenticated";

GRANT UPDATE ("kind") ON TABLE "finance"."budget_lines" TO "authenticated";

GRANT UPDATE ("planned") ON TABLE "finance"."budget_lines" TO "authenticated";

GRANT UPDATE ("position") ON TABLE "finance"."budget_lines" TO "authenticated";

GRANT DELETE, INSERT, SELECT ON TABLE "finance"."budget_lines" TO "authenticated";

GRANT UPDATE ("annual_tax") ON TABLE "finance"."monthly_budgets" TO "authenticated";

GRANT UPDATE ("currency") ON TABLE "finance"."monthly_budgets" TO "authenticated";

GRANT UPDATE ("expected_pay") ON TABLE "finance"."monthly_budgets" TO "authenticated";

GRANT UPDATE ("last_payload") ON TABLE "finance"."monthly_budgets" TO "authenticated";

GRANT UPDATE ("last_request") ON TABLE "finance"."monthly_budgets" TO "authenticated";

GRANT UPDATE ("received_pay") ON TABLE "finance"."monthly_budgets" TO "authenticated";

GRANT UPDATE ("targets") ON TABLE "finance"."monthly_budgets" TO "authenticated";

GRANT UPDATE ("version") ON TABLE "finance"."monthly_budgets" TO "authenticated";

GRANT INSERT, SELECT ON TABLE "finance"."monthly_budgets" TO "authenticated";

CREATE INDEX budget_lines_by_budget ON finance.budget_lines USING btree (owner_id, budget_id, "position", id);

CREATE POLICY "own_budget_lines" ON "finance"."budget_lines"
  FOR ALL
  TO "authenticated"
  USING ((owner_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE "finance"."monthly_budgets"
  ADD CONSTRAINT "monthly_budgets_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id);

ALTER TABLE "finance"."budget_lines"
  ADD CONSTRAINT "budget_lines_owner_id_budget_id_fkey" FOREIGN KEY (owner_id, budget_id) REFERENCES finance.monthly_budgets(owner_id, id);

CREATE POLICY "own_budgets" ON "finance"."monthly_budgets"
  FOR ALL
  TO "authenticated"
  USING ((owner_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));
