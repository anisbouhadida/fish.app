begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users (id) values
 ('40000000-0000-4000-8000-000000000001'),
 ('40000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000001';
create function pg_temp.plan(month date default '2026-01-01', version int default 0,
  request uuid default '40000000-0000-4000-8000-000000000003',
  lines jsonb default '[{"id":"40000000-0000-4000-8000-000000000004","category":"Rent","kind":"essentials","planned":185000}]',
  received bigint default null)
returns int language sql as $$
  select public.save_budget(month, version, request,
    jsonb_build_object('currency','EUR','expected_pay',220000,'received_pay',received,
      'annual_tax',240000,'targets',array[50,30,20]), lines)
$$;
select is((select count(*) from public.get_budget('2026-01-01')),0::bigint,'empty month');
select is(pg_temp.plan(),1,'created once');
select is(pg_temp.plan(),1,'identical request retry');
select throws_ok($$select pg_temp.plan(received=>100)$$,'P0001','Request ID already used for a different plan');
select throws_ok($$select pg_temp.plan(request=>gen_random_uuid())$$,'P0001','Budget changed. Reload the month.');
select is((select expected_pay from public.get_budget('2026-01-01')),220000::bigint,'expected');
select is((select annual_tax from public.get_budget('2026-01-01')),240000::bigint,'annual reserve');
select is((select targets from public.get_budget('2026-01-01')),array[50,30,20],'targets');
select is((select lines->0->>'planned' from public.get_budget('2026-01-01')),'185000','planned');
select is((select lines->0->'actual' from public.get_budget('2026-01-01')),'null'::jsonb,'actual initially missing');
select throws_ok($$select pg_temp.plan(version=>1,request=>gen_random_uuid(),
  lines=>'[{"id":"40000000-0000-4000-8000-000000000004","category":"Rent","kind":"essentials","planned":1},
    {"id":"40000000-0000-4000-8000-000000000005","category":"Bad","kind":"wants","planned":-1}]')$$);
select is((select version from public.get_budget('2026-01-01')),1,'invalid line rolls back header');
select is((select lines->0->>'planned' from public.get_budget('2026-01-01')),'185000','invalid line rolls back edits');
select is(pg_temp.plan('2026-02-01',0,gen_random_uuid(),'[]'),1,'independent month');
select throws_ok($$select pg_temp.plan('2026-02-01',1,gen_random_uuid())$$);
select throws_ok($$select pg_temp.plan('2026-02-02',0,gen_random_uuid(),'[]')$$);
select is(pg_temp.plan(version=>1,request=>gen_random_uuid(),received=>0),2,'received zero is saved');
select is((select received_pay from public.get_budget('2026-01-01')),0::bigint,'received zero');
select throws_ok($$select public.save_budget('2026-03-01',0,gen_random_uuid(),
  '{"currency":"EUR","targets":[]}', '[]')$$,'23514');
select throws_ok($$select public.save_budget('2026-03-01',0,gen_random_uuid(),
  '{"currency":"EUR","targets":[50,30,19]}', '[]')$$,'23514');
select throws_ok($$select pg_temp.plan('2026-03-01',0,gen_random_uuid(),
  '[{"id":"40000000-0000-4000-8000-000000000006","category":"A","kind":"essentials","planned":9007199254740991},
    {"id":"40000000-0000-4000-8000-000000000007","category":"B","kind":"essentials","planned":1}]')$$,
  'P0001','Total exceeds the supported amount');
select is((select count(*) from public.get_budget('2026-03-01')),0::bigint,'rejected creates leave no plan');
reset role;
update finance.budget_lines set actual=0 where id='40000000-0000-4000-8000-000000000004';
set local role authenticated;
select is(pg_temp.plan(version=>2,request=>gen_random_uuid(),received=>0),3,'edit with actual');
select is((select lines->0->>'actual' from public.get_budget('2026-01-01')),'0','actual not overwritten');
select throws_ok($$select pg_temp.plan(version=>3,request=>gen_random_uuid(),
  lines=>'[{"id":"40000000-0000-4000-8000-000000000004","category":"Investments","kind":"savings","planned":185000}]')$$,
  'P0001','Clear the reported actual before changing its category');
select throws_ok($$select pg_temp.plan(version=>3,request=>gen_random_uuid(),lines=>'[]')$$,
  'P0001','A line with a reported actual cannot be removed');
select throws_ok($$select public.save_budget('2026-01-01',3,gen_random_uuid(),
 '{"currency":"DZD"}',
 '[{"id":"40000000-0000-4000-8000-000000000004","category":"Rent","kind":"essentials","planned":100}]')$$,
 'P0001','Currency cannot change after actuals are reported');
select is(pg_temp.plan(version=>3,request=>gen_random_uuid(),
  lines=>'[{"id":"40000000-0000-4000-8000-000000000004","category":"Rent","kind":"essentials","planned":0}]'),
  4,'edit planned amount after a reported zero');
select is((select lines->0->>'actual' from public.get_budget('2026-01-01')),'0','reported zero preserved');
reset role;
update finance.budget_lines set actual=50000 where id='40000000-0000-4000-8000-000000000004';
set local role authenticated;
select is(pg_temp.plan(version=>4,request=>gen_random_uuid()),5,'edit planned amount after spending');
select is((select lines->0->>'actual' from public.get_budget('2026-01-01')),'50000','spending preserved');
select is((select lines->0->>'planned' from public.get_budget('2026-01-01')),'185000','new amount persisted');
select throws_ok('update finance.budget_lines set category_id=gen_random_uuid()','42501');
set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000002';
select is((select count(*) from public.get_budget('2026-01-01')),0::bigint,'other owner hidden');
select throws_ok($$select pg_temp.plan(request=>gen_random_uuid())$$);
select is((select count(*) from public.get_budget('2026-01-01')),0::bigint,'foreign line rolls back create');
set local role anon;
select throws_ok($$select public.get_budget('2026-01-01')$$,'42501');
reset role;
select * from finish();
rollback;
