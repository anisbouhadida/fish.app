begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000021'), ('10000000-0000-4000-8000-000000000022');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000021';

select public.save_review('2026-07-01',gen_random_uuid(),'[{"name":"A","category":"cash","currency":"EUR","amount":10000}]');
create temporary table a as select holding_id from public.review_balances('2026-07-01');
create temporary table first_request as select gen_random_uuid() as id;
create temporary table first_result as select public.save_holding((select id from first_request),
  '{"name":"B","category":"cash","currency":"EUR","amount":5000,"valuation_date":"2026-07-01"}','2026-07-01') as result;
select public.save_review('2026-06-01',gen_random_uuid(),jsonb_build_array(jsonb_build_object('holding_id',(select holding_id from a),'amount',8000)));
select is((select distinct previous_net from public.daily_net_worth('2026-07-01')),10000::bigint,'history-only correction preserves prior comparison');
select is((select distinct resulting_net from public.daily_net_worth('2026-07-01')),15000::bigint,'history-only correction preserves result');
select public.save_review('2026-07-01',gen_random_uuid(),jsonb_build_array(jsonb_build_object('holding_id',(select holding_id from a),'amount',13000)));
select is((select distinct previous_net from public.daily_net_worth('2026-07-01')),15000::bigint,'legacy current update uses previous whole total');
select is((select distinct resulting_net from public.daily_net_worth('2026-07-01')),18000::bigint,'legacy current update uses resulting whole total');
select is(public.save_holding((select id from first_request),
  '{"name":"B","category":"cash","currency":"EUR","amount":5000,"valuation_date":"2026-07-01"}','2026-07-01'),(select result from first_result),'old retry returns identical full result');

select public.save_holding(gen_random_uuid(),'{"name":"C","category":"cash","currency":"DZD","amount":100,"valuation_date":"2026-01-01"}','2026-01-02');
select public.save_holding(gen_random_uuid(),'{"name":"D","category":"cash","currency":"DZD","amount":9007199254740891,"valuation_date":"2026-01-02"}','2026-01-02');
select throws_ok(format('select public.save_review(%L,gen_random_uuid(),%L::jsonb)', '2026-01-01',
  jsonb_build_array(jsonb_build_object('holding_id',(select id from finance.holdings where name='C'),'amount',101))),
  'P0001','Total exceeds the supported amount','legacy historical write cannot overflow later assets');
select is((select sum(amount)::bigint from public.daily_net_worth('2026-01-02') where currency='DZD' and position_date='2026-01-02'),9007199254740991::bigint,'overflow transaction rolls back');

select is((select (result->>'previous_net')::bigint from first_result),10000::bigint,'original response contains prior total');
select is((select (result->>'resulting_net')::bigint from first_result),15000::bigint,'original response contains resulting total');
select is(public.cancel_holding_save((select id from first_request)),(select result from first_result),'save winning cancellation returns committed outcome');
create temporary table cancelled_request as select gen_random_uuid() as id;
select is(public.cancel_holding_save((select id from cancelled_request)),null::jsonb,'cancel wins before save');
select is(public.cancel_holding_save((select id from cancelled_request)),null::jsonb,'cancel retry is stable');
select throws_ok(format('select public.save_holding(%L,%L,%L)', (select id from cancelled_request),
  '{"name":"Late","category":"cash","currency":"EUR","amount":5000,"valuation_date":"2026-07-01"}','2026-07-01'),
  'P0001','Holding save cancelled','delayed save cannot commit after cancellation');
select is((select count(*) from finance.holdings where name='Late'),0::bigint,'cancelled save created no holding');
select public.save_holding(gen_random_uuid(),'{"name":"B","category":"cash","currency":"EUR","amount":5000,"valuation_date":"2026-07-01"}','2026-07-01');
select is((select count(*) from finance.holdings where name='B'),2::bigint,'distinct request may intentionally create namesake');
select public.save_holding(gen_random_uuid(),'{"name":"Debt 1","category":"current_debt","currency":"DZD","amount":100,"due":100,"valuation_date":"2026-01-01"}','2026-01-02');
select public.save_holding(gen_random_uuid(),'{"name":"Debt 2","category":"credit","currency":"DZD","amount":9007199254740891,"valuation_date":"2026-01-02"}','2026-01-02');
select throws_ok(format('select public.save_review(%L,gen_random_uuid(),%L::jsonb)', '2026-01-01',
  jsonb_build_array(jsonb_build_object('holding_id',(select id from finance.holdings where name='Debt 1'),'amount',101,'due',101))),
  'P0001','Total exceeds the supported amount','legacy historical write cannot overflow later debts');
select is((select sum(amount)::bigint from public.daily_net_worth('2026-01-02') where currency='DZD' and position_date='2026-01-02' and category in ('current_debt','credit')),9007199254740991::bigint,'debt overflow rolls back');
select is((select distinct resulting_net from public.daily_net_worth('2026-07-01') where currency='EUR'),23000::bigint,'other currency does not change comparison');
select is(public.save_holding((select id from first_request),
  '{"name":"B","category":"cash","currency":"EUR","amount":5000,"valuation_date":"2026-07-01"}','2026-07-01'),(select result from first_result),'retry after another independent save returns original outcome');
-- A bulk V1 write changes two balances atomically. Its comparison covers
-- the entire write, with a subsequent superseded correction ignored.
select public.save_review('2026-07-01',gen_random_uuid(),jsonb_agg(jsonb_build_object('holding_id',holding_id,'amount',amount+1000)))
  from public.review_balances('2026-07-01') where currency='EUR';
select is((select distinct previous_net from public.daily_net_worth('2026-07-01') where currency='EUR'),23000::bigint,'multi-holding legacy transaction compares once');
select is((select distinct resulting_net from public.daily_net_worth('2026-07-01') where currency='EUR'),26000::bigint,'multi-holding legacy transaction includes all changes');
select public.save_review('2026-06-01',gen_random_uuid(),jsonb_build_array(jsonb_build_object('holding_id',(select holding_id from a),'amount',7000)));
select is((select distinct previous_net from public.daily_net_worth('2026-07-01') where currency='EUR'),23000::bigint,'later correction preserves preceding legacy comparison');
select is((select distinct resulting_net from public.daily_net_worth('2026-07-01') where currency='EUR'),26000::bigint,'later correction preserves preceding legacy result');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000022';
select is(public.cancel_holding_save((select id from first_request)),null::jsonb,'other owner cannot read committed outcome');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000021';
select is(public.cancel_holding_save((select id from first_request)),(select result from first_result),'other owner cannot cancel committed request');
-- Stale clients may still use an earlier as-of date. The current comparison
-- must select a valuation that contributes to today's position.
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000022';
create temporary table rollover_first as select public.save_holding(gen_random_uuid(),
  '{"name":"Wallet","category":"cash","currency":"EUR","amount":100000,"valuation_date":"2026-12-23"}','2026-12-23') r;
select public.save_holding(gen_random_uuid(),
  jsonb_build_object('holding_id',r->>'holding_id','expected_entry_id',r->>'entry_id','expected_date_entry_id',null,'valuation_date','2026-12-22','amount',80000),'2026-12-23') from rollover_first;
select is((select distinct previous_net from public.daily_net_worth('2026-12-23')),null::bigint,'backfilling before first save preserves absence of comparison');
select is((select distinct resulting_net from public.daily_net_worth('2026-12-23')),100000::bigint,'backfilling before first save keeps current result');
create temporary table rollover_later as select public.save_holding(gen_random_uuid(),
  jsonb_build_object('holding_id',r->>'holding_id','expected_entry_id',r->>'entry_id','expected_date_entry_id',r->>'entry_id','valuation_date','2026-12-24','amount',150000),'2026-12-24') r from rollover_first;
select public.save_holding(gen_random_uuid(),
  jsonb_build_object('holding_id',r->>'holding_id','expected_entry_id',r->>'entry_id','expected_date_entry_id',r->>'entry_id','valuation_date','2026-12-23','amount',120000),'2026-12-23') from rollover_first;
select is((select distinct previous_net from public.daily_net_worth('2026-12-24')),100000::bigint,'superseded old-day write preserves previous total');
select is((select distinct resulting_net from public.daily_net_worth('2026-12-24')),150000::bigint,'superseded old-day write preserves current result');
select is((select amount from public.holding_positions('2026-12-24')),150000::bigint,'latest dated balance still current');
select * from finish();
rollback;
