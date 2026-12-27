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
