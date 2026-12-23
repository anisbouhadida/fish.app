-- Read the frozen inputs, including the identity needed to recognize new holdings.
create function public.review_history()
returns table (
  review_id uuid, review_date date, save_order bigint, saved_at timestamptz,
  holding_id uuid, name text, category text, currency text,
  valuation_date date, amount bigint, due bigint, is_closure boolean, carried boolean, institution text, account_type text,
  bank_account_type text, investment_holding_type text, weight_mg bigint
)
language sql stable
security invoker
set search_path = ''
as $$
  select r.id, r.review_date, r.save_order, r.saved_at,
         i.holding_id, i.name, i.category, i.currency,
         i.valuation_date, i.amount, i.due, e.is_closure, finance.was_carried(i.entry_id, r.save_order),
         i.institution,i.account_type,i.bank_account_type,i.investment_holding_type,i.weight_mg
  from finance.reviews r
  join finance.review_items i on (r.owner_id, r.id) = (i.owner_id, i.review_id)
  join finance.balance_entries e on e.id = i.entry_id
  order by r.review_date, r.save_order, i.holding_id
$$;

revoke execute on function public.review_history() from public, anon, service_role;
grant execute on function public.review_history() to authenticated;

create function public.balance_history(p_holding_id uuid)
returns table (
  effective_date date, saved_at timestamptz, previous_amount bigint, amount bigint, is_closure boolean, weight_mg bigint
)
language sql stable security invoker set search_path = ''
as $$
  select e.effective_date, e.saved_at, e.previous_amount, e.amount, e.is_closure, e.weight_mg
  from finance.balance_entries e
  where e.holding_id = p_holding_id
  order by e.effective_date desc, e.save_order desc
$$;

revoke execute on function public.balance_history(uuid) from public, anon, service_role;
grant execute on function public.balance_history(uuid) to authenticated;
