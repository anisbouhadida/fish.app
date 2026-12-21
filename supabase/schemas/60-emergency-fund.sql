-- Settings follow the owner and currency across copied budgets. The selected
-- month supplies the expenses, while available reserves use today's balances.
create table finance.emergency_funds (
  owner_id uuid not null default auth.uid() references auth.users,
  currency text not null check (currency in ('EUR','DZD')),
  target_months integer not null default 6 check (target_months > 0),
  method text not null check (method in ('plan','median')),
  categories uuid[] not null check (cardinality(categories)>0),
  version integer not null check (version>0),
  last_request uuid not null,
  last_payload jsonb not null,
  primary key(owner_id,currency)
);

create table finance.emergency_portions (
  owner_id uuid not null default auth.uid(),
  currency text not null,
  holding_id uuid not null,
  amount bigint not null check (amount between 1 and 9007199254740991),
  primary key(owner_id,holding_id),
  foreign key(owner_id,currency) references finance.emergency_funds(owner_id,currency),
  foreign key(owner_id,holding_id) references finance.holdings(owner_id,id)
);

alter table finance.emergency_funds enable row level security;
alter table finance.emergency_portions enable row level security;
create policy own_emergency_funds on finance.emergency_funds to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_emergency_portions on finance.emergency_portions to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
grant select,insert on finance.emergency_funds to authenticated;
grant update (target_months,method,categories,version,last_request,last_payload)
  on finance.emergency_funds to authenticated;
grant select,insert,delete on finance.emergency_portions to authenticated;

-- The client needs incomplete months too, to explain their exclusion.
create function public.expense_history(p_month date)
returns table(month date,currency text,lines jsonb)
language sql stable security invoker set search_path = '' as $$
  select b.month,b.currency,details.lines from finance.monthly_budgets b
  cross join lateral public.get_budget(b.month) details
  where b.month<p_month order by b.month desc
$$;

create function finance.reserve_balances(p_currency text,p_date date)
returns table(holding_id uuid,name text,category text,institution text,account_type text,
  valuation_date date,balance bigint,closed_on date,reserved bigint)
language sql stable security invoker set search_path = '' as $$
  select h.id,h.name,h.category,h.institution,h.account_type,b.effective_date,b.amount,
    case when h.closed_on<=p_date then h.closed_on end,coalesce(p.amount,0)
  from finance.holdings h
  left join lateral (
    select e.amount,e.effective_date from finance.balance_entries e
    where e.owner_id=h.owner_id and e.holding_id=h.id and e.effective_date<=p_date
    order by e.effective_date desc,e.save_order desc limit 1
  ) b on true
  left join finance.emergency_portions p on p.owner_id=h.owner_id and p.holding_id=h.id
  where h.category in ('bank','cash') and h.currency=p_currency and
    (p.amount is not null or (b.amount is not null and (h.closed_on is null or h.closed_on>p_date)))
$$;

create function public.get_emergency_fund(p_currency text,p_time_zone text default 'UTC',p_month date default null)
returns table(version integer,target_months integer,method text,categories uuid[],holdings jsonb,as_of date,plan_version integer)
language sql stable security invoker set search_path = '' as $$
  select coalesce(f.version,0),coalesce(f.target_months,6),coalesce(f.method,'plan'),
    coalesce(f.categories,'{}'::uuid[]),
    coalesce((select jsonb_agg(to_jsonb(b) order by b.name,b.holding_id)
      from finance.reserve_balances(p_currency,u.as_of) b),'[]'::jsonb),u.as_of,
    coalesce((select version from finance.monthly_budgets where month=p_month and currency=p_currency),0)
  from (select auth.uid() owner_id,(statement_timestamp() at time zone p_time_zone)::date as_of) u
  left join finance.emergency_funds f on f.owner_id=u.owner_id and f.currency=p_currency
  where u.owner_id is not null and p_currency in ('EUR','DZD')
$$;

create function public.save_emergency_fund(p_month date,p_currency text,p_plan_version integer,
  p_version integer,p_request uuid,p_target_months integer,p_method text,p_categories uuid[],p_portions jsonb,p_time_zone text default 'UTC')
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  prior finance.emergency_funds;
  selected_budget uuid;
  payload jsonb := jsonb_build_array(p_month,p_currency,p_plan_version,p_version,
    p_target_months,p_method,p_categories,p_portions);
begin
  if p_time_zone is null or auth.uid() is null or p_request is null or p_version is null or p_month is null
    or p_currency is null or p_currency not in ('EUR','DZD')
    or p_target_months is null or p_target_months<=0 or p_method is null or p_method not in ('plan','median')
    or jsonb_typeof(p_portions) is distinct from 'array' then
    raise exception 'Invalid emergency settings';
  end if;
  -- Serialize with reviews and the selected plan before checking either.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_month::text,0));
  select * into prior from finance.emergency_funds where currency=p_currency;
  if prior.last_request=p_request then
    if prior.last_payload<>payload then
      raise exception 'Emergency request already used';
    end if;
    return prior.version;
  end if;
  if coalesce(prior.version,0)<>p_version then
    raise exception 'Emergency settings changed. Reload.';
  end if;
  select id into selected_budget from finance.monthly_budgets
    where month=p_month and currency=p_currency and version=p_plan_version;
  if not found then
    raise exception 'Budget changed. Reload the month.';
  end if;
  if coalesce(cardinality(p_categories),0)=0 or array_ndims(p_categories)<>1 or
    cardinality(p_categories)<>(select count(*) from finance.budget_lines l
      where l.budget_id=selected_budget and l.category_id=any(p_categories) and l.kind<>'savings') then
    raise exception 'Invalid expense selection';
  end if;

  if exists (select 1 from jsonb_array_elements(p_portions) item
    where jsonb_typeof(item->'amount') is distinct from 'number'
      or jsonb_typeof(item->'holding_id') is distinct from 'string') then
    raise exception 'Invalid reserve portion';
  end if;
  if (select count(distinct b.holding_id) from jsonb_to_recordset(p_portions) as r(holding_id uuid,amount bigint)
      join finance.reserve_balances(p_currency,(statement_timestamp() at time zone p_time_zone)::date) b using(holding_id)
      where b.closed_on is null and r.amount between 1 and b.balance)<>jsonb_array_length(p_portions) then
    raise exception 'Invalid reserve portion';
  end if;
  if (select sum(amount) from jsonb_to_recordset(p_portions) as r(amount bigint))>9007199254740991 then
    raise exception 'Total exceeds the supported amount';
  end if;

  insert into finance.emergency_funds(currency,target_months,method,categories,version,last_request,last_payload)
    values(p_currency,p_target_months,p_method,p_categories,p_version+1,p_request,payload)
    on conflict(owner_id,currency) do update set target_months=excluded.target_months,
      method=excluded.method,categories=excluded.categories,version=excluded.version,
      last_request=excluded.last_request,last_payload=excluded.last_payload;
  delete from finance.emergency_portions where currency=p_currency;
  insert into finance.emergency_portions(currency,holding_id,amount)
    select p_currency,r.holding_id,r.amount from jsonb_to_recordset(p_portions) as r(holding_id uuid,amount bigint);
  return p_version+1;
end
$$;

revoke execute on function finance.reserve_balances(text,date),public.expense_history(date),
  public.get_emergency_fund(text,text,date),public.save_emergency_fund(date,text,integer,integer,uuid,integer,text,uuid[],jsonb,text)
  from public,anon,service_role;
grant execute on function finance.reserve_balances(text,date),public.expense_history(date),
  public.get_emergency_fund(text,text,date),public.save_emergency_fund(date,text,integer,integer,uuid,integer,text,uuid[],jsonb,text)
  to authenticated;
