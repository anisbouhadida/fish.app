-- Exclude superseded entries when picking the most recent current-position save.
create or replace function public.daily_net_worth(p_today date)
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
  ), current_entries as (
    select distinct on (e.holding_id) e.id,e.save_order
    from finance.balance_entries e where e.effective_date<=p_today
    order by e.holding_id,e.effective_date desc,e.save_order desc
  ), independent as (
    select distinct on (h.currency) h.currency,s.previous_net,s.resulting_net,e.save_order,
      case when not (s.item ? 'holding_id') then s.holding_id end as added_holding_id
    from finance.holding_saves s join finance.balance_entries e on e.id=s.entry_id
    join finance.holdings h on h.id=s.holding_id
    join current_entries c on c.id=e.id
    where e.effective_date<=p_today and s.affects_current
    order by h.currency,e.save_order desc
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
