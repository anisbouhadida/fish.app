begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
insert into auth.users(id) values
  ('10000000-0000-4000-8000-000000000061'), ('10000000-0000-4000-8000-000000000062');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000061';

create temporary table seed as
select name,public.save_holding(gen_random_uuid(),jsonb_build_object(
  'name',name,'category',kind,'amount',amount,'currency','EUR','valuation_date','2026-01-01'),'2026-01-01') as r
from (values ('Home','property',25000000),('Mortgage','long_term_debt',10000000),('Checking','cash',1000000)) v(name,kind,amount);

create temporary table sale as
select gen_random_uuid() id,jsonb_build_object('effective_date','2026-02-01','preview_date','2026-02-01',
  'currency','EUR','current_before',16000000,'dated_before',16000000,'note','Sale',
  'rows',jsonb_agg(jsonb_build_object('client_id',gen_random_uuid(),
    'action',case when name='Checking' then 'update' else 'close' end,
    'confirmed_close',true,'item',jsonb_build_object('holding_id',r->>'holding_id',
      'expected_entry_id',r->>'entry_id','expected_date_entry_id',r->>'entry_id',
      'amount',case name when 'Home' then 25000000 when 'Mortgage' then 0 else 15500000 end))
    order by name)) payload from seed;

select throws_ok(format('select public.save_balance_group(%L,%L,%L)',id,
  jsonb_set(payload,'{rows,2,item,amount}','1'),'2026-02-01'),
  'P0001','Invalid closure','an invalid final row rejects the full group') from sale;
select is((select count(*) from finance.balance_entries),3::bigint,'no partial entries');
select is((select count(*) from finance.holdings where closed_on is not null),0::bigint,'no partial closures');
select is((select count(*) from finance.balance_groups),0::bigint,'no partial receipt');

create temporary table result as select public.save_balance_group(id,payload,'2026-02-01') r from sale;
select is((select (r->>'current_after')::bigint from result),15500000::bigint,'sale final net worth');
select is((select public.save_balance_group(id,payload,'2026-02-02') from sale),(select r from result),'late retry replays');
select is((select public.cancel_balance_group_save(id) from sale),(select r from result),'cancel reconciles a committed group');
select is((select distinct previous_net from public.daily_net_worth('2026-02-01')),16000000::bigint,'daily comparison uses entire group');
select is((select distinct resulting_net from public.daily_net_worth('2026-02-01')),15500000::bigint,'daily closing total');
select is((select count(*) from finance.balance_group_items),3::bigint,'three linked members');

create temporary table linked as
select gen_random_uuid() id,jsonb_build_object('effective_date','2026-02-01','preview_date','2026-02-02',
  'currency','EUR','current_before',15500000,'dated_before',15500000,'rows',jsonb_build_array(
    jsonb_build_object('client_id',gen_random_uuid(),'action','create','item',
      jsonb_build_object('name','Change','category','cash','currency','EUR','amount',500)),
    jsonb_build_object('client_id',gen_random_uuid(),'action','reference','reference_entry_id',entry_id,
      'item',jsonb_build_object('holding_id',holding_id,'expected_entry_id',entry_id,'expected_date_entry_id',entry_id))))
  payload,holding_id
from public.holding_positions('2026-02-02') where name='Checking';
select is((select (public.save_balance_group(id,payload,'2026-02-02')->>'current_after')::bigint from linked),15500500::bigint,'appends a write and links a saved balance');
select is((select count(*) from public.ledger_balance_history((select holding_id from linked))),2::bigint,'link appends no valuation');
select is((select max(cardinality(group_ids)) from public.ledger_balance_history((select holding_id from linked))),2,'same entry opens both receipts');
select is((select jsonb_array_length(public.get_balance_group(id)->'rows') from linked),2,'receipt includes reference');

create temporary table cancelled as select gen_random_uuid() id from sale;
select is((select public.cancel_balance_group_save(id) from cancelled),null::jsonb,'cancel reserves a request ID');
select throws_ok(format('select public.save_balance_group(%L,%L,%L)',cancelled.id,sale.payload,'2026-02-01'),
  'P0001','Balance group cancelled','cancel blocks delayed save') from sale,cancelled;

-- The final total fits even when the recipient is applied before the source.
create temporary table max_wallet as select public.save_holding(gen_random_uuid(),
  '{"name":"Large source","category":"cash","currency":"DZD","amount":9007199254740991,"valuation_date":"2026-01-01"}',
  '2026-02-01') r;
create temporary table max_transfer as
select public.save_balance_group(gen_random_uuid(),jsonb_build_object(
  'currency','DZD','effective_date','2026-02-01','preview_date','2026-02-01',
  'current_before',9007199254740991,'dated_before',9007199254740991,'rows',jsonb_build_array(
    jsonb_build_object('client_id',gen_random_uuid(),'action','create','item',
      jsonb_build_object('name','Large destination','category','cash','currency','DZD','amount',9007199254740991)),
    jsonb_build_object('client_id',gen_random_uuid(),'action','update','item',
      jsonb_build_object('holding_id',r->>'holding_id','expected_entry_id',r->>'entry_id',
        'expected_date_entry_id',r->>'entry_id','amount',0)))),'2026-02-01') r
from max_wallet;
select is((select (r->>'current_after')::bigint from max_transfer),9007199254740991::bigint,'valid final total is independent of member order');

create temporary table old_position as
select name,holding_id,entry_id from public.holding_positions('2026-01-15')
where name in ('Home','Checking');
create temporary table backdated as
select gen_random_uuid() id,jsonb_build_object(
  'currency','EUR','effective_date','2026-01-15','preview_date','2026-02-02',
  'current_before',15500500,'dated_before',16000000,'rows',jsonb_agg(jsonb_build_object(
    'client_id',gen_random_uuid(),'action','update','item',jsonb_build_object(
      'holding_id',c.holding_id,'expected_entry_id',c.entry_id,'expected_date_entry_id',o.entry_id,
      'amount',case c.name when 'Home' then 20000000 else 6000000 end)))) payload
from public.holding_positions('2026-02-02') c join old_position o using (holding_id);
create temporary table correction as select public.save_balance_group(id,payload,'2026-02-02') r from backdated;
select is((select (r->>'affects_current')::boolean from correction),false,'history-only group leaves current comparison alone');
select is((select (r->>'dated_after')::bigint from correction),16000000::bigint,'offsetting historical valuations preserve the selected day total');
select is((select (r->>'current_after')::bigint from correction),15500500::bigint,'subsequent valuations and closed asset stay current');
select is((select distinct previous_net from public.daily_net_worth('2026-02-02') where currency='EUR'),15500000::bigint,
  'the latest current save remains the comparison source');
select throws_ok(format('select public.save_balance_group(gen_random_uuid(),%L,%L)',payload,'2026-02-02'),
  'P0001','Holding balance changed','equal totals do not bypass stale dated entry versions') from backdated;

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000062';
select is((select public.get_balance_group(id) from sale),null::jsonb,'other owner cannot read receipt');
select is((select count(*) from finance.balance_group_items),0::bigint,'other owner cannot read member links');

-- A fresh owner's first position and a trade-in paid from checking.
create function pg_temp.new_asset(label text, value bigint)
returns jsonb language sql as $$
  select jsonb_build_object('client_id',gen_random_uuid(),'action','create',
    'item',jsonb_build_object('name',label,'category','cash','currency','EUR','amount',value))
$$;
create function pg_temp.edit(label text, value bigint, action text default 'update')
returns jsonb language sql as $$
  select jsonb_build_object('client_id',gen_random_uuid(),'action',action,'confirmed_close',true,
    'item',jsonb_build_object('holding_id',holding_id,'expected_entry_id',entry_id,
      'expected_date_entry_id',entry_id,'amount',value))
  from public.holding_positions('2026-04-01') where name=label
$$;
create function pg_temp.bundle(net bigint, variadic items jsonb[])
returns jsonb language sql as $$
  select jsonb_build_object('effective_date','2026-04-01','preview_date','2026-04-01',
    'currency','EUR','current_before',net,'dated_before',net,'rows',items)
$$;
create temp table opening as select public.save_balance_group(gen_random_uuid(),
  pg_temp.bundle(null,pg_temp.new_asset('Cash',100000),
    jsonb_set(pg_temp.new_asset('Old phone',30000),'{item,category}','"other"')),'2026-04-01') r;
select is((select r->>'current_before' from opening),null::text,'no earlier position is distinct from zero');
create temp table trade as select gen_random_uuid() id,pg_temp.bundle(130000,
  pg_temp.edit('Old phone',30000,'close'),pg_temp.edit('Cash',40000),
  jsonb_set(pg_temp.new_asset('New phone',90000),'{item,category}','"other"')) payload;
select is((public.save_balance_group(id,payload,'2026-04-01')->>'current_after')::bigint,
  130000::bigint,'trade-in keeps the combined value') from trade;
select lives_ok(format('select public.save_balance_group(%L,%L,%L)',id,payload,'2026-04-02'),
  'a committed trade can be retried after midnight') from trade;
select is((select count(*) from finance.holdings where name='New phone'),1::bigint,'one replacement');
select is((select public.get_balance_group((r->>'group_id')::uuid)->'rows'->0->>'superseded' from opening),
  'true','same-day correction labels the old entry');
select throws_ok(format('select public.save_balance_group(gen_random_uuid(),%L,%L)',
  pg_temp.bundle(130000,pg_temp.new_asset('Unused',10),
    pg_temp.edit('Cash',0,'reference')||jsonb_build_object('reference_entry_id',r->'rows'->0->>'entry_id')),
  '2026-04-01'),'P0001','Saved balance changed','cannot reference a superseded entry') from opening;
select is((public.save_balance_group(gen_random_uuid(),pg_temp.bundle(130000,
  pg_temp.edit('New phone',30000),pg_temp.edit('Cash',100000)),'2026-04-01')->>'current_after')::bigint,
  130000::bigint,'partial disposal keeps both holdings open');
select is((public.save_balance_group(gen_random_uuid(),pg_temp.bundle(130000,
  pg_temp.edit('Cash',0),pg_temp.new_asset('A',40000),pg_temp.new_asset('B',60000)),
  '2026-04-01')->>'current_after')::bigint,130000::bigint,'split across two new accounts');
select is((select distinct cardinality(added_holding_ids) from public.ledger_daily_net_worth('2026-04-01')),
  2,'both new accounts are included in the comparison');

select public.save_savings_entry(gen_random_uuid(),'2026-04-01',
  (select holding_id from public.holding_positions('2026-04-01') where name='A'),'EUR','contribution',1000);
select throws_ok(format('select public.save_balance_group(gen_random_uuid(),%L,%L)',
  pg_temp.bundle(130000,pg_temp.edit('Cash',40000),pg_temp.edit('A',40000,'close')),
  '2026-04-01'),'P0001','Closure conflicts with savings activity','same-month savings reject a grouped closure');
select is((select amount from public.holding_positions('2026-04-01') where name='Cash'),0::bigint,
  'savings conflict rolls back the other change');
select public.save_budget('2026-04-01',0,gen_random_uuid(),'{"currency":"EUR"}',
  '[{"id":"70000000-0000-4000-8000-000000000003","category":"Rent","kind":"essentials","planned":10000}]');
select public.save_emergency_fund('2026-04-01','EUR',1,0,gen_random_uuid(),6,'plan',
  array(select category_id from finance.budget_lines),
  jsonb_build_array(jsonb_build_object('holding_id',holding_id,'amount',50000)))
  from public.holding_positions('2026-04-01') where name='B';
create temp table withdrawal as select pg_temp.bundle(130000,
  pg_temp.edit('Cash',20000),pg_temp.edit('B',40000)) payload;
select throws_ok(format('select public.save_balance_group(gen_random_uuid(),%L,%L)',payload,'2026-04-01'),
  'P0001','Reserve designation changed','unreviewed reserve exclusion is rejected') from withdrawal;
select is((public.save_balance_group(gen_random_uuid(),jsonb_set(payload,'{rows,1,reserve_excluded}','50000'),
  '2026-04-01')->>'current_after')::bigint,130000::bigint,'reviewed reserve exclusion can be saved') from withdrawal;
select is((select count(*) from public.balance_group_context('2026-04-01','EUR')),0::bigint,
  'reserve above the balance is no longer eligible');
select is((select count(*) from finance.emergency_portions),1::bigint,'designation is preserved');

-- Check a zero-net payoff, an unreported due portion, and a weight-only correction.
create temp table financed as select public.save_balance_group(gen_random_uuid(),pg_temp.bundle(130000,
  pg_temp.new_asset('Proceeds',12000000),
  jsonb_set(pg_temp.new_asset('Loan',10000000),'{item,category}','"long_term_debt"'),
  jsonb_set(pg_temp.new_asset('Ring',50000),'{item,category}','"gold"')),'2026-04-01') r;
select is((select due from public.holding_positions('2026-04-01') where name='Loan'),null::bigint,
  'missing due is not zero');
create temp table payoff as select pg_temp.bundle(2180000,
  pg_temp.edit('Proceeds',2000000),pg_temp.edit('Loan',0,'close'),
  jsonb_set(jsonb_set(pg_temp.edit('Ring',50000),'{item,confirmed_unchanged}','true'),
    '{item,weight_mg}','31103')) payload;
select throws_ok(format('select public.save_balance_group(gen_random_uuid(),%L,%L)',payload,'2026-04-01'),
  'P0001','Confirm gold weight value','weight change needs confirmation even with unchanged amount') from payoff;
select is((public.save_balance_group(gen_random_uuid(),jsonb_set(payload,'{rows,2,item,confirmed_weight}','true'),
  '2026-04-01')->>'current_after')::bigint,2180000::bigint,'paying off debt with cash preserves net worth') from payoff;
select is((select weight_mg from public.holding_positions('2026-04-01') where name='Ring'),31103::bigint,
  'group preserves the precise weight');
select ok((select is_closure and amount=0 from public.holding_positions('2026-04-01') where name='Loan'),
  'loan is explicitly closed at zero');
select * from finish();
rollback;
