// This script is intentionally bound to the local Fish.app stack.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID as uuid } from 'node:crypto';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const config = parseEnv(
  execFileSync('node_modules/.bin/supabase', ['status', '-o', 'env'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
);
assert.equal(config.API_URL, 'http://127.0.0.1:54321');
const client = (key = config.PUBLISHABLE_KEY) =>
  createClient(config.API_URL, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
const admin = client(config.SECRET_KEY);
const anonymous = client();
const users = [];
async function login() {
  const credentials = { email: 'fish-test-' + uuid() + '@example.test', password: uuid() };
  const { data, error } = await admin.auth.admin.createUser({
    ...credentials,
    email_confirm: true,
  });
  if (error) throw error;
  users.push(data.user.id);
  const api = client();
  const session = await api.auth.signInWithPassword(credentials);
  if (session.error) throw session.error;
  return api;
}
async function rpc(api, name, args = {}) {
  const { data, error } = await api.rpc(name, args);
  if (error) throw new Error(name + ' failed: ' + error.message);
  return data;
}
try {
  const settings = await fetch(config.API_URL + '/auth/v1/settings', {
    headers: { apikey: config.PUBLISHABLE_KEY },
  });
  assert.equal((await settings.json()).disable_signup, true);
  const owner = await login(),
    other = await login();
  const month = '2026-02-01';
  const review = {
    p_date: month,
    p_request_id: uuid(),
    p_items: [{ category: 'cash', name: 'Test', currency: 'EUR', amount: 400000 }],
  };
  const reviewId = await rpc(owner, 'save_review', review);
  const [balance] = await rpc(owner, 'review_balances', { p_date: month });
  const id = balance.holding_id;
  const allocation = { id: uuid(), category: 'Rent', planned: 100000, kind: 'essentials' };
  const plan = {
    p_month: month,
    p_version: 0,
    p_request: uuid(),
    p_plan: { currency: 'EUR' },
    p_lines: [allocation],
  };
  await rpc(owner, 'save_budget', plan);
  const actuals = {
    p_month: month,
    p_version: 1,
    p_request: uuid(),
    p_changes: [{ id: allocation.id, actual: 0 }],
  };
  await rpc(owner, 'save_budget_actuals', actuals);
  const savings = {
    p_id: uuid(),
    p_month: month,
    p_kind: 'contribution',
    p_amount: 20000,
    p_currency: 'EUR',
    p_holding_id: id,
  };
  await rpc(owner, 'save_savings_entry', savings);
  const [saved] = await rpc(owner, 'get_budget', { p_month: month });
  const fund = {
    p_currency: 'EUR',
    p_month: month,
    p_version: 0,
    p_plan_version: 2,
    p_method: 'plan',
    p_request: uuid(),
    p_target_months: 6,
    p_categories: [saved.lines[0].category_id],
    p_portions: [{ holding_id: id, amount: 250000 }],
  };
  await rpc(owner, 'save_emergency_fund', fund);
  const reads = {
    review_balances: { p_date: month, p_review_id: reviewId },
    review_history: {},
    balance_history: { p_holding_id: id },
    get_budget: { p_month: month },
    savings_destinations: { p_month: month },
    savings_activity: { p_month: month },
    expense_history: { p_month: '2026-03-01' },
    get_emergency_fund: { p_currency: 'EUR', p_month: month },
  };
  const writes = {
    save_review: review,
    save_budget: plan,
    save_budget_actuals: actuals,
    save_savings_entry: savings,
    save_emergency_fund: fund,
  };
  const {
    data: { session },
  } = await owner.auth.getSession();
  const response = await fetch(config.API_URL + '/rest/v1/', {
    headers: { apikey: config.PUBLISHABLE_KEY, authorization: 'Bearer ' + session.access_token },
  });
  const spec = await response.json();
  assert.deepEqual(
    Object.keys(spec.paths)
      .filter((path) => path.startsWith('/rpc/'))
      .sort(),
    Object.keys({ ...reads, ...writes })
      .map((name) => '/rpc/' + name)
      .sort(),
  );
  for (const [name, args] of Object.entries({ ...reads, ...writes })) {
    const { error } = await anonymous.rpc(name, args);
    assert.equal(error?.code, '42501', 'Anonymous grant: ' + name);
  }
  for (const [name, args] of Object.entries(reads)) {
    const rows = await rpc(owner, name, args);
    assert.equal(rows.length, 1, name);
    const foreign = await rpc(other, name, args);
    if (name === 'get_emergency_fund') {
      assert.equal(rows[0].holdings[0].reserved, 250000);
      assert.deepEqual(foreign[0].holdings, []);
      assert.equal(foreign[0].version, 0);
    } else assert.deepEqual(foreign, [], name);
  }
  const { error: direct } = await other.schema('finance').from('holdings').select('id');
  assert.equal(direct?.code, 'PGRST106');
  await rpc(other, 'save_budget', { ...plan, p_lines: [{ ...allocation, id: uuid() }] });
  const [own] = await rpc(other, 'get_budget', { p_month: month });
  const attempts = [
    ['save_review', { ...review, p_items: [{ holding_id: id, amount: 1 }] }],
    ['save_budget', { ...plan, p_request: uuid(), p_version: 1 }],
    ['save_budget_actuals', actuals],
    ['save_savings_entry', savings],
    [
      'save_emergency_fund',
      { ...fund, p_plan_version: 1, p_categories: [own.lines[0].category_id] },
    ],
    ['save_emergency_fund', { ...fund, p_plan_version: 1, p_portions: [] }],
  ];
  for (const [name, args] of attempts) {
    const { error } = await other.rpc(name, args);
    assert.ok(
      error && ['P0001', 'P0002', '23505'].includes(error.code),
      name + ' did not reject the foreign reference as expected',
    );
  }
  assert.deepEqual((await rpc(owner, 'get_budget', reads.get_budget))[0], saved);
  assert.equal((await rpc(owner, 'review_history'))[0].amount, 400000);
  assert.equal((await rpc(owner, 'savings_activity', reads.savings_activity)).length, 1);
  assert.equal((await rpc(owner, 'get_emergency_fund', reads.get_emergency_fund))[0].version, 1);
  await owner.auth.signOut();
  assert.equal((await owner.rpc('review_history')).error?.code, '42501');
  console.log(
    'Local sign-up settings, private schema, all 13 RPCs, cross-owner references and sign-out passed.',
  );
} finally {
  for (const id of users) {
    assert.match(id, /^[a-f0-9-]{36}$/);
    const tables = [
      'emergency_portions',
      'emergency_funds',
      'savings_entries',
      'budget_lines',
      'monthly_budgets',
      'review_items',
      'balance_entries',
      'reviews',
      'holdings',
    ];
    const cleanup = tables
      .map((name) => 'delete from finance.' + name + " where owner_id='" + id + "';")
      .join('\n');
    execFileSync(
      'docker',
      [
        'exec',
        '-i',
        'supabase_db_fish',
        'psql',
        '-X',
        '-U',
        'postgres',
        '-v',
        'ON_ERROR_STOP=1',
        '-1',
        '-f',
        '-',
      ],
      { input: cleanup },
    );
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) throw error;
  }
}
