begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id) values
 ('70000000-0000-4000-8000-000000000001'),
 ('70000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000001';
select public.save_review('2025-12-01',gen_random_uuid(),
 '[{"name":"Shared","category":"bank","currency":"EUR","amount":400000,"institution":"Test","account_type":"Savings"},
   {"name":"Cash","category":"cash","currency":"EUR","amount":20000},
   {"name":"Gold","category":"gold","currency":"EUR","amount":50000},
   {"name":"Dinars","category":"cash","currency":"DZD","amount":1000}]');
create temporary table initial as select * from public.review_balances(current_date);
select public.save_budget('2026-01-01',0,gen_random_uuid(),'{"currency":"EUR"}',
 '[{"id":"70000000-0000-4000-8000-000000000003","category":"Rent","kind":"essentials","planned":100000},
   {"id":"70000000-0000-4000-8000-000000000004","category":"Reserve","kind":"savings","planned":10000}]');
create temporary table categories as select category,category_id from finance.budget_lines;
select is((select target_months from public.get_emergency_fund('EUR')),6,'six-month default');
select is((select jsonb_array_length(holdings) from public.get_emergency_fund('EUR')),2,'liquid balances only');
select is((select count(*) from public.expense_history('2026-01-01')),0::bigint,'no current month in history');
select is((select lines->0->>'category_id' from public.expense_history('2026-02-01')),
 (select category_id::text from categories where category='Rent'),'category identity in history');

create function pg_temp.portion(label text, amount bigint)
returns jsonb language sql as $$
 select jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',$2)) from initial where name=$1
$$;
create function pg_temp.save_fund(portions jsonb, ver int default 0, target int default 6, method text default 'plan',
  category text default 'Rent', request uuid default gen_random_uuid(), plan_version int default 1)
returns int language sql as $$
 select public.save_emergency_fund('2026-01-01','EUR',$7,$2,$6,$3,$4,
  array(select category_id from categories where category=$5),$1)
$$;
select throws_ok($$select pg_temp.save_fund(pg_temp.portion('Dinars',100))$$,'P0001','Invalid reserve portion');
select throws_ok($$select pg_temp.save_fund(pg_temp.portion('Gold',100))$$,'P0001','Invalid reserve portion');
select throws_ok($$select pg_temp.save_fund(pg_temp.portion('Shared',400001))$$,'P0001','Invalid reserve portion');
select throws_ok($$select pg_temp.save_fund(pg_temp.portion('Cash',0))$$,'P0001','Invalid reserve portion');
select throws_ok($$select pg_temp.save_fund(pg_temp.portion('Cash',10)||pg_temp.portion('Cash',5))$$,'P0001','Invalid reserve portion');
select throws_ok($$select pg_temp.save_fund('[]',target=>0)$$,'P0001','Invalid emergency settings');
select throws_ok($$select pg_temp.save_fund('[]',method=>'mean')$$,'P0001','Invalid emergency settings');
select throws_ok($$select pg_temp.save_fund('[]',category=>'Reserve')$$,'P0001','Invalid expense selection');
select throws_ok($$select pg_temp.save_fund('[]',category=>'Missing')$$,'P0001','Invalid expense selection');
select throws_ok($$select pg_temp.save_fund('[]',plan_version=>0)$$,'P0001','Budget changed. Reload the month.');
select is(pg_temp.save_fund(pg_temp.portion('Shared',250000),request=>'70000000-0000-4000-8000-000000000005'),1,'save shared portion');
select is(pg_temp.save_fund(pg_temp.portion('Shared',250000),request=>'70000000-0000-4000-8000-000000000005'),1,'retry is idempotent');
select throws_ok($$select pg_temp.save_fund('[]',request=>'70000000-0000-4000-8000-000000000005')$$,'P0001','Emergency request already used');
select throws_ok($$select pg_temp.save_fund('[]')$$,'P0001','Emergency settings changed. Reload.');
select is((select categories[1] from public.get_emergency_fund('EUR')),
 (select category_id from categories where category='Rent'),'selection persisted');
select is((select version from public.get_emergency_fund('DZD')),0,'independent currencies');
create function pg_temp.shared_balance() returns jsonb language sql as $$
 select h from public.get_emergency_fund('EUR') f,jsonb_array_elements(f.holdings) h where h->>'name'='Shared'
$$;
select is(pg_temp.shared_balance()->>'reserved','250000','designated part preserved');
select results_eq('select * from public.review_balances(current_date)','select * from initial','no balance change or new asset');
select is((select count(*) from finance.savings_entries),0::bigint,'no contribution');

set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000002';
select is((select version from public.get_emergency_fund('EUR')),0,'other settings hidden');
select is((select holdings from public.get_emergency_fund('EUR')),'[]'::jsonb,'other reserves hidden');
select is((select count(*) from public.expense_history('2026-02-01')),0::bigint,'other expenses hidden');
select public.save_budget('2026-01-01',0,gen_random_uuid(),'{"currency":"EUR"}',
 '[{"id":"70000000-0000-4000-8000-000000000006","category":"Other","kind":"essentials","planned":1000}]');
insert into categories select category,category_id from finance.budget_lines;
select throws_ok($$select pg_temp.save_fund('[]')$$,'P0001','Invalid expense selection');
select throws_ok($$select pg_temp.save_fund(pg_temp.portion('Shared',100),category=>'Other')$$,'P0001','Invalid reserve portion');

set local request.jwt.claim.sub = '70000000-0000-4000-8000-000000000001';
select public.save_review('2026-01-15',gen_random_uuid(),jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'amount',100000))) from initial where name='Shared';
select public.save_review('2026-01-05',gen_random_uuid(),jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'amount',500000))) from initial where name='Shared';
select is(pg_temp.shared_balance()->>'balance','100000','latest effective balance, ignoring backdating');
select is(pg_temp.shared_balance()->>'reserved','250000','preserves stale value for repair');
select throws_ok($$select pg_temp.save_fund(pg_temp.portion('Shared',250000),1)$$,'P0001','Invalid reserve portion');
select public.save_review('2026-01-20',gen_random_uuid(),jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'amount',0,'is_closure',true))) from initial where name='Shared';
select is(pg_temp.shared_balance()->>'closed_on','2026-01-20','closed designation remains visible');
select throws_ok($$select pg_temp.save_fund(pg_temp.portion('Shared',1),1)$$,'P0001','Invalid reserve portion');
select is(pg_temp.save_fund(pg_temp.portion('Cash',100),1,3,'median'),2,'replace a stale designation');
select is(pg_temp.shared_balance(),null::jsonb,'closed designation cleared');
select is((select method from public.get_emergency_fund('EUR')),'median','median saved');
select is((select target_months from public.get_emergency_fund('EUR')),3,'target saved');
select is(pg_temp.save_fund('[]',2),3,'can clear all portions');
-- The same instant falls on different calendar dates across the date line.
select public.save_review((now() at time zone 'Pacific/Kiritimati')::date,gen_random_uuid(),
 jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',10))) from initial where name='Cash';
select is((select plan_version from public.get_emergency_fund('EUR','Pacific/Kiritimati','2026-01-01')),1,'reads current plan version');
select is((select holdings->0->>'balance' from public.get_emergency_fund('EUR','Pacific/Kiritimati')),'10','new day includes reduction');
select is((select holdings->0->>'balance' from public.get_emergency_fund('EUR','Etc/GMT+12')),'20000','previous day excludes reduction');
select throws_ok($$select public.save_emergency_fund('2026-01-01','EUR',1,3,gen_random_uuid(),6,'plan',
 array(select category_id from categories where category='Rent'),pg_temp.portion('Cash',100),'Pacific/Kiritimati')$$,
 'P0001','Invalid reserve portion');
set local role anon;
select throws_ok($$select public.get_emergency_fund('EUR')$$,'42501');
select throws_ok($$select public.expense_history('2026-02-01')$$,'42501');
select throws_ok($$select public.save_emergency_fund('2026-01-01','EUR',1,0,gen_random_uuid(),6,'plan','{}','[]')$$,'42501');
reset role;
select * from finish();
rollback;
