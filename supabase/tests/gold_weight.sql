begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id) values ('10000000-0000-4000-8000-000000000051'), ('10000000-0000-4000-8000-000000000052');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000051';

create temporary table first as select public.save_holding(gen_random_uuid(),
  '{"name":"Gold","category":"gold","currency":"EUR","amount":210000,"weight_mg":31103,"valuation_date":"2026-01-01"}','2026-01-01') r;
select is((select weight_mg from public.holding_positions('2026-01-01')),31103::bigint,'initial weight stored as exact milligrams');
create temporary table update_item as select jsonb_build_object('holding_id',r->>'holding_id','expected_entry_id',r->>'entry_id','expected_date_entry_id',r->>'entry_id','amount',160000,'weight_mg',20000,'valuation_date','2026-07-01') item from first;
select throws_ok(format('select public.save_holding(gen_random_uuid(),%L,%L)',(select item from update_item),'2026-07-01'),'P0001','Confirm gold weight value','changed weight requires confirmation even with changed amount');
create temporary table later as select public.save_holding(gen_random_uuid(),item||'{"confirmed_weight":true}','2026-07-01') r from update_item;
select is((select weight_mg from public.holding_positions('2026-07-01')),20000::bigint,'later weight becomes current');
select is((select weight_mg from public.holding_positions('2026-01-01')),31103::bigint,'original weight unchanged');
create temporary table earlier as select jsonb_build_object('holding_id',l.r->>'holding_id','expected_entry_id',l.r->>'entry_id','expected_date_entry_id',f.r->>'entry_id','amount',170000,'weight_mg',25000,'confirmed_weight',true,'valuation_date','2026-04-01') item,gen_random_uuid() id from later l,first f;
create temporary table correction as select public.save_holding(id,item,'2026-07-01') r from earlier;
select is((select (r->>'affects_current')::boolean from correction),false,'backdated weight affects history only');
select is((select weight_mg from public.holding_positions('2026-07-01')),20000::bigint,'backdated weight cannot replace current');
select is((select weight_mg from public.holding_positions('2026-04-01')),25000::bigint,'backdated weight round trips');
select is((select distinct previous_net from public.daily_net_worth('2026-07-01')),210000::bigint,'historical weight preserves comparison');
select is((select distinct resulting_net from public.daily_net_worth('2026-07-01')),160000::bigint,'value independently preserved');
select is((select public.save_holding(id,item,'2026-07-01') from earlier),(select r from correction),'retry returns original result');
select results_eq($$select weight_mg from public.balance_history((select (r->>'holding_id')::uuid from first))$$,
  $$values (20000::bigint),(25000::bigint),(31103::bigint)$$,'individual history includes all weights');
-- Missing weight is compatible with previous clients; explicit null means unknown.
select throws_ok(format('select public.save_holding(gen_random_uuid(),%L,%L)',
  (select item||jsonb_build_object('expected_date_entry_id',(select r->>'entry_id' from correction),'amount',170001,'weight_mg',0,'confirmed_weight',true) from earlier),'2026-07-01'),'P0001','Invalid gold weight','zero weight rejected');
select throws_ok(format('select public.save_holding(gen_random_uuid(),%L,%L)',
  (select item||jsonb_build_object('expected_date_entry_id',(select r->>'entry_id' from correction),'amount',170001,'weight_mg',-1,'confirmed_weight',true) from earlier),'2026-07-01'),'P0001','Invalid gold weight','negative weight rejected');
select throws_ok(format('select public.save_holding(gen_random_uuid(),%L,%L)',
  (select item||jsonb_build_object('expected_date_entry_id',(select r->>'entry_id' from correction),'amount',170001,'weight_mg',9007199254740992,'confirmed_weight',true) from earlier),'2026-07-01'),'P0001','Invalid gold weight','unsafe weight rejected');
select throws_ok($$select public.save_holding(gen_random_uuid(),
  '{"name":"Cash","category":"cash","currency":"EUR","amount":0,"weight_mg":1000,"valuation_date":"2026-07-01"}','2026-07-01')$$,
  'P0001','Invalid gold weight','non-gold weight rejected');
create temporary table weight_only as select jsonb_build_object('holding_id',r->>'holding_id','expected_entry_id',r->>'entry_id','expected_date_entry_id',r->>'entry_id',
  'amount',160000,'weight_mg',20001,'valuation_date','2026-07-01') item from later;
select throws_ok(format('select public.save_holding(gen_random_uuid(),%L,%L)',(select item||'{"confirmed_unchanged":true}' from weight_only),'2026-07-01'),
  'P0001','Confirm gold weight value','weight-only edit needs explicit confirmation');
create temporary table weight_saved as select public.save_holding(gen_random_uuid(),item||'{"confirmed_unchanged":true,"confirmed_weight":true}','2026-07-01') r from weight_only;
select is((select weight_mg from public.holding_positions('2026-07-01')),20001::bigint,'weight-only update stored');
select is((select distinct resulting_net from public.daily_net_worth('2026-07-01')),160000::bigint,'weight-only update leaves net worth intact');
create temporary table zeroed as select public.save_holding(gen_random_uuid(),
  jsonb_build_object('holding_id',r->>'holding_id','expected_entry_id',r->>'entry_id','expected_date_entry_id',r->>'entry_id','amount',0,'valuation_date','2026-07-02'),'2026-07-02') r from weight_saved;
select is((select weight_mg from public.holding_positions('2026-07-02')),20001::bigint,'old client retains prior weight with explicit zero amount');
select is((select amount from public.holding_positions('2026-07-02')),0::bigint,'zero amount remains valid');
create temporary table cleared as select public.save_holding(gen_random_uuid(),
  jsonb_build_object('holding_id',r->>'holding_id','expected_entry_id',r->>'entry_id','expected_date_entry_id',r->>'entry_id','amount',0,'weight_mg',null,'confirmed_unchanged',true,'confirmed_weight',true,'valuation_date','2026-07-03'),'2026-07-03') r from zeroed;
select is((select weight_mg from public.holding_positions('2026-07-03')),null::bigint,'explicit unknown weight clears only that valuation');
select is((select weight_mg from public.holding_positions('2026-07-02')),20001::bigint,'clearing weight preserves past valuation');
select public.save_review('2026-07-03',gen_random_uuid(),jsonb_agg(jsonb_build_object('holding_id',holding_id,'entry_id',entry_id))) from public.review_balances('2026-07-03');
select is((select weight_mg from public.review_history()),null::bigint,'frozen receipt preserves unknown weight');
select public.save_review('2026-07-04',gen_random_uuid(),jsonb_build_array(jsonb_build_object('holding_id',r->>'holding_id','amount',100,'weight_mg',12500,'confirmed_weight',true,'valuation_date','2026-07-04'))) from cleared;
select is((select weight_mg from public.review_history() where review_date='2026-07-04'),12500::bigint,'legacy receipt stores dated weight');
select public.save_review('2026-07-05',gen_random_uuid(),jsonb_build_array(jsonb_build_object('holding_id',r->>'holding_id','amount',200,'valuation_date','2026-07-05'))) from cleared;
select is((select weight_mg from public.holding_positions('2026-07-05')),12500::bigint,'legacy update omitting weight retains dated weight');
select public.save_holding(gen_random_uuid(),'{"name":"DZD gold","category":"gold","currency":"DZD","amount":5000,"weight_mg":1000,"valuation_date":"2026-07-05"}','2026-07-05');
select results_eq($$select currency,amount,weight_mg from public.holding_positions('2026-07-05') order by currency$$,
  $$values ('DZD'::text,5000::bigint,1000::bigint),('EUR'::text,200::bigint,12500::bigint)$$,'currencies and weights stay separate');
-- A gold closure records final weight and value without adding to net worth.
create temporary table closing as select jsonb_build_object('holding_id',holding_id,'expected_entry_id',entry_id,'expected_date_entry_id',entry_id,
  'valuation_date','2026-07-06','amount',100,'weight_mg',10000,'is_closure',true) item
  from public.holding_positions('2026-07-05') where currency='EUR';
select throws_ok(format('select public.save_holding(gen_random_uuid(),%L,%L)',(select item from closing),'2026-07-06'),
  'P0001','Confirm gold weight value','changed final weight needs confirmation');
select public.save_holding(gen_random_uuid(),item||'{"confirmed_weight":true}','2026-07-06') from closing;
select is((select weight_mg from public.holding_positions('2026-07-06') where currency='EUR' and is_closure),10000::bigint,'closure keeps final recorded weight');
select is((select finance.net_at_order('2026-07-06','EUR',9223372036854775807)),0::bigint,'closed gold excluded from net worth');
select is((select weight_mg from public.review_history() where review_date='2026-07-04'),12500::bigint,'frozen receipt keeps its original weight after closure');
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000052';
select is_empty($$select * from public.holding_positions('2026-07-05')$$,'another owner cannot read gold weights');
select is_empty($$select * from public.balance_history((select (r->>'holding_id')::uuid from first))$$,'another owner cannot read weight history');
select * from finish();
rollback;
