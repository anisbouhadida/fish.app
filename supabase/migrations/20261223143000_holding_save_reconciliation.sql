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

create or replace function public.save_review(p_date date, p_request_id uuid, p_items jsonb,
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
    select * from jsonb_to_recordset(p_items) as rows(
      holding_id uuid, entry_id uuid, name text, category text, currency text,
      institution text, account_type text, valuation_date date, amount bigint, due bigint,
      is_closure boolean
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
      if exists (select 1 from finance.savings_entries s
        where s.owner_id=auth.uid() and s.holding_id=holding.id
          and s.month >= date_trunc('month',effective::timestamp)::date) then
        raise exception 'Closure conflicts with savings activity';
      end if;
      update finance.holdings set closed_on = effective where id = holding.id;
    end if;

    if item.entry_id is not null then
      if entry.id is distinct from item.entry_id or item.amount is not null
          or item.due is not null or item.valuation_date is not null then
        raise exception 'Carried balance has changed. Reload the review.';
      end if;
    else
      if item.due is not null and holding.category not in ('current_debt', 'credit', 'long_term_debt') then
        raise exception 'Only liabilities have a portion due';
      end if;
      if holding.category = 'current_debt' and item.due <> item.amount then
        raise exception 'Current debt is due in full';
      end if;
      insert into finance.balance_entries (holding_id, effective_date, previous_amount, amount, due, is_closure)
        values (holding.id, effective, entry.amount, item.amount, item.due, coalesce(item.is_closure, false))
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


alter table finance.holding_saves
  alter column item drop not null,
  alter column holding_id drop not null,
  alter column entry_id drop not null,
  alter column resulting_net drop not null,
  add constraint holding_save_outcome check (
    (item is null and holding_id is null and entry_id is null and previous_net is null and resulting_net is null)
    or (item is not null and holding_id is not null and entry_id is not null and resulting_net is not null)
  );

drop function public.save_holding(uuid,jsonb,date);
create function public.save_holding(p_request_id uuid, p_item jsonb, p_today date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  prior finance.holding_saves;
  holding finance.holdings;
  entry finance.balance_entries;
  item record;
  before_net bigint;
  after_net bigint;
begin
  if auth.uid() is null or p_request_id is null or p_today is null or not isfinite(p_today)
    or jsonb_typeof(p_item) is distinct from 'object' then
    raise exception 'Invalid holding';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select * into prior from finance.holding_saves where request_id = p_request_id and owner_id = auth.uid();
  if found then
    if prior.item is null then raise exception 'Holding save cancelled'; end if;
    if prior.item <> p_item then raise exception 'Request ID already used for a different holding'; end if;
    return jsonb_build_object('holding_id',prior.holding_id,'entry_id',prior.entry_id,
      'previous_net',prior.previous_net,'resulting_net',prior.resulting_net);
  end if;
  select * into item from jsonb_to_record(p_item) as x(name text, category text, currency text,
    institution text, account_type text, valuation_date date, amount bigint, due bigint);
  if item.valuation_date is null or not isfinite(item.valuation_date) or item.valuation_date > p_today
    or item.amount is null or (item.due is not null and item.category not in ('current_debt','credit','long_term_debt'))
    or (item.category = 'current_debt' and item.due is distinct from item.amount) then
    raise exception 'Invalid holding valuation';
  end if;
  select sum(case when b.category in ('current_debt','credit','long_term_debt') then -b.amount else b.amount end)
    into before_net from public.review_balances(p_today) b where b.currency = item.currency;
  if before_net is null and exists (
    select 1 from finance.balance_entries e join finance.holdings h on h.id=e.holding_id
    where h.currency=item.currency and e.effective_date<=p_today
  ) then before_net := 0; end if;
  insert into finance.holdings(name, category, currency, institution, account_type)
    values (btrim(item.name), item.category, item.currency, nullif(btrim(item.institution),''), nullif(btrim(item.account_type),''))
    returning * into holding;
  insert into finance.balance_entries(holding_id, effective_date, amount, due)
    values (holding.id, item.valuation_date, item.amount, item.due) returning * into entry;
  perform finance.check_balance_totals(item.valuation_date, array[holding.currency]);
  select sum(case when b.category in ('current_debt','credit','long_term_debt') then -b.amount else b.amount end)
    into after_net from public.review_balances(p_today) b where b.currency = holding.currency;
  insert into finance.holding_saves(request_id,item,holding_id,entry_id,previous_net,resulting_net)
    values (p_request_id,p_item,holding.id,entry.id,before_net,after_net);
  return jsonb_build_object('holding_id',holding.id,'entry_id',entry.id,
    'previous_net',before_net,'resulting_net',after_net);
end;
$$;
revoke execute on function public.save_holding(uuid,jsonb,date) from public, anon, service_role;
grant execute on function public.save_holding(uuid,jsonb,date) to authenticated;

-- A cancellation and a late save contend on the same owner lock. A null
-- item is a durable cancellation, so that request can never create a holding.
create function public.cancel_holding_save(p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  prior finance.holding_saves;
begin
  if auth.uid() is null or p_request_id is null then raise exception 'Invalid holding request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select * into prior from finance.holding_saves where owner_id=auth.uid() and request_id=p_request_id;
  if not found then
    insert into finance.holding_saves(request_id) values (p_request_id);
  end if;
  if prior.holding_id is null then return null; end if;
  return jsonb_build_object('holding_id',prior.holding_id,'entry_id',prior.entry_id,
    'previous_net',prior.previous_net,'resulting_net',prior.resulting_net);
end;
$$;
revoke execute on function public.cancel_holding_save(uuid) from public, anon, service_role;
grant execute on function public.cancel_holding_save(uuid) to authenticated;

-- Reconstruct the position immediately before or after a legacy transaction.
-- Use the entry history for closure state, since holdings.closed_on is mutable.
create function finance.net_at_order(p_date date, p_currency text, p_order bigint)
returns bigint language sql stable security invoker set search_path = '' as $$
  select sum(case when b.is_closure then 0
    when h.category in ('current_debt','credit','long_term_debt') then -b.amount else b.amount end)::bigint
  from finance.holdings h
  join lateral (
    select e.amount,e.is_closure from finance.balance_entries e
    where e.holding_id=h.id and e.effective_date<=p_date and e.save_order<=p_order
    order by e.effective_date desc,e.save_order desc limit 1
  ) b on true
  where h.currency=p_currency
$$;
revoke execute on function finance.net_at_order(date,text,bigint) from public, anon, service_role;
grant execute on function finance.net_at_order(date,text,bigint) to authenticated;

-- Daily positions after the first independent save in each currency. Closure
-- entries remain represented so a final closed account produces a zero total.
create or replace function public.daily_net_worth(p_today date)
returns table (position_date date, saved_at timestamptz, holding_id uuid, name text,
  category text, currency text, valuation_date date, amount bigint, due bigint,
  is_closure boolean, previous_net bigint, resulting_net bigint)
language sql stable security invoker set search_path = '' as $$
  with cutoff as (
    select h.currency, min(e.effective_date) as first_day
    from finance.holding_saves s join finance.balance_entries e on e.id=s.entry_id
    join finance.holdings h on h.id=s.holding_id group by h.currency
  ), days as (
    select h.currency, e.effective_date as day, max(e.saved_at) as saved_at
    from finance.balance_entries e join finance.holdings h on h.id=e.holding_id
    join cutoff c on c.currency=h.currency
    where e.effective_date between c.first_day and p_today group by h.currency,e.effective_date
  ), independent as (
    select distinct on (h.currency) h.currency,s.previous_net,s.resulting_net,e.save_order
    from finance.holding_saves s join finance.balance_entries e on e.id=s.entry_id
    join finance.holdings h on h.id=s.holding_id
    where e.effective_date<=p_today
    order by h.currency,e.save_order desc
  ), current_entries as (
    select distinct on (e.holding_id) e.id,e.save_order
    from finance.balance_entries e where e.effective_date<=p_today
    order by e.holding_id,e.effective_date desc,e.save_order desc
  ), legacy_entries as (
    -- An entry belongs to the first V1 receipt which references it, never a
    -- later receipt carrying it forward. Consider only writes after cutover.
    select distinct on (e.id) h.currency,e.id,e.save_order,r.id as review_id
    from finance.balance_entries e
    join finance.holdings h on h.id=e.holding_id
    join independent s on s.currency=h.currency and e.save_order>s.save_order
    join finance.review_items i on i.entry_id=e.id
    join finance.reviews r on r.id=i.review_id
    where e.effective_date<=p_today
      and not exists (select 1 from finance.holding_saves hs where hs.entry_id=e.id)
    order by e.id,r.save_order
  ), legacy_groups as (
    select l.currency,l.review_id,min(l.save_order) as first_order,max(l.save_order) as save_order
    from legacy_entries l left join current_entries c on c.id=l.id
    group by l.currency,l.review_id
    having count(c.id)>0
  ), latest_legacy as (
    select distinct on (g.currency) g.currency,
      finance.net_at_order(p_today,g.currency,g.first_order-1) as previous_net,
      finance.net_at_order(p_today,g.currency,g.save_order) as resulting_net,
      g.save_order
    from legacy_groups g
    order by g.currency,g.save_order desc
  ), latest_save as (
    select distinct on (s.currency) s.currency,s.previous_net,s.resulting_net,s.save_order
    from (select * from independent union all select * from latest_legacy) s
    order by s.currency,s.save_order desc
  )
  select d.day,d.saved_at,h.id,h.name,h.category,h.currency,b.effective_date,b.amount,b.due,
    b.is_closure,s.previous_net,s.resulting_net
  from days d join finance.holdings h on h.currency=d.currency
  join lateral (select e.* from finance.balance_entries e where e.holding_id=h.id and e.effective_date<=d.day
    order by e.effective_date desc,e.save_order desc limit 1) b on true
  left join latest_save s on s.currency=d.currency
  order by d.day,h.currency,h.id;
$$;
revoke execute on function public.daily_net_worth(date) from public, anon, service_role;
grant execute on function public.daily_net_worth(date) to authenticated;
