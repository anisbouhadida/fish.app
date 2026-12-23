-- Weight is an optional measurement attached to the dated balance entry.
-- Existing valuations and frozen receipts have unknown weight (NULL).
alter table finance.balance_entries
  add column weight_mg bigint check (weight_mg between 1 and 9007199254740991);
alter table finance.review_items
  add column weight_mg bigint check (weight_mg is null or (category='gold' and weight_mg between 1 and 9007199254740991));

create or replace function public.save_holding(p_request_id uuid, p_item jsonb, p_today date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  prior finance.holding_saves;
  holding finance.holdings;
  entry finance.balance_entries;
  current_entry finance.balance_entries;
  dated_entry finance.balance_entries;
  affects boolean := true;
  item record;
  before_net bigint;
  after_net bigint;
  resolved_weight bigint;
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
      'previous_net',prior.previous_net,'resulting_net',prior.resulting_net,'affects_current',prior.affects_current);
  end if;
  select * into item from jsonb_to_record(p_item) as x(name text, category text, currency text,
    institution text, account_type text, valuation_date date, amount bigint, due bigint,
    holding_id uuid, expected_entry_id uuid, expected_date_entry_id uuid, is_closure boolean,
    confirmed_unchanged boolean, bank_account_type text, investment_holding_type text,
    weight_mg bigint, confirmed_weight boolean);
  if item.valuation_date is null or not isfinite(item.valuation_date) or item.valuation_date > p_today
    or item.amount is null then raise exception 'Invalid holding valuation'; end if;

  if item.holding_id is null then
    if coalesce(item.is_closure,false) then raise exception 'Invalid closure'; end if;
    item.institution := nullif(btrim(item.institution),'');
    item.account_type := nullif(btrim(item.account_type),'');
    if item.category='bank' then
      if item.bank_account_type is null or item.bank_account_type not in
        ('checking','savings','regulated_savings','money_market_deposit','other')
        or item.institution is null or item.investment_holding_type is not null
        or (item.bank_account_type='other' and (item.account_type is null or char_length(item.account_type)>80))
      then raise exception 'Invalid bank account details'; end if;
      item.account_type := case item.bank_account_type
        when 'checking' then 'Checking account (current account)'
        when 'savings' then 'Savings account'
        when 'regulated_savings' then 'Regulated savings account'
        when 'money_market_deposit' then 'Money market deposit account'
        else item.account_type
      end;
    elsif item.category='investment' then
      if item.investment_holding_type is null or item.investment_holding_type not in ('account','business','other')
        or item.bank_account_type is not null or item.account_type is not null
        or (item.investment_holding_type='account' and item.institution is null)
        or (item.investment_holding_type<>'account' and item.institution is not null)
      then raise exception 'Invalid investment holding details'; end if;
    elsif item.institution is not null or item.account_type is not null or item.bank_account_type is not null
      or item.investment_holding_type is not null
    then raise exception 'Invalid holding details'; end if;
    insert into finance.holdings(name, category, currency, institution, account_type, bank_account_type, investment_holding_type)
      values (btrim(item.name), item.category, item.currency, item.institution, item.account_type,
        item.bank_account_type,item.investment_holding_type)
      returning * into holding;
  else
    if p_item ?| array['name','category','currency','institution','account_type','bank_account_type','investment_holding_type']
    then raise exception 'Holding details cannot be changed'; end if;
    select * into holding from finance.holdings where id=item.holding_id;
    if not found then
      raise exception 'Holding balance changed';
    end if;
    if not (p_item ? 'expected_entry_id' and p_item ? 'expected_date_entry_id') then
      raise exception 'Holding balance changed';
    end if;
    select * into current_entry from finance.balance_entries
      where holding_id=holding.id and effective_date<=p_today
      order by effective_date desc,save_order desc limit 1;
    select * into dated_entry from finance.balance_entries
      where holding_id=holding.id and effective_date<=item.valuation_date
      order by effective_date desc,save_order desc limit 1;
    if current_entry.id is distinct from item.expected_entry_id or dated_entry.id is distinct from item.expected_date_entry_id then
      raise exception 'Holding balance changed';
    end if;
    if holding.closed_on is not null and holding.closed_on<=item.valuation_date then
      raise exception 'Holding balance changed';
    end if;
    affects := current_entry.id is null or item.valuation_date>=current_entry.effective_date;
    if coalesce(item.is_closure,false) then
      if holding.closed_on is not null or current_entry.id is null or not affects
        or coalesce(item.due,0)<>0
        or (holding.category in ('current_debt','credit','long_term_debt') and item.amount<>0)
        or exists (select 1 from finance.balance_entries e where e.holding_id=holding.id and e.effective_date>item.valuation_date)
      then raise exception 'Invalid closure'; end if;
      if exists (select 1 from finance.savings_entries se where se.owner_id=auth.uid()
        and se.holding_id=holding.id and se.month>=date_trunc('month',item.valuation_date::timestamp)::date)
      then raise exception 'Closure conflicts with savings activity'; end if;
    elsif dated_entry.id is not null and dated_entry.amount=item.amount
      and dated_entry.due is not distinct from item.due and not coalesce(item.confirmed_unchanged,false)
    then raise exception 'Confirm unchanged balance'; end if;
  end if;
  if (item.due is not null and holding.category not in ('current_debt','credit','long_term_debt'))
    or (holding.category='current_debt' and item.due is distinct from item.amount)
  then raise exception 'Invalid holding valuation'; end if;

  -- Unspecified weight is carried from the selected date for older callers.
  -- Explicit null means unknown, and must never borrow a later valuation.
  resolved_weight := case when p_item ? 'weight_mg' then item.weight_mg else dated_entry.weight_mg end;
  if resolved_weight is not null and (holding.category<>'gold' or resolved_weight not between 1 and 9007199254740991) then
    raise exception 'Invalid gold weight';
  end if;
  if item.holding_id is not null and holding.category='gold'
    and resolved_weight is distinct from dated_entry.weight_mg
    and not coalesce(item.confirmed_weight,false) then
    raise exception 'Confirm gold weight value';
  end if;

  before_net := finance.net_at_order(p_today,holding.currency,9223372036854775807);
  if coalesce(item.is_closure,false) then
    update finance.holdings set closed_on=item.valuation_date where id=holding.id;
  end if;
  insert into finance.balance_entries(holding_id,effective_date,previous_amount,amount,due,is_closure,weight_mg)
    values (holding.id,item.valuation_date,dated_entry.amount,item.amount,item.due,coalesce(item.is_closure,false),resolved_weight)
    returning * into entry;
  perform finance.check_balance_totals(item.valuation_date, array[holding.currency]);
  after_net := finance.net_at_order(p_today,holding.currency,9223372036854775807);
  insert into finance.holding_saves(request_id,item,holding_id,entry_id,previous_net,resulting_net,affects_current)
    values (p_request_id,p_item,holding.id,entry.id,before_net,after_net,affects);
  return jsonb_build_object('holding_id',holding.id,'entry_id',entry.id,
    'previous_net',before_net,'resulting_net',after_net,'affects_current',affects);
end;
$$;
revoke execute on function public.save_holding(uuid,jsonb,date) from public, anon, service_role;
grant execute on function public.save_holding(uuid,jsonb,date) to authenticated;

drop function public.holding_positions(date);
create function public.holding_positions(p_date date)
returns table (holding_id uuid, entry_id uuid, name text, category text, currency text,
  institution text, account_type text, valuation_date date, amount bigint, due bigint,
  review_date date, saved_at timestamptz, is_closure boolean, carried boolean, bank_account_type text, investment_holding_type text, weight_mg bigint)
language sql stable security invoker set search_path = '' as $$
  select h.id,b.id,h.name,h.category,h.currency,h.institution,h.account_type,
    b.effective_date,b.amount,b.due,null::date,b.saved_at,coalesce(b.is_closure,false),false,h.bank_account_type,h.investment_holding_type,b.weight_mg
  from finance.holdings h
  left join lateral (
    select e.* from finance.balance_entries e where e.holding_id=h.id and e.effective_date<=p_date
    order by e.effective_date desc,e.save_order desc limit 1
  ) b on true
  order by h.category,h.name,h.id
$$;
revoke execute on function public.holding_positions(date) from public, anon, service_role;
grant execute on function public.holding_positions(date) to authenticated;

drop function public.daily_net_worth(date);
create function public.daily_net_worth(p_today date)
returns table (position_date date, saved_at timestamptz, holding_id uuid, name text,
  category text, currency text, valuation_date date, amount bigint, due bigint,
  is_closure boolean, previous_net bigint, resulting_net bigint, added_holding_id uuid, institution text, account_type text, bank_account_type text, investment_holding_type text, weight_mg bigint)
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
    select distinct on (h.currency) h.currency,s.previous_net,s.resulting_net,e.save_order,
      case when not (s.item ? 'holding_id') then s.holding_id end as added_holding_id
    from finance.holding_saves s join finance.balance_entries e on e.id=s.entry_id
    join finance.holdings h on h.id=s.holding_id
    where e.effective_date<=p_today and s.affects_current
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
    join cutoff co on co.currency=h.currency
    left join independent s on s.currency=h.currency
    join finance.review_items i on i.entry_id=e.id
    join finance.reviews r on r.id=i.review_id
    where e.effective_date<=p_today and (s.save_order is null or e.save_order>s.save_order)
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
      g.save_order,null::uuid as added_holding_id
    from legacy_groups g
    order by g.currency,g.save_order desc
  ), latest_save as (
    select distinct on (s.currency) s.currency,s.previous_net,s.resulting_net,s.save_order,s.added_holding_id
    from (select * from independent union all select * from latest_legacy) s
    order by s.currency,s.save_order desc
  )
  select d.day,max(b.saved_at) over (partition by d.day,h.currency),h.id,h.name,h.category,h.currency,b.effective_date,b.amount,b.due,
    b.is_closure,s.previous_net,s.resulting_net,s.added_holding_id,
    h.institution,h.account_type,h.bank_account_type,h.investment_holding_type,b.weight_mg
  from days d join finance.holdings h on h.currency=d.currency
  join lateral (select e.* from finance.balance_entries e where e.holding_id=h.id and e.effective_date<=d.day
    order by e.effective_date desc,e.save_order desc limit 1) b on true
  left join latest_save s on s.currency=d.currency
  order by d.day,h.currency,h.id;
$$;
revoke execute on function public.daily_net_worth(date) from public, anon, service_role;
grant execute on function public.daily_net_worth(date) to authenticated;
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
      if exists (select 1 from finance.savings_entries s
        where s.owner_id=auth.uid() and s.holding_id=holding.id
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

drop function public.review_balances(date,uuid);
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

revoke execute on function public.review_balances(date,uuid) from public, anon, service_role;
grant execute on function public.review_balances(date,uuid) to authenticated;

drop function public.review_history();
create function public.review_history()
returns table (
  review_id uuid, review_date date, save_order bigint, saved_at timestamptz,
  holding_id uuid, name text, category text, currency text,
  valuation_date date, amount bigint, due bigint, is_closure boolean, carried boolean, institution text, account_type text,
  bank_account_type text, investment_holding_type text, weight_mg bigint
)
language sql stable
security invoker
set search_path = ''
as $$
  select r.id, r.review_date, r.save_order, r.saved_at,
         i.holding_id, i.name, i.category, i.currency,
         i.valuation_date, i.amount, i.due, e.is_closure, finance.was_carried(i.entry_id, r.save_order),
         i.institution,i.account_type,i.bank_account_type,i.investment_holding_type,i.weight_mg
  from finance.reviews r
  join finance.review_items i on (r.owner_id, r.id) = (i.owner_id, i.review_id)
  join finance.balance_entries e on e.id = i.entry_id
  order by r.review_date, r.save_order, i.holding_id
$$;

revoke execute on function public.review_history() from public, anon, service_role;
grant execute on function public.review_history() to authenticated;

drop function public.balance_history(uuid);
create function public.balance_history(p_holding_id uuid)
returns table (
  effective_date date, saved_at timestamptz, previous_amount bigint, amount bigint, is_closure boolean, weight_mg bigint
)
language sql stable security invoker set search_path = ''
as $$
  select e.effective_date, e.saved_at, e.previous_amount, e.amount, e.is_closure, e.weight_mg
  from finance.balance_entries e
  where e.holding_id = p_holding_id
  order by e.effective_date desc, e.save_order desc
$$;

revoke execute on function public.balance_history(uuid) from public, anon, service_role;
grant execute on function public.balance_history(uuid) to authenticated;
