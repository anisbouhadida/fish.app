-- One operation creates a holding and its first dated valuation. Retain the
-- original outcome for safe retries and the most recent net-worth comparison.
create table finance.holding_saves (
  owner_id uuid not null default auth.uid() references auth.users,
  request_id uuid not null,
  item jsonb not null,
  holding_id uuid not null,
  entry_id uuid not null,
  previous_net bigint,
  resulting_net bigint not null,
  primary key (owner_id, request_id),
  foreign key (owner_id, holding_id, entry_id) references finance.balance_entries(owner_id, holding_id, id)
);
alter table finance.holding_saves enable row level security;
create policy own_holding_saves on finance.holding_saves to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
grant select, insert on finance.holding_saves to authenticated;

create function public.save_holding(p_request_id uuid, p_item jsonb, p_today date)
returns uuid language plpgsql security invoker set search_path = '' as $$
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
    if prior.item <> p_item then raise exception 'Request ID already used for a different holding'; end if;
    return prior.holding_id;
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
  -- A newly tracked holding contributes from its valuation date onward.
  if exists (
    select 1 from (select distinct effective_date from finance.balance_entries where effective_date >= item.valuation_date) d
    cross join lateral public.review_balances(d.effective_date) b
    where b.currency = holding.currency and b.amount is not null
    group by d.effective_date, (b.category in ('current_debt','credit','long_term_debt'))
    having sum(b.amount) > 9007199254740991
  ) then raise exception 'Total exceeds the supported amount'; end if;
  select sum(case when b.category in ('current_debt','credit','long_term_debt') then -b.amount else b.amount end)
    into after_net from public.review_balances(p_today) b where b.currency = holding.currency;
  insert into finance.holding_saves(request_id,item,holding_id,entry_id,previous_net,resulting_net)
    values (p_request_id,p_item,holding.id,entry.id,before_net,after_net);
  return holding.id;
end;
$$;
revoke execute on function public.save_holding(uuid,jsonb,date) from public, anon, service_role;
grant execute on function public.save_holding(uuid,jsonb,date) to authenticated;

-- Daily positions after the first independent save in each currency. Closure
-- entries remain represented so a final closed account produces a zero total.
create function public.daily_net_worth(p_today date)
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
  ), latest_save as (
    select distinct on (h.currency) h.currency,s.previous_net,s.resulting_net,e.save_order
    from finance.holding_saves s join finance.balance_entries e on e.id=s.entry_id
    join finance.holdings h on h.id=s.holding_id
    where e.effective_date<=p_today and not exists (
      select 1 from finance.balance_entries later join finance.holdings other on other.id=later.holding_id
      where other.currency=h.currency and later.save_order>e.save_order and later.effective_date<=p_today
    )
    order by h.currency,e.save_order desc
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
