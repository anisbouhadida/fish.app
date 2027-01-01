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

const users = [];
async function login(credentials) {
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

import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.FISH_PLAYWRIGHT_MODULE ?? 'playwright-core');
const server = createServer((req, res) => {
  const filename = new URL(req.url, 'http://localhost').pathname.slice(1);
  const asset = /^[\w-]+\.(?:js|css|svg|jpg|webp)$/.test(filename) ? filename : 'index.html';
  const mime = {
    js: 'text/javascript',
    css: 'text/css',
    svg: 'image/svg+xml',
    jpg: 'image/jpeg',
    webp: 'image/webp',
    html: 'text/html',
  };
  try {
    const contents = readFileSync('dist/fish-app/browser/' + asset);
    res.writeHead(200, { 'Content-Type': mime[asset.split('.').pop()] });
    res.end(contents);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
let browser;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const credentials = { email: 'fish-test-' + uuid() + '@example.test', password: uuid() };
  const owner = await login(credentials);
  const date = new Date();
  const month = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-01';
  await rpc(owner, 'save_review', {
    p_date: month,
    p_request_id: uuid(),
    p_items: [
      { category: 'cash', name: 'Reserve', currency: 'EUR', amount: 100000 },
      { category: 'cash', name: 'Wallet', currency: 'EUR', amount: 50000 },
    ],
  });
  const lines = [
    { id: uuid(), category: 'Rent', planned: 100000, kind: 'essentials' },
    { id: uuid(), category: 'Groceries', planned: 36000, kind: 'essentials' },
    { id: uuid(), category: 'Savings', planned: 40000, kind: 'savings' },
  ];
  await rpc(owner, 'save_budget', {
    p_month: month,
    p_version: 0,
    p_request: uuid(),
    p_plan: { currency: 'EUR', received_pay: 310000 },
    p_lines: lines,
  });
  await rpc(owner, 'save_budget_actuals', {
    p_month: month,
    p_version: 1,
    p_request: uuid(),
    p_changes: [{ id: lines[1].id, actual: 50000 }],
  });
  browser = process.env.FISH_WEBKIT
    ? await webkit.launch()
    : await chromium.launch({ executablePath: process.env.FISH_CHROMIUM });
  const page = await browser.newPage({
    viewport: { width: 1178, height: 854 },
    reducedMotion: 'reduce',
  });
  const issues = [];
  await page.route('**/*', (route) =>
    [origin, config.API_URL].includes(new URL(route.request().url()).origin)
      ? route.continue()
      : route.abort(),
  );
  page.on('pageerror', (e) => issues.push(e.message));
  page.setDefaultTimeout(6000);
  const first = (s) => page.locator(s).first();
  const click = async (s) => {
    await first(s).click();
    await page.waitForTimeout(180);
  };
  const go = async (name) => {
    await page.getByRole('link', { name, exact: true }).first().click();
    await page.waitForTimeout(250);
  };
  const check = async (s, value) => {
    await page.locator(s).filter({ hasText: value }).first().waitFor();
  };
  async function audit(name) {
    if (!process.env.FISH_AXE_PATH) return;
    if (!(await page.evaluate(() => !!window.axe)))
      await page.addScriptTag({ path: process.env.FISH_AXE_PATH });
    for (const width of [1178, 390, 320]) {
      await page.setViewportSize({ width, height: 854 });
      await page.waitForTimeout(100);
      const problems = await page.evaluate(async () => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        axe: (await window.axe.run()).violations.map((v) => [
          v.id,
          v.nodes[0].target,
          v.nodes[0].failureSummary.slice(0, 145),
        ]),
      }));
      if (problems.overflow || problems.axe.length) issues.push([name, width, problems]);
      if (process.env.FISH_SHOTS && width !== 320)
        await page.screenshot({ path: process.env.FISH_SHOTS + '/' + name + '-' + width + '.png' });
    }
    await page.setViewportSize({ width: 1178, height: 854 });
    console.log(name, 'checked');
  }
  try {
    await page.goto(origin);
    await page.getByLabel('Email').fill(credentials.email);
    await page.getByLabel('Password', { exact: true }).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await check('.pair', '1,500.00');
    await audit('overview');
    await page.getByRole('button', { name: 'DZD', exact: true }).click();
    await go('Savings');
    await check('.saveunits [aria-pressed=true]', 'DZD');
    await go('Net worth');
    await check('.currency [aria-current=true]', 'DZD');
    await go('Overview');
    await check('[aria-pressed=true]', 'DZD');
    await page.getByRole('button', { name: 'EUR', exact: true }).click();
    await go('Budget');
    await check('.budgetHero', '1,340.00');
    await check('.splitChart', '56.8% of available pay');
    await check('.categoryList', 'Share of allocated money');
    await audit('plan');
    await click('.budgetHero button');
    await audit('editor');
    await first('[name=planned]').waitFor();
    await page.locator('[name=planned]').nth(1).fill('500');
    await click('.plan-editor [type=submit]');
    await check('.budgetHero', '1,200.00');
    await go('View actuals');
    await check('.actualHero', '500.00');
    await audit('actuals');
    await go('Savings');
    await check('.monthFigure', 'No contributions recorded');
    assert.equal(await page.locator('.monthFigure progress, .planNumbers b').count(), 0);
    await check('.emptyHistory', 'Record a contribution');
    assert.equal(await page.locator('app-savings-history button').count(), 0);
    await audit('unreported');
    const accounts = async () =>
      (
        await rpc(owner, 'savings_accounts', {
          p_month: month,
          p_today: month.slice(0, 8) + String(date.getDate()).padStart(2, '0'),
        })
      ).map((row) => row.amount);
    const open = async () => {
      await click('.recordMain');
      await first('.recording [name=amount]').waitFor();
    };
    const enter = async (kind, amount) => {
      await open();
      await click('.recording .kindChoice label:nth-child(' + kind + ') input');
      await first('.recording [name=amount]').fill(amount);
      if (kind === 4) await first('[name=source]').selectOption({ index: 1 });
      await first('.recording [name=destination]').selectOption({ index: kind === 4 ? 2 : 1 });
      if (kind === 4) await audit('transfer');
      await click('.recording button[type=submit]');
      await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    };
    await enter(1, '200');
    await check('.planNumbers', '200.00 below plan');
    await enter(2, '50');
    await enter(3, '5');
    await enter(4, '100');
    assert.deepEqual(await accounts(), [105500, 60000]);
    await check('.savingsHero .major', '150.00');
    const chartStop = page.locator('.plotArea button[tabindex="0"]');
    assert.equal(await chartStop.count(), 1);
    await chartStop.press('ArrowRight');
    await page.locator('.plotArea button:nth-of-type(2)[tabindex="0"]:focus').waitFor();
    assert.equal(await chartStop.count(), 1);
    await chartStop.press('Escape');
    await audit('savings');
    await click('.movements .editMovement');
    await first('[name=correctAmount]').fill('125');
    await check('.correction .entryImpact', '625.00');
    await audit('edit');
    await click('.correction .entryButtons [type=submit]');
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    assert.deepEqual(await accounts(), [103000, 62500]);
    await click('.movements .editMovement');
    await click('.deleteEntry');
    await check('.correction .entryImpact', '1,155.00');
    await click('.correction .entryButtons [type=submit]');
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    assert.deepEqual(await accounts(), [115500, 50000]);
    await go('Overview');
    await check('.pair', '1,655.00');
    await check('.savedmonth + .sum', '200.00');
    await check('.pair', 'since last update');
    const lastUpdate = await first('.pair p:has(strong)').innerText();
    await audit('overview-funded');
    await go('Budget');
    await check('.actualSavings', '200.00');
    await go('Net worth');
    await check('main', '1,655.00');
    await check('.trend .current', 'since last update');
    assert.equal(await first('.trend .current p:has(strong)').innerText(), lastUpdate);
    await audit('worth');
    await go('Manage balances');
    await check('main', '1,155.00');
    await audit('balances');
    await page.goto(origin + '/settings');
    await check('main', 'Monthly budget');
    await audit('settings');
    const language = page.locator('#language');
    const numberFormat = await page.locator('#number-format').inputValue();
    assert.equal(await language.inputValue(), 'en');
    // Hold the save until navigation has been attempted, even on a fast local stack.
    const save = Promise.withResolvers();
    await page.route(config.API_URL + '/auth/v1/user*', async (route) => {
      if (route.request().method() === 'PUT') await save.promise;
      await route.continue();
    });
    try {
      await language.selectOption('fr');
      await go('Profile');
      assert.equal(new URL(page.url()).pathname, '/settings');
      assert.equal(await language.isDisabled(), true);
    } finally {
      save.resolve();
    }
    await page.locator('html[lang="fr"] #language').waitFor();
    assert.equal(await page.title(), 'Paramètres · Fish.app');
    assert.equal(await page.locator('#number-format').inputValue(), numberFormat);
    await audit('settings-fr');
    const { data, error } = await owner.auth.getUser();
    if (error) throw error;
    assert.equal(data.user.user_metadata.fish_language, 'fr');
    // Verify the saved account preference without the current tab's language hint.
    await page.evaluate(() => sessionStorage.removeItem('fish:language'));
    await page.reload();
    await page.locator('html[lang="fr"] #language').waitFor();
    assert.equal(await language.inputValue(), 'fr');
    await language.selectOption('en');
    await page.locator('html[lang="en"] #language').waitFor();
    assert.equal(await page.title(), 'Settings · Fish.app');

    await click('header .trigger');
    await click('header .logout');
    const newcomer = { email: 'fish-test-' + uuid() + '@example.test', password: uuid() };
    await login({ ...newcomer, user_metadata: { fish_language: 'fr' } });
    await page.getByLabel('Email').fill(newcomer.email);
    await page.getByLabel('Password', { exact: true }).fill(newcomer.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await check(
      'html[lang="fr"] .welcome',
      'Ajoutez un compte ou une dette pour voir votre premier total.',
    );
    await audit('overview-empty-fr');
  } catch (e) {
    console.log((await page.locator('main').innerText()).slice(-530));
    throw e;
  } finally {
    if (issues.length) console.log(JSON.stringify(issues).slice(0, 1900));
  }
  assert.equal(issues.length, 0);
  console.log('Authenticated plan, actuals, savings and balances verified.');
} finally {
  server.close();
  await browser?.close();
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
