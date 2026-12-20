begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';

create function pg_temp.save(items jsonb, day date default '2026-03-01', key uuid default gen_random_uuid())
returns uuid language sql as $$
  select public.save_review(day, key, items)
$$;

create temporary table first_save as
select pg_temp.save(
  '[{"name":"Cash","category":"cash","currency":"EUR","amount":100},
    {"name":"Loan","category":"long_term_debt","currency":"DZD","amount":500,"due":100}]',
  '2026-03-01', 'aaaaaaaa-aaaa-4000-8000-000000000001') as id;
select is((select count(*) from finance.balance_entries), 2::bigint, 'one entry per holding');
select is(pg_temp.save(
  '[{"name":"Cash","category":"cash","currency":"EUR","amount":100},
    {"name":"Loan","category":"long_term_debt","currency":"DZD","amount":500,"due":100}]',
  '2026-03-01', 'aaaaaaaa-aaaa-4000-8000-000000000001'),
  (select id from first_save), 'identical retry returns original review');
select throws_ok($$select pg_temp.save(
  '[{"name":"Changed","category":"cash","currency":"EUR","amount":0}]',
  '2026-03-01', 'aaaaaaaa-aaaa-4000-8000-000000000001')$$,
  'P0001', 'Request ID already used for a different review', 'conflicting retry is rejected');
select throws_ok($$select pg_temp.save(
  '[{"name":"Max","category":"cash","currency":"EUR","amount":9007199254740991},
    {"name":"Extra","category":"cash","currency":"EUR","amount":1}]')$$,
  'P0001', 'Total exceeds the supported amount', 'unsafe total rolls back');
select throws_ok($$select pg_temp.save(
  '[{"name":"Bank","category":"bank","currency":"EUR","amount":0}]')$$, '23514');
select throws_ok($$select pg_temp.save('[{"name":"Valid","category":"cash","currency":"EUR","amount":1},
  {"name":"Invalid","category":"long_term_debt","currency":"EUR","amount":1,"due":2}]')$$);
select throws_ok($$select pg_temp.save('[{"name":"Bad","category":"cash","currency":"USD","amount":0}]')$$);
select throws_ok($$select pg_temp.save('[{"name":"Bad","category":"credit","currency":"EUR","amount":-1}]')$$);
select throws_ok($$select pg_temp.save('[{"name":"Bad","category":"cash","currency":"EUR","amount":9007199254740992}]')$$);
select throws_ok($$select pg_temp.save('[{"name":"Bad","category":"cash","currency":"EUR","amount":1.5}]')$$);
select is((select count(*) from finance.holdings), 2::bigint, 'invalid batch rolled back');
select is((select count(*) from finance.reviews), 1::bigint, 'one review');
select throws_ok('update finance.balance_entries set amount = 0','42501');
select throws_ok('delete from finance.review_items','42501');

create temporary table original as select * from public.review_balances('2026-03-01') where category='cash';
select pg_temp.save(jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',200))) from original;
select is((select previous_amount from finance.balance_entries where amount = 200), 100::bigint,
  'same-day update retains the previous amount');
select throws_ok($$select pg_temp.save(jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'entry_id',entry_id))) from original$$,
  'P0001', 'Carried balance has changed. Reload the review.', 'obsolete carry is rejected');
select pg_temp.save(jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',0)), '2025-01-01') from original;
select is((select amount from public.review_balances('2026-03-01') where category='cash'),200::bigint,'same day order survives backdating');
select is((select amount from public.review_balances('2025-01-01') where category='cash'),0::bigint,'backdated zero');
select is((select count(*) from public.review_balances('2024-01-01')
  where amount is null and entry_id is null and valuation_date is null),2::bigint,
  'earlier checklist retains both identities without exposing future balances');
select is((select holding_id from public.review_balances('2024-01-01') where category='cash'),
  (select holding_id from original),'historical input uses the same holding');
select is((select amount from public.review_balances(null,(select id from first_save)) where category='cash'),100::bigint,'snapshot unchanged');
select pg_temp.save(jsonb_build_array(jsonb_build_object('holding_id',holding_id,'entry_id',entry_id)), '2026-04-01')
from public.review_balances('2026-03-01') where category='cash';
select is((select count(*) from finance.balance_entries),4::bigint,'carry preserves entry');
select is((select valuation_date from finance.review_items where review_id=(select id from finance.reviews where review_date='2026-04-01')),date '2026-03-01','carry preserves date');
select public.save_review('2026-05-01', gen_random_uuid(),
  '[{"name":"Wallet","category":"cash","currency":"EUR","amount":100}]',
  'aaaaaaaa-aaaa-4000-8000-000000000002');
select throws_ok($$select public.save_review('2026-05-01', gen_random_uuid(),
  '[{"name":"Wallet","category":"cash","currency":"EUR","amount":110}]',
  'aaaaaaaa-aaaa-4000-8000-000000000002')$$,
  'P0001', 'Draft already saved', 'editing a committed draft after a lost response cannot duplicate a holding');
select is((select count(*) from finance.holdings where name='Wallet'),1::bigint,'one wallet');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is((select count(*) from public.review_balances('2026-03-01')),0::bigint,'other owner sees nothing');
select is((select count(*) from public.review_balances(null,(select id from first_save))),0::bigint,'guessed review hidden');
select throws_ok($$select pg_temp.save(jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',1))) from original$$);
set local role anon;
select throws_ok($$select * from public.review_balances('2026-03-01')$$,'42501');
select throws_ok($$select public.save_review(current_date,gen_random_uuid(),'[]')$$,'42501');
reset role;
select * from finish();
rollback;
