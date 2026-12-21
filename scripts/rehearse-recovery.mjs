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
  'select to_jsonb(r) from public.review_history() r order by review_date,holding_id;';
const reports =
  snapshots +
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
  migrate(source, migrations.slice(annual.length));
  assert.equal(query(snapshots), original);
  const line = randomUUID();
  query(`select public.save_budget('2026-01-01',0,gen_random_uuid(),'{"currency":"EUR","received_pay":200000}',
   '[{"id":"${line}","kind":"essentials","category":"Rent","planned":100000}]');
   select public.save_budget_actuals('2026-01-01',1,gen_random_uuid(),'[{"id":"${line}","actual":0}]');
   select public.save_savings_entry(gen_random_uuid(),'2026-01-01',id,'EUR','contribution',20000,'Emergency')
     from finance.holdings where currency='EUR';
   select public.save_emergency_fund('2026-01-01','EUR',2,0,gen_random_uuid(),6,'plan',
     array(select category_id from finance.budget_lines),
     (select jsonb_agg(jsonb_build_object('holding_id',id,'amount',250000)) from finance.holdings where currency='EUR'));`);
  const expected = query(reports);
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
  assert(Object.values(counts(restored, owner)).every((n) => n === 0));
  assert(Object.values(counts(restored, randomUUID())).every((n) => n === 0));
  asUser(
    restored,
    replacement,
    `select public.save_review('2026-02-01',gen_random_uuid(),jsonb_agg(
    jsonb_build_object('holding_id',holding_id,'amount',amount))) from public.review_balances('2026-02-01');`,
  );
  assert.equal(asUser(restored, replacement, snapshots).split('\n').length, 6);
  console.log(
    'Upgrade, clean replay, encrypted restore, ownership remap, reports, isolation and post-restore write passed.',
    before,
  );
} finally {
  for (const db of created) docker(['dropdb', '-U', 'postgres', db]);
  rmSync(directory, { recursive: true, force: true });
}
