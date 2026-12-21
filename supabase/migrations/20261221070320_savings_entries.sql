SET local check_function_bodies = off;

CREATE TABLE "finance"."savings_entries" (
  "id"         uuid                     NOT NULL,
  "month"      date                     NOT NULL,
  "holding_id" uuid                     NOT NULL,
  "currency"   text                     NOT NULL,
  "kind"       text                     NOT NULL,
  "amount"     bigint                   NOT NULL,
  "purpose"    text,
  "saved_at"   timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT "savings_entries_amount_check" CHECK (((amount >= 1) AND (amount <= '9007199254740991'::bigint))),
  CONSTRAINT "savings_entries_currency_check" CHECK ((currency = ANY (ARRAY['EUR'::text, 'DZD'::text]))),
  CONSTRAINT "savings_entries_kind_check" CHECK ((kind = ANY (ARRAY['contribution'::text, 'withdrawal'::text, 'interest'::text]))),
  CONSTRAINT "savings_entries_month_check" CHECK ((isfinite(month) AND (EXTRACT(day FROM month) = (1)::numeric))),
  "owner_id"   uuid                     NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "savings_entries_pkey" PRIMARY KEY (owner_id, id)
);

ALTER TABLE "finance"."savings_entries"
  ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.save_savings_entry (
  p_id         uuid,
  p_month      date,
  p_holding_id uuid,
  p_currency   text,
  p_kind       text,
  p_amount     bigint,
  p_purpose    text   DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  prior finance.savings_entries;
  label text := nullif(btrim(p_purpose),'');
begin
  if auth.uid() is null or p_id is null or p_month is null or not isfinite(p_month)
      or extract(day from p_month) <> 1 then
    raise exception 'Invalid savings entry';
  end if;
  -- Serialize with reviews that can close the destination. Resolve retries first.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select * into prior from finance.savings_entries where owner_id=auth.uid() and id=p_id;
  if found then
    if (prior.month,prior.holding_id,prior.currency,prior.kind,prior.amount,prior.purpose)
      is distinct from (p_month,p_holding_id,p_currency,p_kind,p_amount,label) then
      raise exception 'Savings entry already used';
    end if;
    return p_id;
  end if;

  if not exists (select 1 from public.savings_destinations(p_month)
    where holding_id=p_holding_id and currency=p_currency) then
    raise exception 'Invalid savings destination';
  end if;
  insert into finance.savings_entries(id,month,holding_id,currency,kind,amount,purpose)
    values(p_id,p_month,p_holding_id,p_currency,p_kind,p_amount,label);

  if (select sum(amount) from finance.savings_entries
      where owner_id=auth.uid() and currency=p_currency and kind=p_kind
        and month >= date_trunc('year',p_month::timestamp)
        and month < date_trunc('year',p_month::timestamp) + interval '1 year') > 9007199254740991 then
    raise exception 'Total exceeds the supported amount';
  end if;
  return p_id;
end
$function$;

REVOKE ALL ON FUNCTION "public"."save_savings_entry"(uuid, date, uuid, text, text, bigint, text) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.savings_activity (
  p_month date
)
  RETURNS TABLE (
    id         uuid,
    month      date,
    holding_id uuid,
    name       text,
    category   text,
    currency   text,
    kind       text,
    amount     bigint,
    purpose    text,
    saved_at   timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select e.id,e.month,e.holding_id,h.name,h.category,e.currency,e.kind,e.amount,e.purpose,e.saved_at
  from finance.savings_entries e
  join finance.holdings h on (h.owner_id,h.id)=(e.owner_id,e.holding_id)
  where e.month >= date_trunc('year',p_month::timestamp)
    and e.month < date_trunc('year',p_month::timestamp) + interval '1 year'
  order by e.month desc,e.saved_at desc,e.id desc
$function$;

REVOKE ALL ON FUNCTION "public"."savings_activity"(date) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.savings_destinations (
  p_month date
)
  RETURNS TABLE (
    holding_id   uuid,
    name         text,
    category     text,
    currency     text,
    institution  text,
    account_type text
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select h.id,h.name,h.category,h.currency,h.institution,h.account_type
  from finance.holdings h
  where h.category in ('bank','investment','cash','gold')
    and (h.closed_on is null or h.closed_on >= p_month + interval '1 month')
  order by h.currency,h.name,h.id
$function$;

REVOKE ALL ON FUNCTION "public"."savings_destinations"(date) FROM PUBLIC, "anon", "service_role";

GRANT EXECUTE ON FUNCTION "public"."save_savings_entry"(uuid, date, uuid, text, text, bigint, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_savings_entry"(uuid, date, uuid, text, text, bigint, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_savings_entry"(uuid, date, uuid, text, text, bigint, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."savings_activity"(date) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."savings_activity"(date) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."savings_activity"(date) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."savings_destinations"(date) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."savings_destinations"(date) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."savings_destinations"(date) TO "postgres";

GRANT INSERT, SELECT ON TABLE "finance"."savings_entries" TO "authenticated";

ALTER TABLE "finance"."savings_entries"
  ADD CONSTRAINT "savings_entries_owner_id_holding_id_fkey" FOREIGN KEY (owner_id, holding_id) REFERENCES finance.holdings(owner_id, id);

CREATE INDEX savings_by_month ON finance.savings_entries USING btree (owner_id, month, saved_at, id);

CREATE POLICY "own_savings" ON "finance"."savings_entries"
  FOR ALL
  TO "authenticated"
  USING ((owner_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));
