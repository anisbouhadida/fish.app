-- Keep both transfer accounts identifiable in previews, in source-to-destination order.
create or replace function finance.savings_impact(p_old finance.savings_entries,p_new finance.savings_entries,p_today date)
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
