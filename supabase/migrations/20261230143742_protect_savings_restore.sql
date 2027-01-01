create or replace function finance.replay_after_valuation()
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
  -- Older clients reject unknown activity kinds. They only report the
  -- three original kinds and never need transfers for income totals.
  where e.kind<>'transfer' and e.month >= date_trunc('year',p_month::timestamp)
    and e.month < date_trunc('year',p_month::timestamp) + interval '1 year'
  order by e.month desc,e.saved_at desc,e.id desc
$$;
