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
  -- A data-only restore copies complete snapshots before savings entries.
  -- Only replay interactive, authenticated valuation changes.
  if new.owner_id=auth.uid() and exists (select 1 from finance.balance_entries b where b.holding_id=new.holding_id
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
    'balances',(select jsonb_agg(jsonb_build_object('holding_id',holding_id,'name',name,'month',month,'amount',amount)
      order by month,case when holding_id=p_new.source_id then 0 when holding_id=p_new.holding_id then 1
        when holding_id=p_old.source_id then 2 else 3 end,holding_id) from accounts),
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
