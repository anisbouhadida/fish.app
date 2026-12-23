create table finance.savings_entries (
  owner_id uuid not null default auth.uid(),
  id uuid not null,
  month date not null check (isfinite(month) and extract(day from month) = 1),
  holding_id uuid not null,
  currency text not null check (currency in ('EUR','DZD')),
  kind text not null check (kind in ('contribution','withdrawal','interest')),
  amount bigint not null check (amount between 1 and 9007199254740991),
  purpose text,
  saved_at timestamptz not null default clock_timestamp(),
  primary key (owner_id,id),
  foreign key (owner_id,holding_id) references finance.holdings(owner_id,id)
);
create index savings_by_month on finance.savings_entries(owner_id,month,saved_at,id);
alter table finance.savings_entries enable row level security;
create policy own_savings on finance.savings_entries to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
grant select, insert on finance.savings_entries to authenticated;

-- The same month-end eligibility rule applies to both selection and submission.
create function public.savings_destinations(p_month date)
returns table (holding_id uuid, name text, category text, currency text, institution text, account_type text, bank_account_type text, investment_holding_type text)
language sql stable security invoker set search_path = ''
as $$
  select h.id,h.name,h.category,h.currency,h.institution,h.account_type,h.bank_account_type,h.investment_holding_type
  from finance.holdings h
  where h.category in ('bank','investment','cash','gold')
    and (h.closed_on is null or h.closed_on >= p_month + interval '1 month')
  order by h.currency,h.name,h.id
$$;

create function public.savings_activity(p_month date)
returns table (id uuid, month date, holding_id uuid, name text, category text,
  currency text, kind text, amount bigint, purpose text, saved_at timestamptz, institution text, account_type text,
  bank_account_type text, investment_holding_type text)
language sql stable security invoker set search_path = ''
as $$
  select e.id,e.month,e.holding_id,h.name,h.category,e.currency,e.kind,e.amount,e.purpose,e.saved_at,
    h.institution,h.account_type,h.bank_account_type,h.investment_holding_type
  from finance.savings_entries e
  join finance.holdings h on (h.owner_id,h.id)=(e.owner_id,e.holding_id)
  where e.month >= date_trunc('year',p_month::timestamp)
    and e.month < date_trunc('year',p_month::timestamp) + interval '1 year'
  order by e.month desc,e.saved_at desc,e.id desc
$$;

create function public.save_savings_entry(p_id uuid, p_month date, p_holding_id uuid,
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
  select * into prior from finance.savings_entries where owner_id=auth.uid() and id=p_id;
  if found then
    if (prior.month,prior.holding_id,prior.currency,prior.kind,prior.amount,prior.purpose)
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

  if (select sum(amount) from finance.savings_entries
      where owner_id=auth.uid() and currency=p_currency and kind=p_kind
        and month >= date_trunc('year',p_month::timestamp)
        and month < date_trunc('year',p_month::timestamp) + interval '1 year') > 9007199254740991 then
    raise exception 'Total exceeds the supported amount';
  end if;
  return p_id;
end
$$;

revoke execute on function public.savings_destinations(date),public.savings_activity(date),
  public.save_savings_entry(uuid,date,uuid,text,text,bigint,text) from public,anon,service_role;
grant execute on function public.savings_destinations(date),public.savings_activity(date),
  public.save_savings_entry(uuid,date,uuid,text,text,bigint,text) to authenticated;
