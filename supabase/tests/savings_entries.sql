begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id) values
 ('60000000-0000-4000-8000-000000000001'),
 ('60000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000001';
select public.save_review('2025-12-01',gen_random_uuid(),
 '[{"name":"Main","category":"bank","currency":"EUR","amount":100000,"institution":"Test","account_type":"Checking"},
   {"name":"Reserve","category":"bank","currency":"EUR","amount":0,"institution":"Test","account_type":"Savings"},
   {"name":"Wallet","category":"cash","currency":"EUR","amount":500},
   {"name":"Fund","category":"investment","currency":"EUR","amount":1000},
   {"name":"Gold","category":"gold","currency":"DZD","amount":1000},
   {"name":"Loan","category":"long_term_debt","currency":"EUR","amount":500},
   {"name":"House","category":"property","currency":"EUR","amount":100000}]');
create temporary table initial as select * from public.review_balances('2026-01-01');
create temporary table snapshots as select * from public.review_history();
select is((select count(*) from public.savings_destinations('2026-01-01')),5::bigint,'only eligible asset classes');
create function pg_temp.record_saving(destination text default 'Reserve', amount bigint default 20000,
  kind text default 'contribution', currency text default 'EUR', month date default '2026-01-01',
  purpose text default ' Emergency ', entry uuid default gen_random_uuid())
returns uuid language sql as $$
  select public.save_savings_entry($7,$5,holding_id,$4,$3,$2,$6) from initial where name=$1
$$;
select is(pg_temp.record_saving(entry=>'60000000-0000-4000-8000-000000000003'),
 '60000000-0000-4000-8000-000000000003'::uuid,'stable id');
select is(pg_temp.record_saving(entry=>'60000000-0000-4000-8000-000000000003'),
 '60000000-0000-4000-8000-000000000003'::uuid,'identical retry');
select throws_ok($$select pg_temp.record_saving(amount=>30000,entry=>'60000000-0000-4000-8000-000000000003')$$,
 'P0001','Savings entry already used');
select throws_ok($$select pg_temp.record_saving('Loan')$$,'P0001','Invalid savings destination');
select throws_ok($$select pg_temp.record_saving('House')$$,'P0001','Invalid savings destination');
select throws_ok($$select pg_temp.record_saving('Gold')$$,'P0001','Invalid savings destination');
select throws_ok($$select pg_temp.record_saving(kind=>'transfer')$$);
select throws_ok($$select pg_temp.record_saving(amount=>-1)$$);
select throws_ok($$select pg_temp.record_saving(month=>'2026-02-02')$$);
select throws_ok($$select pg_temp.record_saving(amount=>9007199254740991)$$);
select is((select count(*) from public.savings_activity('2026-01-01')),1::bigint,'one contribution');
select is((select purpose from public.savings_activity('2026-01-01')),'Emergency','trim purpose');
select pg_temp.record_saving('Gold',5000,'contribution','DZD','2026-01-01','  ');
select pg_temp.record_saving('Wallet',3000,'withdrawal');
select pg_temp.record_saving('Fund',100,'interest');
select pg_temp.record_saving('Reserve',200,'contribution','EUR','2025-12-01');
select is((select count(*) from public.savings_activity('2026-07-01')),4::bigint,'year scoped');
select is((select purpose from public.savings_activity('2026-01-01') where currency='DZD'),null::text,'optional purpose');
select results_eq($$select * from public.review_balances('2026-01-01')$$,'select * from initial','manual balances untouched');
select results_eq('select * from public.review_history()','select * from snapshots','history untouched');
select throws_ok('update finance.savings_entries set amount=5','42501');
select throws_ok('delete from finance.savings_entries','42501');
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000002';
select throws_ok($$select pg_temp.record_saving()$$,'P0001','Invalid savings destination');
select is((select count(*) from public.savings_activity('2026-01-01')),0::bigint,'other owner sees nothing');
select is((select count(*) from public.savings_destinations('2026-01-01')),0::bigint,'other destinations hidden');
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000001';
select throws_ok($$select public.save_review('2025-12-20',gen_random_uuid(),jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'amount',0,'is_closure',true))) from initial where name='Wallet'$$,
  'P0001','Closure conflicts with savings activity');
select throws_ok($$select public.save_review('2026-01-31',gen_random_uuid(),jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'amount',0,'is_closure',true))) from initial where name='Reserve'$$,
  'P0001','Closure conflicts with savings activity');
select public.save_review('2026-02-15',gen_random_uuid(),jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'amount',0,'is_closure',true))) from initial where name='Reserve';
select throws_ok($$select pg_temp.record_saving(month=>'2026-03-01')$$,'P0001','Invalid savings destination');
select is((select count(*) from public.savings_destinations('2026-02-01')),4::bigint,'closed by month end');
select is((select count(*) from public.savings_destinations('2026-01-01')),5::bigint,'historical destination');
select is((select amount from public.savings_activity('2026-01-01') where name='Reserve'),20000::bigint,'history retained after closure');
set local role anon;
select throws_ok($$select public.savings_activity('2026-01-01')$$,'42501');
select throws_ok($$select public.savings_destinations('2026-01-01')$$,'42501');
select throws_ok($$select public.save_savings_entry(gen_random_uuid(),'2026-01-01',gen_random_uuid(),'EUR','interest',1,null)$$,'42501');
reset role;
select * from finish();
rollback;
