create table finance.monthly_budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users,
  month date not null check (isfinite(month) and extract(day from month) = 1),
  currency text not null check (currency in ('EUR','DZD')),
  expected_pay bigint check (expected_pay between 0 and 9007199254740991),
  received_pay bigint check (received_pay between 0 and 9007199254740991),
  annual_tax bigint check (annual_tax between 0 and 9007199254740991),
  targets integer[] check (targets is null or (
    cardinality(targets) = 3 and array_dims(targets) = '[1:3]' and array_position(targets,null) is null and
    0 <= all(targets) and 100 >= all(targets) and targets[1] + targets[2] + targets[3] = 100
  )),
  version integer not null default 1 check (version > 0),
  last_request uuid not null,
  last_payload jsonb not null,
  unique (owner_id, month),
  unique (owner_id, id)
);

create table finance.budget_lines (
  id uuid primary key,
  owner_id uuid not null default auth.uid(),
  budget_id uuid not null,
  category_id uuid not null default gen_random_uuid(),
  category text not null check (btrim(category) <> ''),
  kind text not null check (kind in (
    'essentials','required_debt','taxes','discretionary','occasional','asset_purchase','savings','extra_debt'
  )),
  planned bigint not null check (planned between 0 and 9007199254740991),
  actual bigint check (actual between 0 and 9007199254740991),
  position int not null check (position > 0),
  unique (budget_id,category_id),
  foreign key (owner_id, budget_id) references finance.monthly_budgets (owner_id,id)
);
create index budget_lines_by_budget on finance.budget_lines (owner_id,budget_id,position,id);

alter table finance.monthly_budgets enable row level security;
alter table finance.budget_lines enable row level security;
create policy own_budgets on finance.monthly_budgets to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy own_budget_lines on finance.budget_lines to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
grant select, insert on finance.monthly_budgets to authenticated;
grant update (currency,expected_pay,received_pay,annual_tax,targets,version,last_request,last_payload)
  on finance.monthly_budgets to authenticated;
grant select, insert, delete on finance.budget_lines to authenticated;
grant update (category,kind,planned,position) on finance.budget_lines to authenticated;

create function public.get_budget(p_month date)
returns table (
  month date, currency text, expected_pay bigint, received_pay bigint, annual_tax bigint,
  targets integer[], version integer, lines jsonb
)
language sql stable security invoker set search_path = ''
as $$
  select b.month,b.currency,b.expected_pay,b.received_pay,b.annual_tax,b.targets,b.version,
    coalesce((select jsonb_agg(jsonb_build_object(
      'id',l.id,'category_id',l.category_id,'category',l.category,'kind',l.kind,
      'planned',l.planned,'actual',l.actual
    ) order by l.position,l.id) from finance.budget_lines l where l.budget_id = b.id),'[]'::jsonb)
  from finance.monthly_budgets b where b.month = p_month
$$;

create function public.save_budget(p_month date, p_version int, p_request uuid, p_plan jsonb, p_lines jsonb)
returns int language plpgsql security invoker set search_path = ''
as $$
declare
  budget finance.monthly_budgets;
  plan record;
  line record;
  payload jsonb := jsonb_build_object('plan',p_plan,'lines',p_lines,'version',p_version);
  line_ids uuid[];
begin
  if auth.uid() is null or p_month is null or not isfinite(p_month) or extract(day from p_month) <> 1
    or p_version is null or p_request is null or jsonb_typeof(p_plan) is distinct from 'object'
    or jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'Invalid monthly plan';
  end if;
  -- Serialize both first saves and edits for the same owner/month.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_month::text, 0));
  select * into budget from finance.monthly_budgets where month = p_month;
  if found and budget.last_request = p_request then
    if budget.last_payload <> payload then
      raise exception 'Request ID already used for a different plan';
    end if;
    return budget.version;
  end if;
  if coalesce(budget.version,0) <> p_version then
    raise exception 'Budget changed. Reload the month.';
  end if;

  select * into plan from jsonb_to_record(p_plan) as r(
    currency text, expected_pay bigint, received_pay bigint, annual_tax bigint, targets int[]
  );
  select coalesce(array_agg(id),'{}'::uuid[]) into line_ids
    from jsonb_to_recordset(p_lines) as r(id uuid);
  if array_position(line_ids,null) is not null or cardinality(line_ids) <>
    (select count(distinct id) from unnest(line_ids) as id) then
    raise exception 'Invalid line identity';
  end if;
  if (select sum(planned) from jsonb_to_recordset(p_lines) as r(planned bigint)) > 9007199254740991 then
    raise exception 'Total exceeds the supported amount';
  end if;

  if budget.id is null then
    insert into finance.monthly_budgets (month,currency,expected_pay,received_pay,annual_tax,targets,last_request,last_payload)
      values (p_month,plan.currency,plan.expected_pay,plan.received_pay,plan.annual_tax,plan.targets,p_request,payload)
      returning * into budget;
  else
    if exists (select 1 from finance.budget_lines where budget_id=budget.id and actual is not null
        and not (id = any(line_ids))) then
      raise exception 'A line with a reported actual cannot be removed';
    end if;
    if plan.currency <> budget.currency and exists (
      select 1 from finance.budget_lines where budget_id=budget.id and actual is not null
    ) then
      raise exception 'Currency cannot change after actuals are reported';
    end if;
    update finance.monthly_budgets set currency=plan.currency,expected_pay=plan.expected_pay,
      received_pay=plan.received_pay,annual_tax=plan.annual_tax,targets=plan.targets,
      version=budget.version+1,last_request=p_request,last_payload=payload where id=budget.id
      returning * into budget;
  end if;

  for line in select r.*, ordinality::int as position
    from rows from (jsonb_to_recordset(p_lines) as (id uuid,category_id uuid,category text,kind text,planned bigint))
      with ordinality as r
  loop
    if exists (select 1 from finance.budget_lines l where l.budget_id=budget.id and l.id=line.id
        and l.actual is not null and (l.category,l.kind) is distinct from (btrim(line.category),line.kind)) then
      raise exception 'Clear the reported actual before changing its category';
    end if;
    if exists (select 1 from finance.budget_lines l where l.budget_id=budget.id and l.id=line.id
        and l.actual is not null and l.planned is distinct from line.planned) then
      raise exception 'Clear the reported actual before changing its planned amount';
    end if;
    update finance.budget_lines set category=btrim(line.category),kind=line.kind,
      planned=line.planned,position=line.position where id=line.id and budget_id=budget.id;
    if not found then
      -- A copied category must come from this owner's immediately preceding month.
      if line.category_id is not null and (p_version <> 0 or not exists (
        select 1 from finance.budget_lines prior
        join finance.monthly_budgets source on source.id=prior.budget_id
        where prior.category_id=line.category_id and source.month=(p_month - interval '1 month')::date
          and source.currency=plan.currency
      )) then
        raise exception 'Invalid source category';
      end if;
      insert into finance.budget_lines (id,budget_id,category_id,category,kind,planned,position)
        values (line.id,budget.id,coalesce(line.category_id,gen_random_uuid()),
          btrim(line.category),line.kind,line.planned,line.position);
    end if;
  end loop;
  delete from finance.budget_lines where budget_id=budget.id and not (id = any(line_ids));
  return budget.version;
end
$$;

revoke execute on function public.get_budget(date),public.save_budget(date,int,uuid,jsonb,jsonb)
  from public,anon,service_role;
grant execute on function public.get_budget(date),public.save_budget(date,int,uuid,jsonb,jsonb)
  to authenticated;
