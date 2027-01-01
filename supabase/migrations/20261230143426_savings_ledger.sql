-- Keep all original activity and immutable balance snapshots. Legacy
-- savings receive version 1 and no effective date, so nothing is reposted.
alter table finance.balance_entries add column savings_adjustment boolean not null default false;
alter table finance.savings_entries
  drop constraint savings_entries_pkey,
  drop constraint savings_entries_kind_check,
  add column version integer not null default 1 check (version>0),
  add column removed boolean not null default false,
  add column effective_date date,
  add column source_id uuid,
  add primary key (owner_id,id,version),
  add constraint savings_entries_kind_check check (kind in ('contribution','withdrawal','interest','transfer')),
  add check (effective_date is null or
    (effective_date>=month and effective_date<month+interval '1 month')),
  add check ((kind='transfer')=(source_id is not null) and source_id is distinct from holding_id),
  add foreign key (owner_id,source_id) references finance.holdings(owner_id,id);

-- Existing entries were report-only. A null effective_date preserves this on
-- every revision. A tombstone prevents a lost-response retry reviving an entry.
create view finance.active_savings with (security_invoker=true) as
  select * from (
    select distinct on (owner_id,id) * from finance.savings_entries
    order by owner_id,id,version desc
  ) revisions where not removed;
grant select on finance.active_savings to authenticated;

-- Receipts are immutable. Replaying a request always returns the original
-- result, including after subsequent corrections or deletion.
create table finance.savings_receipts (
  owner_id uuid not null default auth.uid() references auth.users,
  request_id uuid not null,
  intent jsonb not null,
  response jsonb not null,
  currency text not null check (currency in ('EUR','DZD')),
  as_of date not null,
  previous_net bigint,
  resulting_net bigint,
  last_order bigint,
  primary key (owner_id,request_id)
);
alter table finance.savings_receipts enable row level security;
create policy own_savings_receipts on finance.savings_receipts to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
grant select, insert on finance.savings_receipts to authenticated;

create function public.savings_ledger(p_month date default null)
returns table (id uuid, month date, holding_id uuid, name text, category text,
  currency text, kind text, amount bigint, purpose text, saved_at timestamptz, institution text, account_type text,
  bank_account_type text, investment_holding_type text, source_id uuid, source_name text,
  version integer, affects_balance boolean)
language sql stable security invoker set search_path = '' as $$
  select e.id,e.month,e.holding_id,h.name,h.category,e.currency,e.kind,e.amount,e.purpose,e.saved_at,
    h.institution,h.account_type,h.bank_account_type,h.investment_holding_type,
    e.source_id,s.name,e.version,e.effective_date is not null
  from finance.active_savings e
  join finance.holdings h on (h.owner_id,h.id)=(e.owner_id,e.holding_id)
  left join finance.holdings s on (s.owner_id,s.id)=(e.owner_id,e.source_id)
  where p_month is null or date_trunc('year',e.month::timestamp)=date_trunc('year',p_month::timestamp)
  order by e.month desc,e.saved_at desc,e.id desc
$$;

create function finance.savings_date(p_month date,p_today date)
returns date language sql immutable strict security invoker set search_path = '' as $$
  select case when date_trunc('month',p_today::timestamp)=p_month then p_today
    else (p_month + interval '1 month')::date-1 end
$$;

create function public.savings_accounts(p_month date, p_today date)
returns table (holding_id uuid, name text, category text, currency text, institution text,
  account_type text, bank_account_type text, investment_holding_type text, amount bigint)
language sql stable security invoker set search_path = '' as $$
  select d.*,p.amount from public.savings_destinations(p_month) d
  join public.holding_positions(finance.savings_date(p_month,p_today)) p using (holding_id)
  where p.amount is not null and not p.is_closure
  order by d.currency,d.name,d.holding_id
$$;

-- Replay signed movements in their original order. Manual valuations are
-- absolute, so a correction cannot cross a later manual valuation. Reconcile
-- days even after the last movement on that date was removed. Only changed
-- end-of-day positions get a new snapshot. Review receipts stay immutable.
create function finance.replay_savings(p_holding_id uuid,p_from date)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  event record;
  prior finance.balance_entries;
  running bigint;
  weight bigint;
begin
  for event in
    with events as (
      select b.effective_date as day,b.saved_at,b.save_order,b.amount,b.weight_mg,
        null::bigint as delta,b.savings_adjustment
      from finance.balance_entries b where b.holding_id=p_holding_id
      union all
      select s.effective_date,s.saved_at,null,null,null,
        case when s.source_id=p_holding_id or s.kind='withdrawal' then -s.amount else s.amount end,false
      from finance.active_savings s
      where s.effective_date is not null and p_holding_id in (s.holding_id,s.source_id)
    )
    select *,lead(day) over ordered is distinct from day as day_end from events
    window ordered as (order by day,savings_adjustment,saved_at,save_order)
    order by day,savings_adjustment,saved_at,save_order
  loop
    if event.delta is not null then
      if running is null then raise exception 'Invalid savings destination'; end if;
      running := running + event.delta;
      if running < 0 then raise exception 'Insufficient balance'; end if;
      if running > 9007199254740991 then raise exception 'Total exceeds the supported amount'; end if;
    elsif not event.savings_adjustment then
      running := event.amount;
      weight := event.weight_mg;
    end if;
    -- On the final event for this day, the running balance includes every
    -- active movement. Compare against the snapshot visible to other RPCs.
    if event.day>=p_from and event.day_end then
      select * into prior from finance.balance_entries b where b.holding_id=p_holding_id
        and b.effective_date<=event.day order by effective_date desc,save_order desc limit 1;
      if running is distinct from prior.amount or weight is distinct from prior.weight_mg then
        insert into finance.balance_entries(holding_id,effective_date,previous_amount,amount,weight_mg,savings_adjustment)
        values(p_holding_id,event.day,prior.amount,running,weight,true);
      end if;
    end if;
  end loop;
end
$$;

-- A manual valuation entered late can change the base for later savings.
-- This trigger covers both the current balance APIs and legacy reviews.
create function finance.replay_after_valuation()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from finance.balance_entries b where b.holding_id=new.holding_id
      and b.effective_date>new.effective_date and b.savings_adjustment) then
    perform finance.replay_savings(new.holding_id,new.effective_date+1);
  end if;
  return null;
end
$$;
create trigger replay_after_valuation after insert on finance.balance_entries
  for each row when (not new.savings_adjustment)
  execute function finance.replay_after_valuation();

-- Preview and commit share a single calculation for all affected months
-- and both sides of transfers. Only contributions count toward a budget.
create function finance.savings_impact(p_old finance.savings_entries,p_new finance.savings_entries,p_today date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with affected as (
    select p_old.month as month,unnest(array[p_old.holding_id,p_old.source_id]) as holding_id
    where p_old.id is not null
    union
    select p_new.month,unnest(array[p_new.holding_id,p_new.source_id]) where not p_new.removed
  ), months as (select distinct month from affected),
  accounts as (
    select a.month,h.name,a.holding_id,p.amount
    from affected a join finance.holdings h on h.id=a.holding_id
    left join lateral (select e.amount from finance.balance_entries e
      where e.holding_id=a.holding_id and e.effective_date<=finance.savings_date(a.month,p_today)
      order by e.effective_date desc,e.save_order desc limit 1) p on true
  ), budgets as (
    select m.month,exists (select 1 from finance.monthly_budgets b
      where b.month=m.month and b.currency=p_new.currency) as has_plan,
      coalesce((select sum(amount) from finance.active_savings s
        where s.month=m.month and s.currency=p_new.currency and s.kind='contribution'),0) as amount
    from months m
  )
  select jsonb_build_object(
    'balances',(select jsonb_agg(jsonb_build_object('name',name,'month',month,'amount',amount)
      order by month,holding_id) from accounts),
    'budgets',(select jsonb_agg(jsonb_build_object('month',month,'hasPlan',has_plan,'amount',amount)
      order by month) from budgets))
$$;

create function public.change_savings_entry(p_request_id uuid,p_id uuid,p_version integer,
  p_entry jsonb,p_today date,p_preview boolean default false)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  request jsonb := jsonb_build_object('id',p_id,'version',p_version,'entry',p_entry);
  receipt finance.savings_receipts;
  prior finance.savings_entries;
  item finance.savings_entries;
  removing boolean := coalesce(p_entry,'null'::jsonb) in ('null'::jsonb,'{}'::jsonb);
  target uuid;
  earlier date;
  previous jsonb;
  updated jsonb;
  response jsonb;
  before_net bigint;
  after_net bigint;
  last_write bigint;
begin
  if auth.uid() is null or p_request_id is null or p_id is null or p_version is null or p_version<0
      or p_today is null or not isfinite(p_today) or p_preview is null then
    raise exception 'Invalid savings entry';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  select * into receipt from finance.savings_receipts where owner_id=auth.uid() and request_id=p_request_id;
  if found then
    if receipt.intent<>request then raise exception 'Savings request already used'; end if;
    return receipt.response;
  end if;
  select * into prior from finance.savings_entries where owner_id=auth.uid() and id=p_id
    order by version desc limit 1;
  if coalesce(prior.version,0)<>p_version or prior.removed or (removing and p_version=0) then
    raise exception 'Savings entry changed';
  end if;

  if removing then
    item := prior;
  else
    select month,holding_id,source_id,currency,kind,amount,nullif(btrim(purpose),'')
      into item.month,item.holding_id,item.source_id,item.currency,item.kind,item.amount,item.purpose
      from jsonb_to_record(p_entry) as e(month date,holding_id uuid,source_id uuid,
        currency text,kind text,amount bigint,purpose text);
    if item.month is null or not isfinite(item.month) or extract(day from item.month)<>1
        or item.month not between date '0001-01-01' and date '9999-12-01'
        or item.amount is null or item.amount not between 1 and 9007199254740991
        or item.kind is null or item.kind not in ('contribution','withdrawal','interest','transfer')
        or (item.kind='transfer')<>(item.source_id is not null)
        or (p_version>0 and item.currency is distinct from prior.currency) then
      raise exception 'Invalid savings entry';
    end if;
    if item.holding_id=item.source_id then raise exception 'Choose two different accounts'; end if;

    if p_version=0 or prior.effective_date is not null then
      item.effective_date := case when prior.month=item.month then prior.effective_date
        else finance.savings_date(item.month,p_today) end;
      if (select count(*) from public.savings_accounts(item.month,item.effective_date) a
          where a.currency=item.currency and a.holding_id in (item.holding_id,item.source_id))
          <> (case when item.kind='transfer' then 2 else 1 end) then
        raise exception 'Invalid savings destination';
      end if;
    elsif item.kind='transfer' or not exists (select 1 from public.savings_destinations(item.month) d
        where d.holding_id=item.holding_id and d.currency=item.currency) then
      raise exception 'Invalid savings destination';
    end if;
  end if;
  item.id := p_id;
  item.owner_id := auth.uid();
  item.version := p_version+1;
  item.removed := removing;
  item.saved_at := coalesce(prior.saved_at,clock_timestamp());

  previous := finance.savings_impact(prior,item,p_today);
  before_net := finance.net_at_order(p_today,item.currency,9223372036854775807);
  insert into finance.savings_entries select item.*;
  if not removing and (select sum(amount) from finance.active_savings
      where currency=item.currency and kind=item.kind)>9007199254740991 then
    raise exception 'Total exceeds the supported amount';
  end if;
  earlier := least(prior.effective_date,item.effective_date);
  if earlier is not null then
    for target in select distinct id from unnest(array[prior.holding_id,prior.source_id,
        item.holding_id,item.source_id]) id where id is not null loop
      perform finance.replay_savings(target,earlier);
    end loop;
    perform finance.check_balance_totals(earlier,array[item.currency]);
  end if;
  after_net := finance.net_at_order(p_today,item.currency,9223372036854775807);
  if before_net is distinct from after_net then
    select max(save_order) into last_write from finance.balance_entries where savings_adjustment;
  end if;
  updated := finance.savings_impact(prior,item,p_today);
  select jsonb_object_agg(section,rows) into response from (
    select section,jsonb_agg((r.value-'amount') || jsonb_build_object(
        'before',previous->section->(r.ordinality::int-1)->'amount','after',r.value->'amount')
        order by r.ordinality) as rows
    from unnest(array['balances','budgets']) section
    cross join lateral jsonb_array_elements(updated->section) with ordinality r
    group by section
  ) impacts;
  response := response || jsonb_build_object('id',p_id,'version',item.version);
  -- Raising within this exception block rolls back the candidate revision
  -- and every derived snapshot, while preserving the computed preview.
  if p_preview then raise sqlstate 'PZ001'; end if;
  insert into finance.savings_receipts(request_id,intent,response,currency,as_of,previous_net,resulting_net,last_order)
    values (p_request_id,request,response,item.currency,p_today,before_net,after_net,last_write);
  return response;
exception
  when sqlstate 'PZ001' then return response;
  when data_exception then raise exception 'Invalid savings entry';
end
$$;

revoke execute on function public.savings_ledger(date),public.savings_accounts(date,date),
  public.change_savings_entry(uuid,uuid,integer,jsonb,date,boolean),finance.savings_date(date,date),
  finance.replay_savings(uuid,date),finance.replay_after_valuation(),
  finance.savings_impact(finance.savings_entries,finance.savings_entries,date) from public,anon,service_role;
grant execute on function public.savings_ledger(date),public.savings_accounts(date,date),
  public.change_savings_entry(uuid,uuid,integer,jsonb,date,boolean),finance.savings_date(date,date),
  finance.replay_savings(uuid,date),finance.replay_after_valuation(),
  finance.savings_impact(finance.savings_entries,finance.savings_entries,date) to authenticated;

create or replace function public.savings_activity(p_month date)
returns table (id uuid, month date, holding_id uuid, name text, category text,
  currency text, kind text, amount bigint, purpose text, saved_at timestamptz, institution text, account_type text,
  bank_account_type text, investment_holding_type text)
language sql stable security invoker set search_path = ''
as $$
  select e.id,e.month,e.holding_id,h.name,h.category,e.currency,e.kind,e.amount,e.purpose,e.saved_at,
    h.institution,h.account_type,h.bank_account_type,h.investment_holding_type
  from finance.active_savings e
  join finance.holdings h on (h.owner_id,h.id)=(e.owner_id,e.holding_id)
  where e.month >= date_trunc('year',p_month::timestamp)
    and e.month < date_trunc('year',p_month::timestamp) + interval '1 year'
  order by e.month desc,e.saved_at desc,e.id desc
$$;

create or replace function public.save_savings_entry(p_id uuid, p_month date, p_holding_id uuid,
  p_currency text, p_kind text, p_amount bigint, p_purpose text default null)
returns uuid language plpgsql security invoker set search_path = ''
as $$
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
  select * into prior from finance.savings_entries where owner_id=auth.uid() and id=p_id
    order by version desc limit 1;
  if found then
    if prior.removed or (prior.month,prior.holding_id,prior.currency,prior.kind,prior.amount,prior.purpose)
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

  if (select sum(amount) from finance.active_savings
      where owner_id=auth.uid() and currency=p_currency and kind=p_kind
        and month >= date_trunc('year',p_month::timestamp)
        and month < date_trunc('year',p_month::timestamp) + interval '1 year') > 9007199254740991 then
    raise exception 'Total exceeds the supported amount';
  end if;
  return p_id;
end
$$;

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

create or replace function finance.apply_holding_entry(p_item jsonb, p_today date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  holding finance.holdings;
  entry finance.balance_entries;
  current_entry finance.balance_entries;
  dated_entry finance.balance_entries;
  affects boolean := true;
  item record;
  resolved_weight bigint;
begin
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
      if exists (select 1 from finance.active_savings se where se.owner_id=auth.uid()
        and holding.id in (se.holding_id,se.source_id) and se.month>=date_trunc('month',item.valuation_date::timestamp)::date)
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

  if coalesce(item.is_closure,false) then
    update finance.holdings set closed_on=item.valuation_date where id=holding.id;
  end if;
  insert into finance.balance_entries(holding_id,effective_date,previous_amount,amount,due,is_closure,weight_mg)
    values (holding.id,item.valuation_date,dated_entry.amount,item.amount,item.due,coalesce(item.is_closure,false),resolved_weight)
    returning * into entry;
  return jsonb_build_object('holding_id', holding.id, 'entry_id', entry.id,
    'affects_current', affects);
end;
$$;

create or replace function public.daily_net_worth(p_today date)
returns table (position_date date, saved_at timestamptz, holding_id uuid, name text,
  category text, currency text, valuation_date date, amount bigint, due bigint,
  is_closure boolean, previous_net bigint, resulting_net bigint, added_holding_id uuid, institution text, account_type text, bank_account_type text, investment_holding_type text, weight_mg bigint)
language sql stable security invoker set search_path = '' as $$
  with group_writes as (
    select i.group_id,i.action,e.*,h.currency,g.receipt
    from finance.balance_group_items i
    join finance.balance_groups g on g.owner_id=i.owner_id and g.request_id=i.group_id
    join finance.balance_entries e on e.owner_id=i.owner_id and e.id=i.entry_id
    join finance.holdings h on h.id=i.holding_id
    where i.action<>'reference'
  ), independent_entries as (
    select entry_id from finance.holding_saves where entry_id is not null
    union all select id from group_writes
    union all select id from finance.balance_entries where savings_adjustment
  ), cutoff as (
    select h.currency, min(e.effective_date) as first_day
    from independent_entries s join finance.balance_entries e on e.id=s.entry_id
    join finance.holdings h on h.id=e.holding_id group by h.currency
  ), days as (
    select h.currency, e.effective_date as day, max(e.saved_at) as saved_at
    from finance.balance_entries e join finance.holdings h on h.id=e.holding_id
    join cutoff c on c.currency=h.currency
    where e.effective_date between c.first_day and p_today group by h.currency,e.effective_date
  ), current_entries as (
    select distinct on (e.holding_id) e.id,e.save_order
    from finance.balance_entries e where e.effective_date<=p_today
    order by e.holding_id,e.effective_date desc,e.save_order desc
  ), single_saves as (
    select distinct on (h.currency) h.currency,s.previous_net,s.resulting_net,e.save_order,
      case when not (s.item ? 'holding_id') then s.holding_id end as added_holding_id
    from finance.holding_saves s join finance.balance_entries e on e.id=s.entry_id
    join finance.holdings h on h.id=s.holding_id
    join current_entries c on c.id=e.id
    where e.effective_date<=p_today and s.affects_current
    order by h.currency,e.save_order desc
  ), grouped_saves as (
    select w.currency,(w.receipt->>'current_before')::bigint as previous_net,
      (w.receipt->>'current_after')::bigint as resulting_net,max(w.save_order) as save_order,
      (array_agg(w.holding_id order by w.save_order) filter (where w.action='create'))[1] as added_holding_id
    from group_writes w left join current_entries c on c.id=w.id
    where w.effective_date<=p_today and (w.receipt->>'affects_current')::boolean
    group by w.currency,w.group_id,w.receipt
    having count(c.id)>0
  ), independent as (
    select distinct on (currency) * from (
      select * from single_saves union all select * from grouped_saves
      union all
      select s.currency,s.previous_net,s.resulting_net,s.last_order,null::uuid
      from finance.savings_receipts s where s.last_order is not null and s.as_of<=p_today
    ) saves order by currency,save_order desc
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
      and not exists (select 1 from independent_entries hs where hs.entry_id=e.id)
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
