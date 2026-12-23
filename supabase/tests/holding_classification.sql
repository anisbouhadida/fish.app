begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000041'), ('10000000-0000-4000-8000-000000000042');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000041';

-- Old clients and existing labels retain their original meaning.
create temporary table old_receipt as select public.save_review('2025-12-01',gen_random_uuid(),
  '[{"name":"Old account","category":"bank","currency":"DZD","amount":100,"institution":"Legacy","account_type":"Investment account"},{"name":"Old investment","category":"investment","currency":"DZD","amount":100}]') id;
select is((select category from public.review_balances(null,(select id from old_receipt)) where name='Old account'),'bank','legacy text never reclassifies bank');
select is((select account_type from public.review_balances(null,(select id from old_receipt)) where name='Old account'),'Investment account','legacy text preserved');

create temporary table checking as select public.save_holding(gen_random_uuid(),
  '{"name":"Everyday","category":"bank","currency":"EUR","amount":120000,"valuation_date":"2026-01-01","institution":"Example","bank_account_type":"checking"}','2026-01-01') r;
select is((select bank_account_type from public.holding_positions('2026-01-01') where name='Everyday'),'checking','bank type stored');
select is((select account_type from public.holding_positions('2026-01-01') where name='Everyday'),'Checking account (current account)','canonical bank label stored');
create temporary table investment_request as select gen_random_uuid() id;
create temporary table investment as select public.save_holding((select id from investment_request),
  '{"name":"Portfolio","category":"investment","currency":"EUR","amount":500000,"valuation_date":"2026-01-01","institution":"Example Broker","investment_holding_type":"account"}','2026-01-01') r;
select is((select investment_holding_type from public.holding_positions('2026-01-01') where name='Portfolio'),'account','account holding type saved');
select is(public.save_holding((select id from investment_request),
  '{"name":"Portfolio","category":"investment","currency":"EUR","amount":500000,"valuation_date":"2026-01-01","institution":"Example Broker","investment_holding_type":"account"}','2026-01-01'),(select r from investment),'same investment retry returns same outcome');
select is((select count(*) from finance.holdings where name='Portfolio'),1::bigint,'investment account counted once');
select is((select category from public.savings_destinations('2026-01-01') where name='Portfolio'),'investment','investment account eligible for savings');
select is((select count(*) from finance.reserve_balances('EUR','2026-01-01') where name='Portfolio'),0::bigint,'investment account excluded from accessible reserve');
select public.save_holding(gen_random_uuid(),
  '{"name":"Gold","category":"gold","currency":"EUR","amount":210000,"valuation_date":"2026-01-01"}','2026-01-01');
select is((select sum(amount)::bigint from public.daily_net_worth('2026-01-01') where currency='EUR'),830000::bigint,'approved total EUR 8300');
select is((select sum(balance)::bigint from finance.reserve_balances('EUR','2026-01-01')),120000::bigint,'approved liquid EUR 1200');
-- All dropdown bank types use their canonical labels, and Other preserves the custom text.
select public.save_holding(gen_random_uuid(),
  '{"name":"Saver","category":"bank","currency":"DZD","amount":500,"institution":"Example","bank_account_type":"savings","valuation_date":"2026-01-01"}','2026-01-01');
select public.save_holding(gen_random_uuid(),
  '{"name":"Regulated","category":"bank","currency":"DZD","amount":500,"institution":"Example","bank_account_type":"regulated_savings","valuation_date":"2026-01-01"}','2026-01-01');
select public.save_holding(gen_random_uuid(),
  '{"name":"Money market","category":"bank","currency":"DZD","amount":500,"institution":"Example","bank_account_type":"money_market_deposit","valuation_date":"2026-01-01"}','2026-01-01');
select public.save_holding(gen_random_uuid(),
  '{"name":"Custom","category":"bank","currency":"DZD","amount":500,"institution":"Example","bank_account_type":"other","account_type":"  Notice deposit  ","valuation_date":"2026-01-01"}','2026-01-01');
select is((select account_type from public.holding_positions('2026-01-01') where name='Saver'),'Savings account','savings label');
select is((select account_type from public.holding_positions('2026-01-01') where name='Regulated'),'Regulated savings account','regulated label');
select is((select account_type from public.holding_positions('2026-01-01') where name='Money market'),'Money market deposit account','money market label');
select is((select account_type from public.holding_positions('2026-01-01') where name='Custom'),'Notice deposit','other custom label trimmed');
select public.save_holding(gen_random_uuid(),
  '{"name":"Business","category":"investment","currency":"EUR","amount":80000,"valuation_date":"2026-01-01","investment_holding_type":"business"}','2026-01-01');
select public.save_holding(gen_random_uuid(),
  '{"name":"Direct note","category":"investment","currency":"DZD","amount":100,"valuation_date":"2026-01-01","investment_holding_type":"other"}','2026-01-01');
select is((select amount from public.holding_positions('2026-01-01') where name='Business'),80000::bigint,'business stake records the owner share value');
select is((select investment_holding_type from public.holding_positions('2026-01-01') where name='Direct note'),'other','other direct investment typed');
select is((select institution from public.holding_positions('2026-01-01') where name='Business'),null::text,'direct stake has no institution');
select is((select sum(amount)::bigint from public.daily_net_worth('2026-01-01') where currency='EUR'),910000::bigint,'business stake adds EUR 800 once');
select is((select sum(balance)::bigint from finance.reserve_balances('EUR','2026-01-01')),120000::bigint,'investment classifications never add liquidity');
select public.save_holding(gen_random_uuid(),
  '{"name":"Dinars","category":"cash","currency":"DZD","amount":4000000,"valuation_date":"2026-01-01"}','2026-01-01');
select is((select amount from public.holding_positions('2026-01-01') where name='Dinars'),4000000::bigint,'DZD cash amount separate');
select is((select sum(amount)::bigint from public.daily_net_worth('2026-01-01') where currency='EUR'),910000::bigint,'DZD activity does not alter EUR');

-- Reject invalid, missing and conflicting classifications at the write boundary.
create function pg_temp.try_holding(details jsonb) returns jsonb language sql as $$
  select public.save_holding(gen_random_uuid(),'{"name":"Invalid","currency":"EUR","amount":100,"valuation_date":"2026-01-01"}'::jsonb||details,'2026-01-01')
$$;
select throws_ok($$select pg_temp.try_holding('{"category":"bank","institution":"Bank","account_type":"Checking"}')$$,'P0001','Invalid bank account details','new independent bank needs structured choice');
select throws_ok($$select pg_temp.try_holding('{"category":"bank","institution":"Bank","bank_account_type":"investment_account"}')$$,'P0001','Invalid bank account details','investment account cannot be saved under Bank category');
select throws_ok($$select pg_temp.try_holding('{"category":"bank","institution":"Bank","bank_account_type":"other","account_type":" "}')$$,'P0001','Invalid bank account details','other requires text');
select throws_ok($$select pg_temp.try_holding(jsonb_build_object('category','bank','institution','Bank','bank_account_type','other','account_type',repeat('x',81)))$$,'P0001','Invalid bank account details','other label length checked');
select throws_ok($$select pg_temp.try_holding('{"category":"bank","bank_account_type":"checking"}')$$,'P0001','Invalid bank account details','bank institution required');
select throws_ok($$select pg_temp.try_holding('{"category":"investment"}')$$,'P0001','Invalid investment holding details','new investment requires holding type');
select throws_ok($$select pg_temp.try_holding('{"category":"investment","investment_holding_type":"account"}')$$,'P0001','Invalid investment holding details','investment account institution required');
select throws_ok($$select pg_temp.try_holding('{"category":"investment","investment_holding_type":"business","institution":"Hidden"}')$$,'P0001','Invalid investment holding details','direct investment rejects hidden institution');
select throws_ok($$select pg_temp.try_holding('{"category":"cash","bank_account_type":"checking"}')$$,'P0001','Invalid holding details','nonbank rejects bank metadata');
select is((select count(*) from finance.holdings where name='Invalid'),0::bigint,'failed requests created no holdings');

-- A same-name account is distinct when saved intentionally, including across institutions.
select public.save_holding(gen_random_uuid(),
  '{"name":"Portfolio","category":"investment","currency":"EUR","amount":0,"valuation_date":"2026-01-01","institution":"Second Broker","investment_holding_type":"account"}','2026-01-01');
select is((select count(distinct holding_id) from public.holding_positions('2026-01-01') where name='Portfolio'),2::bigint,'namesakes have distinct stable IDs');
select is((select count(*) from public.savings_destinations('2026-01-01') where name='Portfolio' and investment_holding_type='account'),2::bigint,'both investment accounts selectable');
select public.save_savings_entry(gen_random_uuid(),'2026-01-01',(select (r->>'holding_id')::uuid from investment),'EUR','contribution',20000);
select is((select investment_holding_type from public.savings_activity('2026-01-01')),'account','savings activity retains investment classification');
select is((select institution from public.savings_activity('2026-01-01')),'Example Broker','savings activity retains institution');
select is((select count(*) from public.balance_history((select (r->>'holding_id')::uuid from investment))),1::bigint,'savings contribution does not add a valuation');
select is((select sum(amount)::bigint from public.daily_net_worth('2026-01-01') where currency='EUR'),910000::bigint,'savings contribution does not change net worth');
select public.save_budget('2026-01-01',0,gen_random_uuid(),'{"currency":"EUR"}',
 '[{"id":"10000000-0000-4000-8000-000000000043","category":"Rent","kind":"essentials","planned":100000}]');
select throws_ok($$select public.save_emergency_fund('2026-01-01','EUR',1,0,gen_random_uuid(),6,'plan',
 array(select category_id from finance.budget_lines),jsonb_build_array(jsonb_build_object('holding_id',(select r->>'holding_id' from investment),'amount',100)))$$,
 'P0001','Invalid reserve portion','investment account cannot be allocated to emergency fund');

-- Later V1 receipts freeze structured metadata. Independent value changes retain it.
create temporary table new_receipt as select public.save_review('2026-01-01',gen_random_uuid(),jsonb_agg(jsonb_build_object('holding_id',holding_id,'entry_id',entry_id))) id
  from public.review_balances('2026-01-01');
select is((select investment_holding_type from public.review_balances(null,(select id from new_receipt)) where holding_id=(select (r->>'holding_id')::uuid from investment)),'account','receipt freezes investment type');
select is((select bank_account_type from public.review_history() where name='Everyday'),'checking','receipt history freezes bank type');
select public.save_holding(gen_random_uuid(),jsonb_build_object('holding_id',r->>'holding_id','expected_entry_id',r->>'entry_id','expected_date_entry_id',r->>'entry_id','amount',550000,'valuation_date','2026-02-01'),'2026-02-01') from investment;
select is((select institution from public.holding_positions('2026-02-01') where holding_id=(select (r->>'holding_id')::uuid from investment)),'Example Broker','balance update retains immutable institution');
select is((select investment_holding_type from public.daily_net_worth('2026-02-01') where holding_id=(select (r->>'holding_id')::uuid from investment) and position_date='2026-02-01'),'account','daily history retains investment type');
select is((select amount from public.review_balances(null,(select id from new_receipt)) where holding_id=(select (r->>'holding_id')::uuid from investment)),500000::bigint,'later value leaves receipt frozen');
select public.save_holding(gen_random_uuid(),jsonb_build_object('holding_id',holding_id,'expected_entry_id',entry_id,'expected_date_entry_id',entry_id,'amount',150,'valuation_date','2026-02-01'),'2026-02-01')
  from public.holding_positions('2026-02-01') where name='Old investment';
select is((select investment_holding_type from public.holding_positions('2026-02-01') where name='Old investment'),null::text,'legacy unclassified investment can be updated');
select is((select bank_account_type from public.holding_positions('2026-02-01') where name='Old account'),null::text,'legacy bank has no invented classification');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000042';
select is((select count(*) from public.holding_positions('2026-02-01')),0::bigint,'other owner cannot read metadata');
select is((select count(*) from public.savings_destinations('2026-02-01')),0::bigint,'other owner cannot see investment destinations');
select * from finish();
rollback;
