begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000011'), ('10000000-0000-4000-8000-000000000012');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000011';

create temporary table first_holding as select public.save_holding(
  'aaaaaaaa-aaaa-4000-8000-000000000011',
  '{"name":"Wallet","category":"cash","currency":"EUR","amount":0,"valuation_date":"2026-01-01"}', '2026-01-02') as id;
select is((select amount from public.review_balances('2026-01-02')), 0::bigint, 'zero saved immediately');
select is(public.save_holding('aaaaaaaa-aaaa-4000-8000-000000000011',
  '{"name":"Wallet","category":"cash","currency":"EUR","amount":0,"valuation_date":"2026-01-01"}', '2026-01-02'),
  (select id from first_holding), 'retry returns same holding');
select is((select count(*) from finance.balance_entries), 1::bigint, 'retry creates no entry');
select throws_ok($$select public.save_holding('aaaaaaaa-aaaa-4000-8000-000000000011',
  '{"name":"Wallet","category":"cash","currency":"EUR","amount":1,"valuation_date":"2026-01-01"}','2026-01-02')$$);
select throws_ok($$select public.save_holding(gen_random_uuid(),
  '{"name":"Bad","category":"cash","currency":"EUR","amount":-1,"valuation_date":"2026-01-01"}','2026-01-02')$$);
select is((select count(*) from finance.holdings), 1::bigint, 'failed save rolls back holding');
select public.save_holding(gen_random_uuid(),
  '{"name":"Second","category":"cash","currency":"EUR","amount":100000,"valuation_date":"2026-01-01"}','2026-01-02');
select is((select count(distinct position_date) from public.daily_net_worth('2026-01-02')), 1::bigint, 'same day has one point');
select is((select sum(amount)::bigint from public.daily_net_worth('2026-01-02')), 100000::bigint, 'daily total includes both');
select is((select distinct previous_net from public.daily_net_worth('2026-01-02')), 0::bigint, 'previous zero retained');
select public.save_holding(gen_random_uuid(),
  '{"name":"Third","category":"cash","currency":"EUR","amount":50000,"valuation_date":"2026-01-02"}','2026-01-02');
select is((select sum(amount)::bigint from public.daily_net_worth('2026-01-02') where position_date='2026-01-02'),150000::bigint,'prior balance carried into next date');
select is((select distinct previous_net from public.daily_net_worth('2026-01-02')),100000::bigint,'comparison uses previous net worth');
select is((select distinct resulting_net from public.daily_net_worth('2026-01-02')),150000::bigint,'comparison uses resulting net worth');
select public.save_holding(gen_random_uuid(),
  '{"name":"DZD","category":"cash","currency":"DZD","amount":100,"valuation_date":"2026-01-02"}','2026-01-02');
select is((select distinct resulting_net from public.daily_net_worth('2026-01-02') where currency='EUR'),150000::bigint,'other currency does not replace comparison');
-- Backdating a new holding preserves the later current balances and adds it to
-- every applicable daily point. Previously frozen V1 receipts stay immutable.
create temporary table legacy_receipt as select public.save_review('2025-12-01',gen_random_uuid(),
  '[{"name":"Legacy","category":"bank","currency":"EUR","institution":"Example","account_type":"Current","amount":20000}]') as id;
select public.save_holding(gen_random_uuid(),
  '{"name":"Backdated","category":"cash","currency":"EUR","amount":10000,"valuation_date":"2025-12-31"}','2026-01-02');
select is((select sum(amount)::bigint from public.daily_net_worth('2026-01-02') where currency='EUR' and position_date='2026-01-02'),180000::bigint,'backdated new holding carries into latest daily position');
select is((select amount from public.review_balances(null,(select id from legacy_receipt))),20000::bigint,'legacy snapshot is frozen');
select is((select distinct previous_net from public.daily_net_worth('2026-01-02') where currency='EUR'),170000::bigint,'comparison is based on whole current position');
select throws_ok($$select public.save_holding(gen_random_uuid(),
  '{"name":"Huge","category":"cash","currency":"EUR","amount":9007199254740991,"valuation_date":"2025-12-31"}','2026-01-02')$$);
select is((select count(*) from finance.holdings where name='Huge'),0::bigint,'unsafe total rolls back');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000012';
select is((select count(*) from public.daily_net_worth('2026-01-02')),0::bigint,'other owner sees no daily positions');
select is((select count(*) from finance.holding_saves),0::bigint,'other owner sees no saved operations');
select * from finish();
rollback;
