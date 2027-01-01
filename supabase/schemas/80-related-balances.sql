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
revoke execute on function finance.apply_holding_entry(jsonb,date) from public, anon, service_role;
grant execute on function finance.apply_holding_entry(jsonb,date) to authenticated;

create or replace function public.save_holding(p_request_id uuid, p_item jsonb, p_today date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  prior finance.holding_saves;
  applied jsonb;
  unit text;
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

  select currency into unit from finance.holdings where id=(p_item->>'holding_id')::uuid;
  unit := coalesce(unit, p_item->>'currency');
  before_net := finance.net_at_order(p_today,unit,9223372036854775807);
  applied := finance.apply_holding_entry(p_item,p_today);
  perform finance.check_balance_totals((p_item->>'valuation_date')::date,array[unit]);
  after_net := finance.net_at_order(p_today,unit,9223372036854775807);
  insert into finance.holding_saves(request_id,item,holding_id,entry_id,previous_net,resulting_net,affects_current)
    values (p_request_id,p_item,(applied->>'holding_id')::uuid,(applied->>'entry_id')::uuid,
      before_net,after_net,(applied->>'affects_current')::boolean);
  return applied || jsonb_build_object('previous_net',before_net,'resulting_net',after_net);
end;
$$;

create table finance.balance_groups (
  owner_id uuid not null default auth.uid() references auth.users,
  request_id uuid not null,
  intent jsonb,
  receipt jsonb,
  primary key (owner_id, request_id),
  check ((intent is null) = (receipt is null))
);

create table finance.balance_group_items (
  owner_id uuid not null default auth.uid(),
  group_id uuid not null,
  client_id uuid not null,
  holding_id uuid not null,
  entry_id uuid not null,
  action text not null check (action in ('create','update','close','reference')),
  primary key (owner_id, group_id, holding_id),
  unique (owner_id, group_id, client_id),
  foreign key (owner_id, group_id) references finance.balance_groups(owner_id,request_id),
  foreign key (owner_id, holding_id, entry_id) references finance.balance_entries(owner_id,holding_id,id)
);
create unique index balance_group_origin on finance.balance_group_items(owner_id,entry_id) where action <> 'reference';
create index balance_group_links on finance.balance_group_items(owner_id,holding_id,entry_id);

alter table finance.balance_groups enable row level security;
alter table finance.balance_group_items enable row level security;
create policy own_balance_groups on finance.balance_groups to authenticated
  using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy own_balance_group_items on finance.balance_group_items to authenticated
  using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
grant select, insert on finance.balance_groups, finance.balance_group_items to authenticated;

create function public.balance_group_context(p_today date, p_currency text)
returns table (holding_id uuid, reserved bigint)
language sql stable security invoker set search_path='' as $$
  select b.holding_id,b.reserved from finance.reserve_balances(p_currency,p_today) b
  where b.closed_on is null and b.reserved > 0 and b.reserved <= b.balance;
$$;

create function public.save_balance_group(p_request_id uuid, p_group jsonb, p_today date)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  existing finance.balance_groups;
  effective date;
  unit text;
  current_before bigint;
  dated_before bigint;
  member jsonb;
  item jsonb;
  result jsonb;
  receipt jsonb;
  members jsonb := '[]';
  action text;
  target uuid;
  owner uuid := auth.uid();
  latest finance.balance_entries;
  dated finance.balance_entries;
  reference finance.balance_entries;
  affects boolean;
  reserve bigint;
  member_id uuid;
  failure text;
  max_order bigint := 9223372036854775807;
begin
  if owner is null or p_request_id is null then raise exception 'Invalid group request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner::text,0));
  select * into existing from finance.balance_groups where owner_id=owner and request_id=p_request_id;
  if found then
    if existing.intent is null then raise exception 'Balance group cancelled'; end if;
    if existing.intent is distinct from p_group then raise exception 'Group request already used'; end if;
    return existing.receipt;
  end if;

  effective := (p_group->>'effective_date')::date;
  unit := p_group->>'currency';
  if p_today is null or not isfinite(p_today) or effective is null or not isfinite(effective)
    or effective > p_today or unit is null or unit not in ('EUR','DZD')
    or jsonb_typeof(p_group->'rows') is distinct from 'array'
    or not (p_group ?& array['current_before','dated_before','preview_date'])
    or char_length(coalesce(p_group->>'note','')) > 500
  then raise exception 'Invalid balance group'; end if;
  if (p_group->>'preview_date')::date is distinct from p_today then raise exception 'Balance group changed'; end if;
  if jsonb_array_length(p_group->'rows') < 2
    or not exists (select 1 from jsonb_array_elements(p_group->'rows') r where r->>'action' <> 'reference')
    or exists (select 1 from jsonb_array_elements(p_group->'rows') r
      group by (r->>'client_id')::uuid having count(*) > 1 or (r->>'client_id')::uuid is null)
    or exists (select 1 from jsonb_array_elements(p_group->'rows') r where r->'item'->>'holding_id' is not null
      group by (r->'item'->>'holding_id')::uuid having count(*) > 1)
  then raise exception 'Invalid balance group'; end if;

  current_before := finance.net_at_order(p_today,unit,max_order);
  dated_before := finance.net_at_order(effective,unit,max_order);
  if current_before is distinct from (p_group->>'current_before')::bigint
    or dated_before is distinct from (p_group->>'dated_before')::bigint
  then raise exception 'Balance group changed'; end if;

  for member in select * from jsonb_array_elements(p_group->'rows') loop
    member_id := (member->>'client_id')::uuid;
    action := member->>'action';
    item := member->'item';
    target := (item->>'holding_id')::uuid;
    begin
      if action is null or action not in ('create','update','close','reference')
        or jsonb_typeof(item) is distinct from 'object' or (action='create') <> (target is null)
      then raise exception 'Invalid balance group row'; end if;
      if target is null then
        if item->>'currency' is distinct from unit then raise exception 'Invalid balance group currency'; end if;
      else
        if not exists (select 1 from finance.holdings where id=target and owner_id=owner and currency=unit)
          or not (item ?& array['expected_entry_id','expected_date_entry_id'])
        then raise exception 'Holding balance changed'; end if;

        select * into latest from finance.balance_entries where holding_id=target and effective_date<=p_today
          order by effective_date desc,save_order desc limit 1;
        select * into dated from finance.balance_entries where holding_id=target and effective_date<=effective
          order by effective_date desc,save_order desc limit 1;
        if latest.id is distinct from (item->>'expected_entry_id')::uuid
          or dated.id is distinct from (item->>'expected_date_entry_id')::uuid
        then raise exception 'Holding balance changed'; end if;
      end if;

      if action='reference' then
        select * into reference from finance.balance_entries
          where id=(member->>'reference_entry_id')::uuid and holding_id=target and owner_id=owner
            and effective_date between effective and p_today;
        if not found or exists (select 1 from finance.balance_entries e
          where e.holding_id=target and e.effective_date=reference.effective_date and e.save_order>reference.save_order)
        then raise exception 'Saved balance changed'; end if;
        result := jsonb_build_object('holding_id',target,'entry_id',reference.id,'affects_current',false);
      else
        if action='close' and (member->>'confirmed_close')::boolean is distinct from true
        then raise exception 'Confirm closure'; end if;
        reserve := null;
        if target is not null and (latest.id is null or effective >= latest.effective_date) then
          select c.reserved into reserve from public.balance_group_context(p_today,unit) c
            where c.holding_id=target and (action='close' or c.reserved > (item->>'amount')::bigint);
        end if;
        if reserve is distinct from (member->>'reserve_excluded')::bigint then raise exception 'Reserve designation changed'; end if;
        result := finance.apply_holding_entry(item || jsonb_build_object('valuation_date',effective,
          'is_closure', action='close'),p_today);
      end if;
      members := members || jsonb_build_array(result || jsonb_build_object('action',action,'client_id',member_id));
    exception when raise_exception or data_exception or integrity_constraint_violation then
      get stacked diagnostics failure = message_text;
      if sqlstate <> 'P0001' then failure := 'Check the holding details and amount'; end if;
      raise exception using message=failure, detail=member_id::text;
    end;
  end loop;

  perform finance.check_balance_totals(effective,array[unit]);
  select bool_or((r->>'affects_current')::boolean) into affects from jsonb_array_elements(members) r;
  receipt := jsonb_build_object('group_id',p_request_id,'currency',unit,'effective_date',effective,
    'preview_date',p_today,'saved_at',statement_timestamp(),'note',nullif(btrim(p_group->>'note'),''),
    'dated_before',dated_before,'dated_after',finance.net_at_order(effective,unit,max_order),
    'current_before',current_before,'current_after',finance.net_at_order(p_today,unit,max_order),
    'affects_current',affects,'rows',members);
  insert into finance.balance_groups(request_id,intent,receipt) values (p_request_id,p_group,receipt);
  insert into finance.balance_group_items(group_id,client_id,holding_id,entry_id,action)
    select p_request_id,r.client_id,r.holding_id,r.entry_id,r.action
    from jsonb_to_recordset(members) as r(client_id uuid,holding_id uuid,entry_id uuid,action text);
  return receipt;
end;
$$;

create function public.cancel_balance_group_save(p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
  if auth.uid() is null or p_request_id is null then raise exception 'Invalid group request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  select receipt into result from finance.balance_groups where owner_id=auth.uid() and request_id=p_request_id;
  if not found then insert into finance.balance_groups(request_id) values (p_request_id); end if;
  return result;
end;
$$;

create function public.get_balance_group(p_group_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select g.receipt || jsonb_build_object('rows', (
    select jsonb_agg(r.value || jsonb_build_object('name',h.name,'amount',e.amount,
      'effective_date',e.effective_date,'saved_at',e.saved_at,'closed',e.is_closure,
      'superseded',exists (select 1 from finance.balance_entries newer where newer.holding_id=e.holding_id
        and newer.effective_date=e.effective_date and newer.save_order>e.save_order)) order by r.ordinality)
    from jsonb_array_elements(g.receipt->'rows') with ordinality r
    join finance.balance_entries e on e.id=(r.value->>'entry_id')::uuid and e.owner_id=g.owner_id
    join finance.holdings h on h.id=e.holding_id
  )) from finance.balance_groups g where g.request_id=p_group_id and g.receipt is not null;
$$;

create function public.ledger_balance_history(p_holding_id uuid)
returns table (entry_id uuid, effective_date date, saved_at timestamptz, previous_amount bigint,
  amount bigint, is_closure boolean, weight_mg bigint, superseded boolean, group_ids uuid[])
language sql stable security invoker set search_path='' as $$
  select e.id,e.effective_date,e.saved_at,e.previous_amount,e.amount,e.is_closure,e.weight_mg,
    row_number() over (partition by e.effective_date order by e.save_order desc)>1,
    array(select g.group_id from finance.balance_group_items g
      where g.owner_id=e.owner_id and g.holding_id=e.holding_id and g.entry_id=e.id order by g.group_id)
  from finance.balance_entries e where e.holding_id=p_holding_id
  order by e.effective_date desc,e.save_order desc;
$$;

revoke execute on function public.save_balance_group(uuid,jsonb,date), public.cancel_balance_group_save(uuid),
  public.get_balance_group(uuid), public.ledger_balance_history(uuid), public.balance_group_context(date,text)
  from public, anon, service_role;
grant execute on function public.save_balance_group(uuid,jsonb,date), public.cancel_balance_group_save(uuid),
  public.get_balance_group(uuid), public.ledger_balance_history(uuid), public.balance_group_context(date,text)
  to authenticated;

create or replace function finance.was_carried(p_entry uuid, p_order bigint)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from finance.review_items i join finance.reviews r on r.id = i.review_id
    where i.entry_id = p_entry and r.save_order < p_order
  ) or exists (select 1 from finance.holding_saves s where s.entry_id=p_entry)
  or exists (select 1 from finance.balance_group_items g where g.entry_id=p_entry and g.action<>'reference')
$$;

-- Exclude superseded entries when picking the most recent current-position save.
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
-- Keep the existing daily RPC shape for clients on the previous build.
create function public.ledger_daily_net_worth(p_today date)
returns table (position_date date, saved_at timestamptz, holding_id uuid, name text,
  category text, currency text, valuation_date date, amount bigint, due bigint,
  is_closure boolean, previous_net bigint, resulting_net bigint, added_holding_id uuid,
  institution text, account_type text, bank_account_type text, investment_holding_type text,
  weight_mg bigint, added_holding_ids uuid[])
language sql stable security invoker set search_path='' as $$
  with daily as materialized (select * from public.daily_net_worth(p_today)),
  seeds as (select distinct added_holding_id from daily where added_holding_id is not null),
  added as (
    select s.added_holding_id,coalesce(
      array_agg(member.holding_id order by member.client_id) filter (where member.holding_id is not null),
      array[s.added_holding_id]) as ids
    from seeds s
    left join finance.balance_group_items origin on origin.holding_id=s.added_holding_id and origin.action='create'
    left join finance.balance_group_items member on member.owner_id=origin.owner_id
      and member.group_id=origin.group_id and member.action='create'
    group by s.added_holding_id
  )
  select daily.*,coalesce(added.ids,'{}'::uuid[]) from daily
    left join added using (added_holding_id)
  order by daily.position_date,daily.currency,daily.holding_id;
$$;
revoke execute on function public.ledger_daily_net_worth(date) from public, anon, service_role;
grant execute on function public.ledger_daily_net_worth(date) to authenticated;
