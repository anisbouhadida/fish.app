begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id) values
  ('20000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';

select is((select count(*) from public.review_history()), 0::bigint, 'empty timeline');
select public.save_review('2026-06-01',gen_random_uuid(),
  '[{"name":"Pocket","category":"cash","currency":"EUR","amount":200}]');
select public.save_review('2026-06-01',gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',300)))
from public.review_balances('2026-06-01');
select public.save_review('2026-01-01',gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',100,'valuation_date','2025-12-31')))
from public.review_balances('2026-01-01');
select results_eq('select amount from public.review_history()',array[100,200,300]::bigint[],
  'frozen amounts ordered by review date, then save sequence');
select is((select valuation_date from public.review_history() limit 1),date '2025-12-31',
  'original valuation date remains visible');
select is((select count(distinct holding_id) from public.review_history()),1::bigint,'one identity');
select results_eq($$select previous_amount,amount from public.balance_history(
  (select holding_id from public.review_history() limit 1))$$,
  $$values (200::bigint,300::bigint),(null::bigint,200::bigint),(null::bigint,100::bigint)$$,
  'same-day saves are newest first and backdating does not rewrite earlier audit records');
select throws_ok($$select public.save_review('2026-06-01',gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',400)),gen_random_uuid(),
  array[(select entry_id from public.review_balances('2026-01-01'))])
  from public.review_balances('2026-06-01')$$,
  'P0001','Checklist changed. Reload the review.','stale edits cannot overwrite concurrent changes');
select public.save_review('2026-06-01',gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',amount)),
  gen_random_uuid(),array[entry_id]) from public.review_balances('2026-06-01');
select results_eq($$select carried from public.review_history()$$,
  array[false,false,false,false],'explicit same-day confirmation creates a new valuation');
select is((select count(*) from public.balance_history(
  (select holding_id from public.review_history() limit 1))),4::bigint,'one additional audit entry');
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select is((select count(*) from public.review_history()),0::bigint,'second owner has no history');
set local role anon;
select throws_ok('select * from public.review_history()','42501');
reset role;
select * from finish();
rollback;
