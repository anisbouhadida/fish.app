create function public.save_review(p_date date, p_request_id uuid, p_items jsonb,
  p_draft_id uuid default null, p_expected_entries uuid[] default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  review finance.reviews;
  holding finance.holdings;
  entry finance.balance_entries;
  item record;
  effective date;
  resolved_weight bigint;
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

  -- Browser drafts represent the complete checklist. Check membership and versions
  -- under the owner lock, after resolving lost responses and before writing anything.
  if p_expected_entries is not null and array(
    select entry_id from public.review_balances(p_date) where entry_id is not null order by entry_id
  ) <> array(select id from unnest(p_expected_entries) id order by id) then
    raise exception 'Checklist changed. Reload the review.';
  end if;
  insert into finance.reviews (review_date, request_id, request_items, draft_id)
    values (p_date, p_request_id, p_items, p_draft_id) returning * into review;

  for item in
    select rows.*, j.value ? 'weight_mg' as has_weight
    from jsonb_array_elements(p_items) j
    cross join lateral jsonb_to_record(j.value) as rows(
      holding_id uuid, entry_id uuid, name text, category text, currency text,
      institution text, account_type text, valuation_date date, amount bigint, due bigint,
      is_closure boolean, weight_mg bigint, confirmed_weight boolean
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

    if item.is_closure then
      if item.holding_id is null or holding.closed_on is not null or item.entry_id is not null
          or entry.id is null or item.amount is null or coalesce(item.due, 0) <> 0
          or (holding.category in ('current_debt', 'credit', 'long_term_debt') and item.amount <> 0)
          or exists (select 1 from finance.balance_entries
                     where holding_id = holding.id and effective_date > effective) then
        raise exception 'Invalid closure';
      end if;
      -- Savings require an open destination through the end of each recorded month.
      if exists (select 1 from finance.active_savings s
        where s.owner_id=auth.uid() and holding.id in (s.holding_id,s.source_id)
          and s.month >= date_trunc('month',effective::timestamp)::date) then
        raise exception 'Closure conflicts with savings activity';
      end if;
      update finance.holdings set closed_on = effective where id = holding.id;
    end if;

    if item.entry_id is not null then
      if entry.id is distinct from item.entry_id or item.amount is not null
          or item.due is not null or item.valuation_date is not null or item.has_weight then
        raise exception 'Carried balance has changed. Reload the review.';
      end if;
    else
      if item.due is not null and holding.category not in ('current_debt', 'credit', 'long_term_debt') then
        raise exception 'Only liabilities have a portion due';
      end if;
      if holding.category = 'current_debt' and item.due <> item.amount then
        raise exception 'Current debt is due in full';
      end if;
      resolved_weight := case when item.has_weight then item.weight_mg else entry.weight_mg end;
      if resolved_weight is not null and (holding.category<>'gold' or resolved_weight not between 1 and 9007199254740991) then
        raise exception 'Invalid gold weight';
      end if;
      if item.holding_id is not null and holding.category='gold'
        and resolved_weight is distinct from entry.weight_mg
        and not coalesce(item.confirmed_weight,false) then
        raise exception 'Confirm gold weight value';
      end if;
      insert into finance.balance_entries (holding_id, effective_date, previous_amount, amount, due, is_closure, weight_mg)
        values (holding.id, effective, entry.amount, item.amount, item.due, coalesce(item.is_closure, false), resolved_weight)
        returning * into entry;
    end if;

    insert into finance.review_items (
      review_id, holding_id, entry_id, name, category, currency, institution,
      account_type, valuation_date, amount, due, bank_account_type, investment_holding_type, weight_mg
    ) values (
      review.id, holding.id, entry.id, holding.name, holding.category, holding.currency,
      holding.institution, holding.account_type, entry.effective_date, entry.amount, entry.due,
      holding.bank_account_type,holding.investment_holding_type,entry.weight_mg
    );
  end loop;

  if exists (
    select 1 from finance.review_items i join finance.balance_entries e on e.id = i.entry_id
    where i.review_id = review.id and not e.is_closure
    group by i.currency, (i.category in ('current_debt', 'credit', 'long_term_debt'))
    having sum(i.amount) > 9007199254740991
  ) then
    raise exception 'Total exceeds the supported amount';
  end if;
  perform finance.check_balance_totals(
    (select min(i.valuation_date) from finance.review_items i where i.review_id=review.id),
    array(select distinct i.currency from finance.review_items i where i.review_id=review.id)
  );
  return review.id;
end;
$$;

-- A carried entry already appeared in an earlier save, even on the same date.
create function finance.was_carried(p_entry uuid, p_order bigint)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from finance.review_items i join finance.reviews r on r.id = i.review_id
    where i.entry_id = p_entry and r.save_order < p_order
  )
$$;
revoke execute on function finance.was_carried(uuid, bigint) from public, anon, service_role;
grant execute on function finance.was_carried(uuid, bigint) to authenticated;

-- A review ID reads frozen items. A date alone prepares the editable checklist.
create function public.review_balances(p_date date, p_review_id uuid default null)
returns table (
  holding_id uuid, entry_id uuid, name text, category text, currency text,
  institution text, account_type text, valuation_date date, amount bigint, due bigint,
  review_date date, saved_at timestamptz, is_closure boolean, carried boolean, bank_account_type text, investment_holding_type text, weight_mg bigint
)
language sql stable
security invoker
set search_path = ''
as $$
  select i.holding_id, i.entry_id, i.name, i.category, i.currency, i.institution,
         i.account_type, i.valuation_date, i.amount, i.due, r.review_date, r.saved_at,
         e.is_closure, finance.was_carried(i.entry_id, r.save_order), i.bank_account_type, i.investment_holding_type, i.weight_mg
  from finance.review_items i
  join finance.reviews r on r.id = i.review_id
  join finance.balance_entries e on e.id = i.entry_id
  where i.review_id = p_review_id
  union all
  select h.id, b.id, h.name, h.category, h.currency, h.institution, h.account_type,
         b.effective_date, b.amount, b.due, null, null, false, false, h.bank_account_type, h.investment_holding_type, b.weight_mg
  from finance.holdings h
  left join lateral (
    select * from finance.balance_entries e
    where e.holding_id = h.id and e.effective_date <= p_date
    order by e.effective_date desc, e.save_order desc limit 1
  ) b on true
  where p_review_id is null and (h.closed_on is null or h.closed_on > p_date)
  order by category, name, holding_id
$$;

revoke execute on function public.save_review(date, uuid, jsonb, uuid, uuid[]),
  public.review_balances(date, uuid) from public, anon, service_role;
grant execute on function public.save_review(date, uuid, jsonb, uuid, uuid[]),
  public.review_balances(date, uuid) to authenticated;

-- Check every affected dated position, including later carried balances.
create function finance.check_balance_totals(p_from date, p_currencies text[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if exists (
    select 1
    from (select distinct effective_date from finance.balance_entries where effective_date >= p_from) d
    cross join lateral public.review_balances(d.effective_date) b
    where b.currency = any(p_currencies) and b.amount is not null
    group by d.effective_date, b.currency, (b.category in ('current_debt','credit','long_term_debt'))
    having sum(b.amount) > 9007199254740991
  ) then raise exception 'Total exceeds the supported amount'; end if;
end;
$$;
revoke execute on function finance.check_balance_totals(date,text[]) from public, anon, service_role;
grant execute on function finance.check_balance_totals(date,text[]) to authenticated;
