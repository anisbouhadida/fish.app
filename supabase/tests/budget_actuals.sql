begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id) values
 ('50000000-0000-4000-8000-000000000001'),
 ('50000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000002';
select public.save_budget('2025-12-01',0,gen_random_uuid(),'{"currency":"EUR"}',
 '[{"id":"50000000-0000-4000-8000-000000000099","category":"Other","kind":"essentials","planned":500}]');
set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000001';
select public.save_budget('2025-12-01',0,gen_random_uuid(),
 '{"currency":"EUR","expected_pay":220000,"received_pay":210000,"annual_tax":120000,"targets":[50,30,20]}',
 '[{"id":"50000000-0000-4000-8000-000000000003","category":"Groceries","kind":"essentials","planned":30000},
   {"id":"50000000-0000-4000-8000-000000000004","category":"Bus","kind":"essentials","planned":5000},
   {"id":"50000000-0000-4000-8000-000000000005","category":"Reserve","kind":"savings","planned":2000}]');
create temporary table original as select * from public.get_budget('2025-12-01');
create function pg_temp.report(changes jsonb, version int default 1, request uuid default gen_random_uuid())
returns int language sql as $$
 select public.save_budget_actuals('2025-12-01',version,request,changes)
$$;
select throws_ok($$select pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000003","actual":33000},
 {"id":"50000000-0000-4000-8000-000000000099","actual":0}]')$$,'P0001','Invalid actuals');
select throws_ok($$select pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000005","actual":0}]')$$,'P0001','Invalid actuals');
select throws_ok($$select pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000003"}]')$$,'P0001','Invalid actuals');
select throws_ok($$select pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000003","actual":4},
 {"id":"50000000-0000-4000-8000-000000000003","actual":0}]')$$,'P0001','Invalid actuals');
select throws_ok($$select pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000003","actual":-1}]')$$);
select throws_ok($$select pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000003","actual":9007199254740991},
 {"id":"50000000-0000-4000-8000-000000000004","actual":1}]')$$);
select results_eq($$select * from public.get_budget('2025-12-01')$$,'select * from original','invalid batches roll back');
select is(pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000003","actual":33000}]',1,
 '50000000-0000-4000-8000-000000000006'),2,'record partial month');
select is(pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000003","actual":33000}]',1,
 '50000000-0000-4000-8000-000000000006'),2,'idempotent retry');
select throws_ok($$select pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000003","actual":0}]')$$,
 'P0001','Budget changed. Reload the month.');
select is(pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000004","actual":0}]',2),3,'report zero');
select is((select lines->1->>'actual' from public.get_budget('2025-12-01')),'0','zero retained');
select is(pg_temp.report('[{"id":"50000000-0000-4000-8000-000000000004","actual":null}]',3),4,'clear actual');
select results_eq($$select month,currency,expected_pay,received_pay,annual_tax,targets,
 jsonb_set(lines,'{0,actual}','null') from public.get_budget('2025-12-01')$$,
 'select month,currency,expected_pay,received_pay,annual_tax,targets,lines from original','plan intact');
select is((select lines->0->>'actual' from public.get_budget('2025-12-01')),'33000','unrelated reports survive');
create temporary table copied as select jsonb_build_array(((lines->0) - 'actual') ||
 jsonb_build_object('id',gen_random_uuid(),'planned',31000)) as items from original;
select is(public.save_budget('2026-01-01',0,gen_random_uuid(),'{"currency":"EUR"}',
 (select items from copied)),1,'copy into January');
select is((select lines->0->>'category_id' from public.get_budget('2026-01-01')),
 (select lines->0->>'category_id' from original),'stable category identity');
select ok((select received_pay is null and lines->0->'actual'='null'::jsonb and lines->0->>'planned'='31000'
 from public.get_budget('2026-01-01')),'new plan has independent amount and blank reports');
select throws_ok($$select public.save_budget_actuals('2026-01-01',1,gen_random_uuid(),
 '[{"id":"50000000-0000-4000-8000-000000000003","actual":0}]')$$,'P0001','Invalid actuals');
select throws_ok($$select public.save_budget('2026-01-01',0,gen_random_uuid(),'{"currency":"EUR"}','[]')$$,
 'P0001','Budget changed. Reload the month.');
select throws_ok($$select public.save_budget('2026-02-01',0,gen_random_uuid(),'{"currency":"EUR"}',
 '[{"id":"50000000-0000-4000-8000-000000000007","category_id":"50000000-0000-4000-8000-000000000008","category":"Bad","kind":"taxes","planned":1}]')$$,
 'P0001','Invalid source category');
set local role anon;
select throws_ok($$select public.save_budget_actuals('2026-01-01',1,gen_random_uuid(),'[]')$$,'42501');
reset role;
select * from finish();
rollback;
