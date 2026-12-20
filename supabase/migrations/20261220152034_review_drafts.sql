SET local check_function_bodies = off;

DROP FUNCTION "public"."save_review"(date, uuid, jsonb);

ALTER TABLE "finance"."reviews"
  ADD COLUMN "draft_id" uuid;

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
  left join lateral (
    select * from finance.balance_entries e
    where e.holding_id = h.id and e.effective_date <= p_date
    order by e.effective_date desc, e.save_order desc limit 1
  ) b on true
  where p_review_id is null and (h.closed_on is null or h.closed_on > p_date)
  order by category, name, holding_id
$function$;

CREATE OR REPLACE FUNCTION public.save_review (
  p_date       date,
  p_request_id uuid,
  p_items      jsonb,
  p_draft_id   uuid  DEFAULT NULL::uuid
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

  -- An edited retry has a new request ID but may follow an unacknowledged commit.
  if exists (select 1 from finance.reviews where owner_id = auth.uid() and draft_id = p_draft_id) then
    raise exception 'Draft already saved';
  end if;
  insert into finance.reviews (review_date, request_id, request_items, draft_id)
    values (p_date, p_request_id, p_items, p_draft_id) returning * into review;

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

REVOKE ALL ON FUNCTION "public"."save_review"(date, uuid, jsonb, uuid) FROM PUBLIC, "anon", "service_role";

ALTER TABLE "finance"."reviews"
  ADD CONSTRAINT "reviews_owner_id_draft_id_key" UNIQUE (owner_id, draft_id);

GRANT EXECUTE ON FUNCTION "public"."save_review"(date, uuid, jsonb, uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."save_review"(date, uuid, jsonb, uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_review"(date, uuid, jsonb, uuid) TO "postgres";
