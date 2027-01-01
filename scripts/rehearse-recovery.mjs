// Synthetic rehearsal only. Never dump or restore the developer's database.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'fish-synthetic-'));
const created = [];
const owner = randomUUID(),
  replacement = randomUUID();
const migrations = readdirSync('supabase/migrations')
  .filter((name) => name.endsWith('.sql'))
  .sort();
const docker = (args, input) =>
  execFileSync('docker', ['exec', '-i', 'supabase_db_fish', ...args], { input, encoding: 'utf8' });
function sql(db, query) {
  assert(created.includes(db));
  return docker(
    ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db],
    query,
  ).trim();
}
function create(id) {
  const name = 'fish_test_' + randomUUID().replaceAll('-', '');
  docker(['createdb', '-U', 'postgres', '-T', 'template0', name]);
  created.push(name);
  // Minimal Auth boundary. Actual sign-in and JWT handling run in verify-data-api.
  sql(
    name,
    `create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${id}');
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated,anon;`,
  );
  return name;
}
function migrate(db, files) {
  for (const file of files)
    sql(db, 'begin;\n' + readFileSync('supabase/migrations/' + file, 'utf8') + '\ncommit;');
}
function asUser(db, id, query) {
  return sql(db, `set role authenticated; set request.jwt.claim.sub='${id}'; ${query}`);
}
const snapshots =
  "select to_jsonb(r) - 'institution' - 'account_type' - 'bank_account_type' - 'investment_holding_type' - 'weight_mg' from public.review_history() r order by review_date,holding_id;";
const originalDetails =
  "select jsonb_build_object('review_id',review_id,'holding_id',holding_id,'institution',institution,'account_type',account_type) from finance.review_items order by review_id,holding_id;";
const fullSnapshots =
  'select to_jsonb(r) from public.review_history() r order by review_date,holding_id;';
const reports =
  fullSnapshots +
  `
 select to_jsonb(b) from public.get_budget('2026-01-01') b;
 select to_jsonb(s) from public.savings_activity('2026-01-01') s;
 select to_jsonb(f) from public.get_emergency_fund('EUR','UTC','2026-01-01') f;
 select to_jsonb(h) from public.expense_history('2026-02-01') h;`;
function counts(db, id) {
  const tables = sql(
    db,
    "select tablename from pg_tables where schemaname='finance' order by tablename;",
  ).split('\n');
  assert(tables.length >= 9);
  return Object.fromEntries(
    tables.map((table) => {
      assert.match(table, /^[a-z_]+$/);
      return [table, Number(asUser(db, id, 'select count(*) from finance.' + table + ';'))];
    }),
  );
}
// Map only owner_id in pg_dump COPY streams. Never replace user text or other UUIDs.
function remap(dump) {
  let column = -1;
  return dump
    .split('\n')
    .map((line) => {
      if (column < 0) {
        if (line.startsWith('COPY ')) {
          const columns = /^COPY finance\.[a-z_]+ \((.+)\) FROM stdin;$/.exec(line);
          assert(columns);
          column = columns[1].split(', ').indexOf('owner_id');
          assert(column >= 0);
        }
        return line;
      }
      if (line === '\\.') {
        column = -1;
        return line;
      }
      const fields = line.split('\t');
      assert.equal(fields[column], owner);
      fields[column] = replacement;
      return fields.join('\t');
    })
    .join('\n');
}

try {
  const source = create(owner);
  const annual = migrations.filter((name) => name < '20261220212141');
  migrate(source, annual);
  const query = (q) => asUser(source, owner, q);
  query(`select public.save_review('2025-01-01',gen_random_uuid(),
    '[{"name":"Synthetic bank","category":"bank","institution":"Example","account_type":"Current","currency":"EUR","amount":400000},
      {"name":"Wallet","category":"cash","currency":"DZD","amount":1200}]');
    select public.save_review('2026-01-01',gen_random_uuid(),jsonb_agg(
      jsonb_build_object('holding_id',holding_id,'entry_id',entry_id))) from public.review_balances('2026-01-01');`);
  const original = query(snapshots);
  assert.equal(original.split('\n').length, 4);
  const oldDetails = query(originalDetails);
  const beforeR4 = migrations.filter((name) => name < '20261223162000');
  migrate(source, beforeR4.slice(annual.length));
  const oldBankRequest = randomUUID();
  const oldBankSave = `select public.save_holding('${oldBankRequest}','{"name":"Old independent account","category":"bank","currency":"DZD","amount":120,"institution":"Example","account_type":"Unknown legacy label","valuation_date":"2026-01-01"}','2026-01-01');`;
  const oldBankOutcome = query(oldBankSave);
  const beforeR5 = migrations.filter((name) => name < '20261223170000');
  migrate(source, beforeR5.slice(beforeR4.length));
  const oldGoldSave = `select public.save_holding('${randomUUID()}','{"name":"Legacy gold","category":"gold","currency":"DZD","amount":1200,"valuation_date":"2026-01-01"}','2026-01-01');`;
  const oldGoldOutcome = query(oldGoldSave);
  migrate(source, migrations.slice(beforeR5.length));
  assert.equal(query(oldGoldSave), oldGoldOutcome);
  assert.equal(
    query(
      "select count(*) from public.holding_positions('2026-01-01') where name='Legacy gold' and weight_mg is null;",
    ),
    '1',
  );
  assert.equal(query(snapshots), original);
  assert.equal(query(originalDetails), oldDetails);
  assert.equal(query(oldBankSave), oldBankOutcome);
  assert.equal(
    query(
      "select account_type from public.holding_positions('2026-01-01') where name='Old independent account' and bank_account_type is null;",
    ),
    'Unknown legacy label',
  );
  const line = randomUUID();
  query(`select public.save_budget('2026-01-01',0,gen_random_uuid(),'{"currency":"EUR","received_pay":200000}',
   '[{"id":"${line}","kind":"essentials","category":"Rent","planned":100000}]');
   select public.save_budget_actuals('2026-01-01',1,gen_random_uuid(),'[{"id":"${line}","actual":0}]');
   select public.save_savings_entry(gen_random_uuid(),'2026-01-01',id,'EUR','contribution',20000,'Emergency')
     from finance.holdings where currency='EUR';
   select public.save_emergency_fund('2026-01-01','EUR',2,0,gen_random_uuid(),6,'plan',
     array(select category_id from finance.budget_lines),
     (select jsonb_agg(jsonb_build_object('holding_id',id,'amount',250000)) from finance.holdings where currency='EUR'));`);
  const holdingRequest = randomUUID();
  const cancelledRequest = randomUUID();
  const holdingPayload =
    '{"name":"Independent wallet","category":"cash","currency":"DZD","amount":500,"valuation_date":"2026-02-01"}';
  const holdingSave = `select public.save_holding('${holdingRequest}','${holdingPayload}','2026-02-01');`;
  const originalOutcome = query(holdingSave);
  const first = JSON.parse(originalOutcome);
  const updatePayload = JSON.stringify({
    holding_id: first.holding_id,
    expected_entry_id: first.entry_id,
    expected_date_entry_id: first.entry_id,
    valuation_date: '2026-02-01',
    amount: 750,
    due: null,
  });
  const holdingUpdate = `select public.save_holding('${randomUUID()}','${updatePayload}','2026-02-01');`;
  const updateOutcome = query(holdingUpdate);
  query(`select public.save_holding(gen_random_uuid(),
    '{"name":"Structured bank","category":"bank","currency":"DZD","amount":800,"institution":"Example","bank_account_type":"regulated_savings","valuation_date":"2026-02-01"}','2026-02-01');
    select public.save_holding(gen_random_uuid(),
    '{"name":"Investment account","category":"investment","currency":"EUR","amount":2000,"institution":"Broker","investment_holding_type":"account","valuation_date":"2026-02-01"}','2026-02-01');
    select public.save_savings_entry(gen_random_uuid(),'2026-02-01',id,'EUR','contribution',50,'Investment') from finance.holdings where name='Investment account';`);
  const gold = JSON.parse(
    query(
      `select public.save_holding(gen_random_uuid(),'{"name":"Dated gold","category":"gold","currency":"DZD","amount":2100,"weight_mg":31103,"valuation_date":"2026-01-01"}','2026-01-01');`,
    ),
  );
  const goldUpdate = (entry, datedEntry, date, amount, weight) =>
    query(
      `select public.save_holding(gen_random_uuid(),'${JSON.stringify({
        holding_id: gold.holding_id,
        expected_entry_id: entry,
        expected_date_entry_id: datedEntry,
        valuation_date: date,
        amount,
        weight_mg: weight,
        confirmed_weight: true,
      })}','2026-02-01');`,
    );
  const goldLater = JSON.parse(goldUpdate(gold.entry_id, gold.entry_id, '2026-02-01', 1600, 20000));
  goldUpdate(goldLater.entry_id, gold.entry_id, '2026-01-15', 1700, 25000);
  const goldHistory = `select weight_mg from public.balance_history('${gold.holding_id}');`;
  const goldExpected = query(goldHistory);
  assert.equal(goldExpected, '20000\n25000\n31103');
  query(`select public.cancel_holding_save('${cancelledRequest}');`);
  const relatedId = randomUUID();
  const cancelledGroup = randomUUID();
  const groupBaseline = Number(
    query("select finance.net_at_order('2026-02-01','DZD',9223372036854775807);"),
  );
  const intent = {
    currency: 'DZD',
    effective_date: '2026-02-01',
    preview_date: '2026-02-01',
    dated_before: groupBaseline,
    current_before: groupBaseline,
    note: 'Synthetic related balances',
    rows: [1000, 2000].map((amount, index) => ({
      client_id: randomUUID(),
      action: 'create',
      item: { name: 'Synthetic wallet ' + index, category: 'cash', currency: 'DZD', amount },
    })),
  };
  const groupSave = `select public.save_balance_group('${relatedId}','${JSON.stringify(intent)}','2026-02-01');`;
  const originalGroup = query(groupSave);
  const groupReport = `select public.get_balance_group('${relatedId}');`;
  const expectedGroup = query(groupReport);
  const cancelGroup = `select public.cancel_balance_group_save('${cancelledGroup}') is null;`;
  assert.equal(query(cancelGroup), 't');
  query(`select public.change_savings_entry(gen_random_uuid(),gen_random_uuid(),0,
    jsonb_build_object('month','2026-02-01','holding_id',id,'currency','EUR',
    'kind','contribution','amount',100),'2026-02-01')
    from finance.holdings where name='Investment account';`);
  const expected = query(reports);
  const dailyReport = "select to_jsonb(r) from public.daily_net_worth('2026-02-01') r;";
  const dailyExpected = query(dailyReport);
  const before = counts(source, owner);
  assert(Object.values(before).every((n) => n > 0));
  const key = join(directory, 'synthetic.key'),
    cert = join(directory, 'synthetic.crt'),
    archive = join(directory, 'finance.cms');
  const openssl = (args, input) =>
    execFileSync('openssl', args, { input, stdio: ['pipe', 'pipe', 'pipe'] });
  openssl([
    'req',
    '-x509',
    '-newkey',
    'rsa:3072',
    '-noenc',
    '-days',
    '1',
    '-subj',
    '/CN=Fish synthetic recovery',
    '-keyout',
    key,
    '-out',
    cert,
  ]);
  const dump = docker([
    'pg_dump',
    '-U',
    'postgres',
    '--no-owner',
    '--no-privileges',
    '--data-only',
    '--schema=finance',
    source,
  ]);
  openssl(
    ['cms', '-encrypt', '-binary', '-aes-256-gcm', '-outform', 'DER', '-out', archive, cert],
    dump,
  );
  const restored = create(replacement);
  migrate(restored, migrations);
  const plain = openssl([
    'cms',
    '-decrypt',
    '-binary',
    '-inform',
    'DER',
    '-in',
    archive,
    '-recip',
    cert,
    '-inkey',
    key,
  ]).toString();
  assert.equal(plain, dump);
  sql(restored, 'begin;\n' + remap(plain) + '\ncommit;');
  assert.deepEqual(counts(restored, replacement), before);
  assert.equal(asUser(restored, replacement, reports), expected);
  assert.equal(asUser(restored, replacement, dailyReport), dailyExpected);
  assert.equal(asUser(restored, replacement, goldHistory), goldExpected);
  assert.equal(asUser(restored, replacement, groupSave), originalGroup);
  assert.equal(asUser(restored, replacement, groupReport), expectedGroup);
  assert.equal(asUser(restored, replacement, cancelGroup), 't');
  assert.equal(asUser(restored, replacement, holdingSave), originalOutcome);
  assert.equal(asUser(restored, replacement, oldBankSave), oldBankOutcome);
  assert.equal(asUser(restored, replacement, holdingUpdate), updateOutcome);
  assert.equal(
    asUser(
      restored,
      replacement,
      `select public.cancel_holding_save('${cancelledRequest}') is null;`,
    ),
    't',
  );
  assert.equal(
    asUser(
      restored,
      replacement,
      `select count(*) from finance.holding_saves where request_id='${cancelledRequest}' and item is null;`,
    ),
    '1',
  );
  // The declarative schema must also be sufficient to restore the same data.
  const declared = create(replacement);
  for (const file of readdirSync('supabase/schemas')
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    sql(declared, 'begin;\n' + readFileSync('supabase/schemas/' + file, 'utf8') + '\ncommit;');
  }
  sql(declared, 'begin;\n' + remap(plain) + '\ncommit;');
  assert.deepEqual(counts(declared, replacement), before);
  assert.equal(asUser(declared, replacement, reports), expected);
  assert.equal(asUser(declared, replacement, dailyReport), dailyExpected);
  assert.equal(asUser(declared, replacement, goldHistory), goldExpected);
  assert.equal(asUser(declared, replacement, groupReport), expectedGroup);
  assert.equal(asUser(declared, replacement, holdingUpdate), updateOutcome);
  assert(Object.values(counts(restored, owner)).every((n) => n === 0));
  assert(Object.values(counts(restored, randomUUID())).every((n) => n === 0));
  asUser(
    restored,
    replacement,
    `select public.save_review('2026-02-01',gen_random_uuid(),jsonb_agg(
    jsonb_build_object('holding_id',holding_id,'amount',amount))) from public.review_balances('2026-02-01');`,
  );
  assert.equal(
    asUser(restored, replacement, snapshots).split('\n').length,
    original.split('\n').length + before.holdings,
  );
  console.log(
    'Upgrade, migration and declarative replay, encrypted restore, ownership remap, reports, isolation and post-restore write passed.',
    before,
  );
} finally {
  for (const db of created) docker(['dropdb', '-U', 'postgres', db]);
  rmSync(directory, { recursive: true, force: true });
}
