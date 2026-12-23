alter table finance.holding_saves add column affects_current boolean not null default true;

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
    confirmed_unchanged boolean);
  if item.valuation_date is null or not isfinite(item.valuation_date) or item.valuation_date > p_today
    or item.amount is null then raise exception 'Invalid holding valuation'; end if;

  if item.holding_id is null then
    if coalesce(item.is_closure,false) then raise exception 'Invalid closure'; end if;
    insert into finance.holdings(name, category, currency, institution, account_type)
      values (btrim(item.name), item.category, item.currency, nullif(btrim(item.institution),''), nullif(btrim(item.account_type),''))
      returning * into holding;
  else
    select * into holding from finance.holdings where id=item.holding_id;
    if not found or (holding.closed_on is not null and holding.closed_on<=p_today) then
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

  before_net := finance.net_at_order(p_today,holding.currency,9223372036854775807);
  if coalesce(item.is_closure,false) then
    update finance.holdings set closed_on=item.valuation_date where id=holding.id;
  end if;
  insert into finance.balance_entries(holding_id,effective_date,previous_amount,amount,due,is_closure)
    values (holding.id,item.valuation_date,dated_entry.amount,item.amount,item.due,coalesce(item.is_closure,false))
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

-- A cancellation and a late save contend on the same owner lock. A null
-- item is a durable cancellation, so that request can never create a holding.
create or replace function public.cancel_holding_save(p_request_id uuid)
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
    'previous_net',prior.previous_net,'resulting_net',prior.resulting_net,'affects_current',prior.affects_current);
end;
$$;
revoke execute on function public.cancel_holding_save(uuid) from public, anon, service_role;
grant execute on function public.cancel_holding_save(uuid) to authenticated;

-- Current or historical holdings, including closure entries and not-yet-valued holdings.
create function public.holding_positions(p_date date)
returns table (holding_id uuid, entry_id uuid, name text, category text, currency text,
  institution text, account_type text, valuation_date date, amount bigint, due bigint,
  review_date date, saved_at timestamptz, is_closure boolean, carried boolean)
language sql stable security invoker set search_path = '' as $$
  select h.id,b.id,h.name,h.category,h.currency,h.institution,h.account_type,
    b.effective_date,b.amount,b.due,null::date,b.saved_at,coalesce(b.is_closure,false),false
  from finance.holdings h
  left join lateral (
    select e.* from finance.balance_entries e where e.holding_id=h.id and e.effective_date<=p_date
    order by e.effective_date desc,e.save_order desc limit 1
  ) b on true
  order by h.category,h.name,h.id
$$;
revoke execute on function public.holding_positions(date) from public, anon, service_role;
grant execute on function public.holding_positions(date) to authenticated;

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
      g.save_order
    from legacy_groups g
    order by g.currency,g.save_order desc
  ), latest_save as (
    select distinct on (s.currency) s.currency,s.previous_net,s.resulting_net,s.save_order
    from (select * from independent union all select * from latest_legacy) s
    order by s.currency,s.save_order desc
  )
  select d.day,max(b.saved_at) over (partition by d.day,h.currency),h.id,h.name,h.category,h.currency,b.effective_date,b.amount,b.due,
    b.is_closure,s.previous_net,s.resulting_net
  from days d join finance.holdings h on h.currency=d.currency
  join lateral (select e.* from finance.balance_entries e where e.holding_id=h.id and e.effective_date<=d.day
    order by e.effective_date desc,e.save_order desc limit 1) b on true
  left join latest_save s on s.currency=d.currency
  order by d.day,h.currency,h.id;
$$;
revoke execute on function public.daily_net_worth(date) from public, anon, service_role;
grant execute on function public.daily_net_worth(date) to authenticated;
