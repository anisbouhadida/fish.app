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
  const holding = {
    p_today: month,
    p_request_id: uuid(),
    p_item: {
      name: 'Wallet DZD',
      category: 'cash',
      currency: 'DZD',
      amount: 0,
      valuation_date: month,
    },
  };
  const outcome = await rpc(owner, 'save_holding', holding);
  assert.deepEqual(await rpc(owner, 'save_holding', holding), outcome);
  assert.deepEqual(
    await rpc(owner, 'cancel_holding_save', { p_request_id: holding.p_request_id }),
    outcome,
  );
  assert.equal(
    await rpc(other, 'cancel_holding_save', { p_request_id: holding.p_request_id }),
    null,
  );
  const cancelled = { ...holding, p_request_id: uuid() };
  assert.equal(
    await rpc(owner, 'cancel_holding_save', { p_request_id: cancelled.p_request_id }),
    null,
  );
  assert.equal(
    (await owner.rpc('save_holding', cancelled)).error?.message,
    'Holding save cancelled',
  );
  const reads = {
    daily_net_worth: { p_today: month },
    holding_positions: { p_date: month },
    review_balances: { p_date: month, p_review_id: reviewId },
    review_history: {},
    balance_history: { p_holding_id: id },
    ledger_balance_history: { p_holding_id: id },
    ledger_daily_net_worth: { p_today: month },
    balance_group_context: { p_today: month, p_currency: 'EUR' },
    get_budget: { p_month: month },
    savings_destinations: { p_month: month },
    savings_activity: { p_month: month },
    savings_accounts: { p_month: month, p_today: month },
    savings_ledger: {},
    expense_history: { p_month: '2026-03-01' },
    get_emergency_fund: { p_currency: 'EUR', p_month: month },
  };
  const groupId = uuid();
  const groupArgs = {
    p_request_id: groupId,
    p_today: month,
    p_group: {
      currency: 'DZD',
      effective_date: month,
      preview_date: month,
      current_before: outcome.resulting_net,
      dated_before: outcome.resulting_net,
      rows: [1000, 2000].map((amount, index) => ({
        client_id: uuid(),
        action: 'create',
        item: { name: 'Group cash ' + index, category: 'cash', currency: 'DZD', amount },
      })),
    },
  };
  const contribution = {
    p_request_id: uuid(),
    p_id: uuid(),
    p_version: 0,
    p_today: month,
    p_entry: { month, holding_id: id, currency: 'EUR', kind: 'contribution', amount: 2500 },
  };
  const writes = {
    change_savings_entry: contribution,
    save_balance_group: groupArgs,
    cancel_balance_group_save: { p_request_id: groupId },
    get_balance_group: { p_group_id: groupId },
    save_holding: holding,
    cancel_holding_save: { p_request_id: holding.p_request_id },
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
    assert.equal(
      rows.length,
      ['savings_destinations', 'savings_accounts', 'holding_positions'].includes(name) ? 2 : 1,
      name,
    );
    const foreign = await rpc(other, name, args);
    if (name === 'get_emergency_fund') {
      assert.equal(rows[0].holdings[0].reserved, 250000);
      assert.deepEqual(foreign[0].holdings, []);
      assert.equal(foreign[0].version, 0);
    } else assert.deepEqual(foreign, [], name);
  }
  const grouped = await Promise.all([
    rpc(owner, 'save_balance_group', groupArgs),
    rpc(owner, 'save_balance_group', groupArgs),
  ]);
  assert.deepEqual(grouped[0], grouped[1]);
  assert.equal(grouped[0].current_after, 3000);
  assert.deepEqual(
    await rpc(owner, 'cancel_balance_group_save', { p_request_id: groupId }),
    grouped[0],
  );
  assert.equal(await rpc(other, 'get_balance_group', { p_group_id: groupId }), null);
  const groupReceipt = await rpc(owner, 'get_balance_group', { p_group_id: groupId });
  assert.equal(groupReceipt.rows.length, 2);
  assert.deepEqual(
    (await rpc(owner, 'ledger_daily_net_worth', { p_today: month }))
      .filter((row) => row.currency === 'DZD')[0]
      .added_holding_ids.sort(),
    groupReceipt.rows.map((row) => row.holding_id).sort(),
  );
  const { error: direct } = await other.schema('finance').from('holdings').select('id');
  assert.equal(direct?.code, 'PGRST106');
  await rpc(other, 'save_budget', { ...plan, p_lines: [{ ...allocation, id: uuid() }] });
  const [own] = await rpc(other, 'get_budget', { p_month: month });
  const attempts = [
    [
      'save_holding',
      {
        ...holding,
        p_request_id: uuid(),
        p_item: {
          holding_id: outcome.holding_id,
          expected_entry_id: outcome.entry_id,
          expected_date_entry_id: outcome.entry_id,
          valuation_date: month,
          amount: 10,
        },
      },
    ],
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
  const structuredBank = {
    p_today: month,
    p_request_id: uuid(),
    p_item: {
      name: 'Checking',
      category: 'bank',
      currency: 'EUR',
      amount: 120000,
      valuation_date: month,
      institution: 'Example Bank',
      bank_account_type: 'checking',
    },
  };
  const bankOutcome = await rpc(owner, 'save_holding', structuredBank);
  const account = {
    p_today: month,
    p_request_id: uuid(),
    p_item: {
      name: 'Portfolio',
      category: 'investment',
      currency: 'EUR',
      amount: 500000,
      valuation_date: month,
      institution: 'Example Broker',
      investment_holding_type: 'account',
    },
  };
  const accountOutcome = await rpc(owner, 'save_holding', account);
  assert.deepEqual(await rpc(owner, 'save_holding', account), accountOutcome);
  assert.equal(
    (
      await owner.rpc('save_holding', {
        ...structuredBank,
        p_request_id: uuid(),
        p_item: { ...structuredBank.p_item, bank_account_type: 'investment_account' },
      })
    ).error?.message,
    'Invalid bank account details',
  );
  const classified = await rpc(owner, 'holding_positions', { p_date: month });
  const bankPosition = classified.find((row) => row.holding_id === bankOutcome.holding_id);
  assert.equal(bankPosition.bank_account_type, 'checking');
  assert.equal(bankPosition.account_type, 'Checking account (current account)');
  const accountPosition = classified.find((row) => row.holding_id === accountOutcome.holding_id);
  assert.equal(accountPosition.investment_holding_type, 'account');
  assert.equal(accountPosition.institution, 'Example Broker');
  assert.equal(
    (await rpc(owner, 'savings_destinations', { p_month: month })).find(
      (row) => row.holding_id === accountOutcome.holding_id,
    ).investment_holding_type,
    'account',
  );
  const reserve = (await rpc(owner, 'get_emergency_fund', reads.get_emergency_fund))[0].holdings;
  assert.ok(reserve.some((row) => row.holding_id === bankOutcome.holding_id));
  assert.ok(!reserve.some((row) => row.holding_id === accountOutcome.holding_id));
  assert.equal(
    (
      await owner.rpc('save_emergency_fund', {
        ...fund,
        p_version: 1,
        p_request: uuid(),
        p_portions: [{ holding_id: accountOutcome.holding_id, amount: 100 }],
      })
    ).error?.message,
    'Invalid reserve portion',
  );
  await rpc(owner, 'save_savings_entry', {
    ...savings,
    p_id: uuid(),
    p_holding_id: accountOutcome.holding_id,
    p_amount: 500,
  });
  const investmentActivity = (await rpc(owner, 'savings_activity', reads.savings_activity)).find(
    (row) => row.holding_id === accountOutcome.holding_id,
  );
  assert.equal(investmentActivity.investment_holding_type, 'account');
  assert.equal(
    (await rpc(owner, 'balance_history', { p_holding_id: accountOutcome.holding_id })).length,
    1,
  );
  const gold = {
    p_request_id: uuid(),
    p_today: month,
    p_item: {
      name: 'Dated gold',
      category: 'gold',
      currency: 'EUR',
      amount: 210000,
      weight_mg: 31103,
      valuation_date: month,
    },
  };
  const goldCreated = await rpc(owner, 'save_holding', gold);
  const goldUpdate = {
    p_request_id: uuid(),
    p_today: month,
    p_item: {
      holding_id: goldCreated.holding_id,
      expected_entry_id: goldCreated.entry_id,
      expected_date_entry_id: goldCreated.entry_id,
      valuation_date: month,
      amount: 160000,
      weight_mg: 20000,
      confirmed_weight: true,
    },
  };
  const goldUpdated = await rpc(owner, 'save_holding', goldUpdate);
  assert.deepEqual(await rpc(owner, 'save_holding', goldUpdate), goldUpdated);
  assert.equal(
    (await rpc(owner, 'holding_positions', { p_date: month })).find(
      (row) => row.holding_id === goldCreated.holding_id,
    ).weight_mg,
    20000,
  );
  assert.deepEqual(
    (await rpc(owner, 'balance_history', { p_holding_id: goldCreated.holding_id })).map(
      (row) => row.weight_mg,
    ),
    [20000, 31103],
  );
  assert.deepEqual(
    await rpc(other, 'balance_history', { p_holding_id: goldCreated.holding_id }),
    [],
  );
  assert.deepEqual(await rpc(other, 'holding_positions', { p_date: month }), []);
  assert.deepEqual(await rpc(other, 'savings_destinations', { p_month: month }), []);
  // A cancel racing a new request must resolve to the same outcome as its replay.
  const race = {
    ...groupArgs,
    p_request_id: uuid(),
    p_group: {
      ...groupArgs.p_group,
      current_before: 3000,
      dated_before: 3000,
    },
  };
  const [write, cancellation] = await Promise.all([
    owner.rpc('save_balance_group', race),
    rpc(owner, 'cancel_balance_group_save', { p_request_id: race.p_request_id }),
  ]);
  if (cancellation) {
    assert.ifError(write.error);
    assert.deepEqual(write.data, cancellation);
    assert.deepEqual(await rpc(owner, 'save_balance_group', race), cancellation);
  } else {
    assert.equal(write.error?.message, 'Balance group cancelled');
    assert.equal(
      (await owner.rpc('save_balance_group', race)).error?.message,
      'Balance group cancelled',
    );
  }

  // Competing single and grouped changes share the same starting version.
  const before = cancellation?.current_after ?? 3000;
  const edit = {
    holding_id: outcome.holding_id,
    expected_entry_id: outcome.entry_id,
    expected_date_entry_id: outcome.entry_id,
    amount: 100,
  };
  const concurrent = {
    ...groupArgs,
    p_request_id: uuid(),
    p_group: {
      ...groupArgs.p_group,
      current_before: before,
      dated_before: before,
      rows: [groupArgs.p_group.rows[0], { client_id: uuid(), action: 'update', item: edit }],
    },
  };
  const [single, group] = await Promise.all([
    owner.rpc('save_holding', {
      p_today: month,
      p_request_id: uuid(),
      p_item: { ...edit, valuation_date: month },
    }),
    owner.rpc('save_balance_group', concurrent),
  ]);
  assert.equal([single, group].filter((result) => !result.error).length, 1);
  assert.match((single.error ?? group.error).message, /^(Holding balance|Balance group) changed$/);
  assert.equal(
    (await rpc(owner, 'ledger_balance_history', { p_holding_id: outcome.holding_id })).length,
    2,
  );
  const finalDzd = (await rpc(owner, 'holding_positions', { p_date: month }))
    .filter((row) => row.currency === 'DZD')
    .reduce((sum, row) => sum + row.amount, 0);
  assert.equal(finalDzd, before + (group.error ? 100 : 1100));

  const change = (args) => rpc(owner, 'change_savings_entry', args);
  const snapshot = async () =>
    (await rpc(owner, 'savings_accounts', reads.savings_accounts))
      .filter((row) => [id, bankOutcome.holding_id].includes(row.holding_id))
      .sort((a, b) => a.holding_id.localeCompare(b.holding_id));
  const baseline = await snapshot();
  const preview = await change({ ...contribution, p_preview: true });
  assert.deepEqual(await snapshot(), baseline);
  assert.deepEqual(await change(contribution), preview);
  assert.deepEqual(await change(contribution), preview);
  assert.equal(preview.budgets[0].after - preview.budgets[0].before, 2500);
  assert.equal(preview.balances[0].after - preview.balances[0].before, 2500);
  const transfer = {
    ...contribution,
    p_request_id: uuid(),
    p_version: 1,
    p_entry: { ...contribution.p_entry, kind: 'transfer', source_id: bankOutcome.holding_id },
  };
  assert.ok((await other.rpc('change_savings_entry', transfer)).error);
  const updated = await change(transfer);
  assert.equal(updated.budgets[0].after, preview.budgets[0].before);
  const moved = await snapshot();
  assert.equal(moved.length, 2);
  for (const [index, account] of moved.entries())
    assert.equal(account.amount - baseline[index].amount, account.holding_id === id ? 2500 : -2500);
  assert.ok((await owner.rpc('change_savings_entry', { ...transfer, p_request_id: uuid() })).error);
  await change({ ...transfer, p_request_id: uuid(), p_version: 2, p_entry: {} });
  assert.deepEqual(await snapshot(), baseline);
  assert.ok(!(await rpc(owner, 'savings_ledger')).some((row) => row.id === contribution.p_id));
  await owner.auth.signOut();
  assert.equal((await owner.rpc('review_history')).error?.code, '42501');
  console.log(
    'Local sign-up settings, private schema, all ledger and budget RPCs, cross-owner references and sign-out passed.',
  );
} finally {
  for (const id of users) {
    assert.match(id, /^[a-f0-9-]{36}$/);
    const tables = [
      'emergency_portions',
      'emergency_funds',
      'savings_receipts',
      'savings_entries',
      'budget_lines',
      'monthly_budgets',
      'review_items',
      'balance_group_items',
      'balance_groups',
      'holding_saves',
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
