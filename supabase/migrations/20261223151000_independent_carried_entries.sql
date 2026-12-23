create or replace function finance.was_carried(p_entry uuid, p_order bigint)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from finance.review_items i join finance.reviews r on r.id = i.review_id
    where i.entry_id = p_entry and r.save_order < p_order
  ) or exists (select 1 from finance.holding_saves s where s.entry_id=p_entry)
$$;
