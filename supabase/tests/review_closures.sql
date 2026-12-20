begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id) values
  ('30000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';

create temporary table original as select public.save_review('2026-01-01',gen_random_uuid(),
  '[{"name":"Loan","category":"long_term_debt","currency":"EUR","amount":500,"due":100}]') id;
create temporary table before_close as select * from public.review_balances(null,(select id from original));
select public.save_review('2026-01-01',gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('holding_id',holding_id,'entry_id',entry_id),
    '{"name":"Pocket","category":"cash","currency":"EUR","amount":200}'::jsonb))
from before_close;
select throws_ok($$select public.save_review('2026-01-01',gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('holding_id',holding_id,'entry_id',entry_id)),
  gen_random_uuid(),array[entry_id]) from before_close$$,
  'P0001','Checklist changed. Reload the review.','cannot omit a concurrently added account');
select throws_ok($$select public.save_review('2026-01-01',gen_random_uuid(),
  '[{"name":"Bill","category":"current_debt","currency":"EUR","amount":200,"due":10}]')$$,
  'P0001','Current debt is due in full','reject conflicting current debt inputs');
select results_eq($$select carried from public.review_history() where name='Loan'$$,
  array[false,true],'same-day carry has distinct provenance');

create function pg_temp.close_loan(day date, final bigint, key uuid default gen_random_uuid())
returns uuid language sql as $$
  select public.save_review('2026-03-01',key,jsonb_build_array(jsonb_build_object(
    'holding_id',holding_id,'amount',final,'valuation_date',day,'is_closure',true)))
  from before_close
$$;
select throws_ok($$select pg_temp.close_loan('2026-03-02',0)$$,'P0001','Invalid valuation date');
select throws_ok($$select pg_temp.close_loan('2025-12-01',0)$$,'P0001','Invalid closure');
select throws_ok($$select pg_temp.close_loan('2026-02-01',1)$$,'P0001','Invalid closure');
select throws_ok($$select public.save_review('2026-03-01',gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',0,'is_closure',true),
  jsonb_build_object('holding_id',holding_id,'entry_id',gen_random_uuid()))) from before_close$$);
select is((select count(*) from finance.reviews),2::bigint,'failed saves leave no headers');
select is((select count(*) from finance.balance_entries),2::bigint,'no partial audit writes');
select is((select count(*) from public.review_balances('2026-03-01')),2::bigint,'closure rolled back');
select throws_ok('update finance.holdings set name = ''tampered''','42501');
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000002';
select throws_ok($$select pg_temp.close_loan('2026-02-01',0)$$,'P0002');
select is((select count(*) from public.balance_history((select holding_id from before_close))),
  0::bigint,'history hidden from another owner');
set local request.jwt.claim.sub = '30000000-0000-4000-8000-000000000001';
create temporary table closed as select pg_temp.close_loan('2026-02-01',0,
  '30000000-0000-4000-8000-000000000003') id;
select is(pg_temp.close_loan('2026-02-01',0,'30000000-0000-4000-8000-000000000003'),
  (select id from closed),'retry returns the closure');
select results_eq('select * from public.review_balances(null,(select id from original))',
  'select * from before_close','every original snapshot field is unchanged');
select is((select amount from public.review_balances('2026-01-31') where name='Loan'),500::bigint,
  'loan still active before closure');
select is((select count(*) from public.review_balances('2026-02-01') where name='Loan'),0::bigint,
  'loan absent starting on closure date');
select ok((select is_closure and amount=0 and valuation_date='2026-02-01' and not carried
  from public.review_balances(null,(select id from closed))),'closure is a dated valuation');
select results_eq($$select previous_amount,amount,effective_date,is_closure,saved_at is not null
  from public.balance_history((select holding_id from before_close))$$,
  $$values (500::bigint,0::bigint,date '2026-02-01',true,true),
           (null::bigint,500::bigint,date '2026-01-01',false,true)$$,
  'audit includes final zero and previous amount, excludes carries');
select throws_ok($$select pg_temp.close_loan('2026-02-01',0)$$,'P0002');
select throws_ok($$select public.save_review('2026-01-02',gen_random_uuid(),
  jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',0,'is_closure',true)))
  from before_close$$,'P0001','Invalid closure');
select public.save_review('2026-04-01',gen_random_uuid(),jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'amount',125,'is_closure',true))) from public.review_balances('2026-04-01');
select ok((select is_closure and amount=125 from public.review_history() where review_date='2026-04-01'),
  'closed asset retains its final recorded value');
set local role anon;
select throws_ok('select * from public.balance_history(gen_random_uuid())','42501');
reset role;
select * from finish();
rollback;
