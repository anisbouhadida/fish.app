SET local check_function_bodies = off;

CREATE SCHEMA "finance";

CREATE TABLE "finance"."balance_entries" (
  "id"              uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "holding_id"      uuid                     NOT NULL,
  "effective_date"  date                     NOT NULL,
  "saved_at"        timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
  "save_order"      bigint                   GENERATED ALWAYS AS IDENTITY NOT NULL,
  "previous_amount" bigint,
  "amount"          bigint                   NOT NULL,
  "due"             bigint,
  CONSTRAINT "balance_entries_amount_check" CHECK (((amount >= 0) AND (amount <= '9007199254740991'::bigint))),
  CONSTRAINT "balance_entries_check" CHECK (((due >= 0) AND (due <= amount))),
  CONSTRAINT "balance_entries_pkey" PRIMARY KEY (id),
  "owner_id"        uuid                     NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "balance_entries_owner_id_holding_id_id_key" UNIQUE (owner_id, holding_id, id)
);

ALTER TABLE "finance"."balance_entries"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "finance"."holdings" (
  "id"           uuid NOT NULL DEFAULT gen_random_uuid(),
  "name"         text NOT NULL,
  "category"     text NOT NULL,
  "currency"     text NOT NULL,
  "institution"  text,
  "account_type" text,
  "closed_on"    date,
  CONSTRAINT "holdings_category_check"
    CHECK
    ((category = ANY (ARRAY['bank'::text, 'cash'::text, 'investment'::text, 'gold'::text, 'property'::text, 'other'::text, 'current_debt'::text, 'credit'::text,
    'long_term_debt'::text]))),
  CONSTRAINT "holdings_check" CHECK (((category <> 'bank'::text) OR ((NULLIF(btrim(institution), ''::text) IS NOT NULL) AND (NULLIF(btrim(account_type), ''::text) IS NOT NULL)))),
  CONSTRAINT "holdings_currency_check" CHECK ((currency = ANY (ARRAY['EUR'::text, 'DZD'::text]))),
  CONSTRAINT "holdings_name_check" CHECK ((btrim(name) <> ''::text)),
  CONSTRAINT "holdings_pkey" PRIMARY KEY (id),
  "owner_id"     uuid NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "holdings_owner_id_id_key" UNIQUE (owner_id, id)
);

ALTER TABLE "finance"."holdings"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "finance"."review_items" (
  "review_id"      uuid   NOT NULL,
  "holding_id"     uuid   NOT NULL,
  "entry_id"       uuid   NOT NULL,
  "name"           text   NOT NULL,
  "category"       text   NOT NULL,
  "currency"       text   NOT NULL,
  "institution"    text,
  "account_type"   text,
  "valuation_date" date   NOT NULL,
  "amount"         bigint NOT NULL,
  "due"            bigint,
  CONSTRAINT "review_items_amount_check" CHECK (((amount >= 0) AND (amount <= '9007199254740991'::bigint))),
  CONSTRAINT "review_items_check" CHECK (((due >= 0) AND (due <= amount))),
  CONSTRAINT "review_items_pkey" PRIMARY KEY (review_id, holding_id),
  "owner_id"       uuid   NOT NULL DEFAULT auth.uid()
);

ALTER TABLE "finance"."review_items"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "finance"."reviews" (
  "id"            uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "review_date"   date                     NOT NULL,
  "saved_at"      timestamp with time zone NOT NULL DEFAULT clock_timestamp(),
  "save_order"    bigint                   GENERATED ALWAYS AS IDENTITY NOT NULL,
  "request_id"    uuid                     NOT NULL,
  "request_items" jsonb                    NOT NULL,
  CONSTRAINT "reviews_pkey" PRIMARY KEY (id),
  "owner_id"      uuid                     NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "reviews_owner_id_id_key" UNIQUE (owner_id, id),
  CONSTRAINT "reviews_owner_id_request_id_key" UNIQUE (owner_id, request_id)
);

ALTER TABLE "finance"."reviews"
  ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.review_balances (
  p_date      date,
  p_review_id uuid DEFAULT NULL::uuid
)
  RETURNS TABLE (
    holding_id     uuid,
    entry_id       uuid,
    name           text,
    category       text,
    currency       text,
    institution    text,
    account_type   text,
    valuation_date date,
    amount         bigint,
    due            bigint,
    review_date    date,
    saved_at       timestamp with time zone
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select i.holding_id, i.entry_id, i.name, i.category, i.currency, i.institution,
         i.account_type, i.valuation_date, i.amount, i.due, r.review_date, r.saved_at
  from finance.review_items i
  join finance.reviews r on r.id = i.review_id
  where i.review_id = p_review_id
  union all
  select h.id, b.id, h.name, h.category, h.currency, h.institution, h.account_type,
         b.effective_date, b.amount, b.due, null, null
  from finance.holdings h
  cross join lateral (
    select * from finance.balance_entries e
    where e.holding_id = h.id and e.effective_date <= p_date
    order by e.effective_date desc, e.save_order desc limit 1
  ) b
  where p_review_id is null and (h.closed_on is null or h.closed_on > p_date)
  order by category, name, holding_id
$function$;

REVOKE ALL ON FUNCTION "public"."review_balances"(date, uuid) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.save_review (
  p_date       date,
  p_request_id uuid,
  p_items      jsonb
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  review finance.reviews;
  holding finance.holdings;
  entry finance.balance_entries;
  item record;
  effective date;
begin
  if auth.uid() is null or p_date is null or not isfinite(p_date)
      or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'A dated review needs at least one item';
  end if;

  -- Serialize saves for this owner, including simultaneous retries and same-day updates.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select * into review from finance.reviews where owner_id = auth.uid() and request_id = p_request_id;
  if found then
    if review.review_date <> p_date or review.request_items <> p_items then
      raise exception 'Request ID already used for a different review';
    end if;
    return review.id;
  end if;

  insert into finance.reviews (review_date, request_id, request_items)
    values (p_date, p_request_id, p_items) returning * into review;

  for item in
    select * from jsonb_to_recordset(p_items) as rows(
      holding_id uuid, entry_id uuid, name text, category text, currency text,
      institution text, account_type text, valuation_date date, amount bigint, due bigint
    )
  loop
    if item.holding_id is null then
      insert into finance.holdings (name, category, currency, institution, account_type)
        values (btrim(item.name), item.category, item.currency,
                nullif(btrim(item.institution), ''), nullif(btrim(item.account_type), ''))
        returning * into holding;
    else
      select * into strict holding from finance.holdings
        where id = item.holding_id and (closed_on is null or closed_on > p_date);
    end if;

    effective := coalesce(item.valuation_date, p_date);
    if effective > p_date or not isfinite(effective) then
      raise exception 'Invalid valuation date';
    end if;
    select * into entry from finance.balance_entries
      where holding_id = holding.id and effective_date <= effective
      order by effective_date desc, save_order desc limit 1;

    if item.entry_id is not null then
      if entry.id is distinct from item.entry_id or item.amount is not null
          or item.due is not null or item.valuation_date is not null then
        raise exception 'Carried balance has changed. Reload the review.';
      end if;
    else
      if item.due is not null and holding.category not in ('current_debt', 'credit', 'long_term_debt') then
        raise exception 'Only liabilities have a portion due';
      end if;
      insert into finance.balance_entries (holding_id, effective_date, previous_amount, amount, due)
        values (holding.id, effective, entry.amount, item.amount, item.due)
        returning * into entry;
    end if;

    insert into finance.review_items (
      review_id, holding_id, entry_id, name, category, currency, institution,
      account_type, valuation_date, amount, due
    ) values (
      review.id, holding.id, entry.id, holding.name, holding.category, holding.currency,
      holding.institution, holding.account_type, entry.effective_date, entry.amount, entry.due
    );
  end loop;

  if exists (
    select 1 from finance.review_items where review_id = review.id
    group by currency, (category in ('current_debt', 'credit', 'long_term_debt'))
    having sum(amount) > 9007199254740991
  ) then
    raise exception 'Total exceeds the supported amount';
  end if;
  return review.id;
end;
$function$;

REVOKE ALL ON FUNCTION "public"."save_review"(date, uuid, jsonb) FROM PUBLIC, "anon", "service_role";

GRANT EXECUTE ON FUNCTION "public"."review_balances"(date, uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."review_balances"(date, uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."review_balances"(date, uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_review"(date, uuid, jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_review"(date, uuid, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_review"(date, uuid, jsonb) TO "postgres";

GRANT USAGE ON SCHEMA "finance" TO "authenticated";

GRANT INSERT, SELECT ON TABLE "finance"."balance_entries" TO "authenticated";

GRANT INSERT, SELECT ON TABLE "finance"."holdings" TO "authenticated";

GRANT INSERT, SELECT ON TABLE "finance"."review_items" TO "authenticated";

GRANT INSERT, SELECT ON TABLE "finance"."reviews" TO "authenticated";

CREATE INDEX balance_as_of ON finance.balance_entries USING btree (owner_id, holding_id, effective_date DESC, save_order DESC);

CREATE POLICY "own_entries" ON "finance"."balance_entries"
  FOR ALL
  TO "authenticated"
  USING ((owner_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE "finance"."holdings"
  ADD CONSTRAINT "holdings_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id);

ALTER TABLE "finance"."balance_entries"
  ADD CONSTRAINT "balance_entries_owner_id_holding_id_fkey" FOREIGN KEY (owner_id, holding_id) REFERENCES finance.holdings(owner_id, id);

CREATE POLICY "own_holdings" ON "finance"."holdings"
  FOR ALL
  TO "authenticated"
  USING ((owner_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE "finance"."review_items"
  ADD CONSTRAINT "review_items_owner_id_holding_id_entry_id_fkey" FOREIGN KEY (owner_id, holding_id, entry_id) REFERENCES finance.balance_entries(owner_id, holding_id, id);

CREATE POLICY "own_items" ON "finance"."review_items"
  FOR ALL
  TO "authenticated"
  USING ((owner_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));

ALTER TABLE "finance"."reviews"
  ADD CONSTRAINT "reviews_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id);

ALTER TABLE "finance"."review_items"
  ADD CONSTRAINT "review_items_owner_id_review_id_fkey" FOREIGN KEY (owner_id, review_id) REFERENCES finance.reviews(owner_id, id);

CREATE POLICY "own_reviews" ON "finance"."reviews"
  FOR ALL
  TO "authenticated"
  USING ((owner_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_id = ( SELECT auth.uid() AS uid)));
