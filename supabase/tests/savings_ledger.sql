begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id) values ('63000000-0000-4000-8000-000000000001'),('63000000-0000-4000-8000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = '63000000-0000-4000-8000-000000000001';

select public.save_review('2025-12-01',gen_random_uuid(),
 '[{"name":"Current","category":"cash","currency":"EUR","amount":10000},
   {"name":"Reserve","category":"cash","currency":"EUR","amount":1000},
   {"name":"Other","category":"cash","currency":"DZD","amount":2000}]');
select public.save_budget('2026-01-01',0,gen_random_uuid(),'{"currency":"EUR","expected_pay":100000}', '[]');
create temporary table accounts as select * from public.savings_accounts('2026-01-01','2026-03-20');
create function pg_temp.balance(account text,day date default '2026-03-20')
returns bigint language sql as $$
  select amount from public.holding_positions(day) where name=account
$$;
create function pg_temp.change(entry text,version integer,kind text default null,amount bigint default null,
  account text default 'Reserve',source text default null,month date default '2026-01-01',
  preview boolean default false,request text default null)
returns jsonb language sql as $$
  select public.change_savings_entry(md5(coalesce(request,entry||version::text))::uuid,md5(entry)::uuid,
    version,case when kind is null then '{}'::jsonb else jsonb_build_object(
      'kind',kind,'month',month,'amount',amount,'currency','EUR',
      'holding_id',(select holding_id from accounts where name=account),
      'source_id',(select holding_id from accounts where name=source)) end,'2026-03-20',preview)
$$;
select is((select count(*) from public.savings_accounts('2025-11-01','2026-03-20')),0::bigint,'exclude unopened');
select is((select count(*) from accounts),3::bigint,'open savings accounts');
create temporary table preview as select pg_temp.change('save',0,'contribution',2500,preview=>true) as receipt;
select is((select receipt->'balances' from preview),
  (select jsonb_build_array(jsonb_build_object('holding_id',holding_id,'month','2026-01-01',
    'name',name,'before',1000,'after',3500)) from accounts where name='Reserve'),'preview balance');
select is((select receipt->'budgets' from preview),
  '[{"month":"2026-01-01","hasPlan":true,"before":0,"after":2500}]'::jsonb,'contribution counts toward plan');
select is(pg_temp.balance('Reserve'),1000::bigint,'preview leaves balance');
select is((select count(*) from public.savings_ledger()),0::bigint,'preview leaves ledger');
select is(pg_temp.change('save',0,'contribution',2500),(select receipt from preview),'same as preview');
select is(pg_temp.change('save',0,'contribution',2500),(select receipt from preview),'safe retry');
select throws_ok($$select pg_temp.change('save',0,'contribution',2200)$$,'P0001','Savings request already used');
select throws_ok($$select pg_temp.change('save',0,'contribution',2200,request=>'fresh')$$,'P0001','Savings entry changed');
select is(pg_temp.balance('Reserve','2026-01-30'),1000::bigint,'earlier date unaffected');
select is(pg_temp.balance('Reserve','2026-01-31'),3500::bigint,'contribution recorded once at month end');
select is((select distinct resulting_net-previous_net from public.ledger_daily_net_worth('2026-03-20')
  where currency='EUR'),2500::bigint,'net worth comparison includes the contribution');
select is(pg_temp.change('earn',0,'interest',100)->'budgets'->0->>'after','2500','interest excluded');
select is(pg_temp.change('draw',0,'withdrawal',1600)->'budgets'->0->>'after','2500','withdrawal excluded');
select is(pg_temp.balance('Reserve'),2000::bigint,'withdrawal and interest affect holding');
select throws_ok($$select pg_temp.change('save',1)$$,'P0001','Insufficient balance','later withdrawal blocks reversal');
select is(pg_temp.balance('Reserve'),2000::bigint,'failed reversal rolls back');
select is(pg_temp.change('save',1,'contribution',2000)->'budgets'->0->>'after','2000','change adjusts plan');
select is(pg_temp.balance('Reserve'),1500::bigint,'subsequent movements replayed');
select is(pg_temp.change('save',0,'contribution',2500),(select receipt from preview),'retry after correction returns old receipt');
select is(pg_temp.balance('Reserve'),1500::bigint,'retry cannot post twice');
select throws_ok($$select pg_temp.change('save',1,'contribution',2000,request=>'stale')$$,'P0001','Savings entry changed');

select throws_ok($$select pg_temp.change('move',0,'transfer',50,'Reserve','Reserve')$$,'P0001','Choose two different accounts');
select throws_ok($$select pg_temp.change('move',0,'transfer',50,'Reserve','Other')$$,'P0001','Invalid savings destination');
select throws_ok($$select pg_temp.change('move',0,'transfer',50,'Other','Current')$$,'P0001','Invalid savings destination');
select throws_ok($$select pg_temp.change('move',0,'transfer',10001,'Reserve','Current')$$,'P0001','Insufficient balance');
select is(pg_temp.balance('Reserve'),1500::bigint,'failed transfer cannot credit');
select is(pg_temp.balance('Current'),10000::bigint,'failed transfer cannot debit');
select is(pg_temp.change('move',0,'transfer',500,'Reserve','Current',preview=>true)->'balances',
  (select jsonb_agg(jsonb_build_object('holding_id',holding_id,'month','2026-01-01','name',name,
    'before',case when name='Current' then 10000 else 1500 end,
    'after',case when name='Current' then 9500 else 2000 end) order by name)
    from accounts where currency='EUR'),'transfer preview identifies the source then the destination');
select is(pg_temp.change('move',0,'transfer',500,'Reserve','Current')->'budgets'->0->>'after','2000','transfer excluded');
select is(pg_temp.balance('Reserve'),2000::bigint,'transfer increases destination');
select is(pg_temp.balance('Current'),9500::bigint,'transfer decreases source');
select is((select count(*) from public.savings_activity('2026-01-01')),3::bigint,'older clients never see unknown transfer type');
select is((select source_name from public.savings_ledger() where kind='transfer'),'Current','transfer source');
select is((select count(*) from public.savings_ledger('2025-12-01')),0::bigint,'year filter');
select throws_ok($$select public.save_review('2026-01-31',gen_random_uuid(),jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'amount',0,'is_closure',true))) from accounts where name='Current'$$,
  'P0001','Closure conflicts with savings activity');
select pg_temp.change('move',1,'transfer',600,'Current','Reserve');
select is(pg_temp.balance('Current'),10600::bigint,'edited transfer direction');
select is(pg_temp.balance('Reserve'),900::bigint,'edited transfer debits new source');
select pg_temp.change('move',2);
select pg_temp.change('move',2);
select is(pg_temp.balance('Current'),10000::bigint,'deleting transfer reverses source once');
select is(pg_temp.balance('Reserve'),1500::bigint,'deleting transfer reverses destination once');
select is((select count(*) from public.savings_activity('2026-01-01')),3::bigint,'original RPC sees current entries');
select throws_ok($$select pg_temp.change('move',0,'interest',20,request=>'resurrect')$$,'P0001','Savings entry changed');

select public.save_savings_entry(md5('legacy')::uuid,'2025-12-01',holding_id,'EUR','contribution',400)
  from accounts where name='Current';
select is((select affects_balance from public.savings_ledger() where id=md5('legacy')::uuid),false,'legacy flag');
select pg_temp.change('legacy',1,'contribution',600,'Current');
select pg_temp.change('legacy',2);
select is(pg_temp.balance('Current'),10000::bigint,'legacy activity never reposts');

select pg_temp.change('feb',0,'contribution',500,month=>'2026-02-01');
select pg_temp.change('march',0,'withdrawal',50,month=>'2026-03-01');
select is(pg_temp.balance('Reserve','2026-03-19'),2000::bigint,'current month uses today');
select is(pg_temp.balance('Reserve'),1950::bigint,'later months');
select public.save_review('2026-02-10',gen_random_uuid(),jsonb_build_array(jsonb_build_object(
  'holding_id',holding_id,'amount',8000))) from accounts where name='Reserve';
select is(pg_temp.balance('Reserve'),8450::bigint,'backdated valuation rebases subsequent savings');
select pg_temp.change('save',2,'contribution',1900);
select is(pg_temp.balance('Reserve','2026-01-31'),1400::bigint,'correction changes historical date');
select is(pg_temp.balance('Reserve'),8450::bigint,'later absolute valuation takes precedence');
select is(pg_temp.change('feb',1,'contribution',650,'Reserve',month=>'2026-03-01')->'budgets',
  '[{"month":"2026-02-01","hasPlan":false,"before":500,"after":0},
    {"month":"2026-03-01","hasPlan":false,"before":0,"after":650}]'::jsonb,'correction moves between months');
select is(pg_temp.balance('Reserve','2026-02-28'),8000::bigint,'old month reversed');
select is(pg_temp.balance('Reserve'),8600::bigint,'new month credited');
select is((select balance from finance.reserve_balances('EUR','2026-03-20') where name='Reserve'),
  8600::bigint,'emergency fund uses updated balance');
select is((select amount from public.ledger_balance_history((select holding_id from accounts where name='Reserve'))
  where not superseded and effective_date='2026-03-20'),8600::bigint,'balance history includes the corrected position');

-- The transfer moves an equal amount on both accounts when effective. If one
-- account is later valued manually, only the other side can change today.
select pg_temp.change('across',0,'transfer',500,'Reserve','Current');
select is(pg_temp.balance('Reserve','2026-01-31'),1900::bigint,'backdated credit');
select is(pg_temp.balance('Current','2026-01-31'),9500::bigint,'backdated debit');
select is(pg_temp.balance('Reserve'),8600::bigint,'later valuation supersedes earlier credit');
select pg_temp.change('across',1,'transfer',300,'Reserve','Current');
select is(pg_temp.balance('Reserve','2026-01-31'),1700::bigint,'historical credit corrected');
select is(pg_temp.balance('Current'),9700::bigint,'debit corrected to present');
select is(pg_temp.balance('Reserve'),8600::bigint,'later valuation preserved on edit');
select pg_temp.change('across',2);
select is(pg_temp.balance('Reserve','2026-01-31'),1400::bigint,'historical credit reversed');
select is(pg_temp.balance('Current'),10000::bigint,'debit reversed to present');
select is(pg_temp.balance('Reserve'),8600::bigint,'later valuation preserved on delete');

select throws_ok($$select pg_temp.change('big',0,'withdrawal',9007199254740992)$$,'P0001','Invalid savings entry');
select throws_ok($$select pg_temp.change('big',0,'contribution',9007199254740991)$$,'P0001','Total exceeds the supported amount');
select throws_ok($$select pg_temp.change('unknown',0,'foo',12)$$,'P0001','Invalid savings entry');

set local request.jwt.claim.sub = '63000000-0000-4000-8000-000000000002';
select is((select count(*) from public.savings_ledger()),0::bigint,'another owner sees no activity');
select is((select count(*) from finance.savings_receipts),0::bigint,'another owner sees no receipts');
select throws_ok($$select pg_temp.change('save',3)$$,'P0001','Savings entry changed');
select throws_ok($$select pg_temp.change('save',0,'contribution',2500)$$,'P0001','Invalid savings destination');
set local role anon;
select throws_ok($$select public.savings_ledger()$$,'42501');
select throws_ok($$select public.savings_accounts('2026-01-01','2026-02-01')$$,'42501');
select throws_ok($$select public.change_savings_entry(gen_random_uuid(),gen_random_uuid(),1,'{}','2026-01-01')$$,'42501');
reset role;
select * from finish();
rollback;
