// Run against the local app with Playwright's Chrome and WebKit installed.
// FISH_PLAYWRIGHT_MODULE can point to an external playwright-core installation.
import assert from 'node:assert/strict';
import { prepareSale, verifySale } from './verify-related-balances.mjs';
import { execFileSync } from 'node:child_process';
import { randomUUID as uuid } from 'node:crypto';
import { createRequire } from 'node:module';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.FISH_PLAYWRIGHT_MODULE ?? 'playwright-core');
const app = new URL(process.env.FISH_REVIEW_URL ?? 'http://127.0.0.1:4200');
assert.equal(app.protocol, 'http:');
assert.equal(app.hostname, '127.0.0.1');
const config = parseEnv(
  execFileSync('node_modules/.bin/supabase', ['status', '-o', 'env'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
);
assert.equal(config.API_URL, 'http://127.0.0.1:54321');
const admin = createClient(config.API_URL, config.SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function verify(engine, scenario) {
  const credentials = { email: 'fish-test-' + uuid() + '@example.test', password: uuid() };
  const { data, error } = await admin.auth.admin.createUser({
    ...credentials,
    email_confirm: true,
  });
  if (error) throw error;
  const id = data.user.id;
  assert.match(id, /^[0-9a-f-]{36}$/);
  let browser;
  try {
    browser =
      engine === 'chrome' ? await chromium.launch({ channel: 'chrome' }) : await webkit.launch();
    const context = await browser.newContext({ hasTouch: true, reducedMotion: 'reduce' });
    // Prevent this synthetic journey from reaching a hosted service.
    await context.route('**/*', (route) => {
      const origin = new URL(route.request().url()).origin;
      return [app.origin, config.API_URL].includes(origin) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const issues = [];
    async function audit(state) {
      if (!process.env.FISH_AXE_PATH) return;
      await page.addScriptTag({ path: process.env.FISH_AXE_PATH });
      const violations = await page.evaluate(async () =>
        (await globalThis.axe.run()).violations.map((issue) => [
          issue.id,
          issue.nodes.map((node) => node.target),
        ]),
      );
      assert.deepEqual(violations, [], state);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        state,
      );
    }
    const writes = [];
    page.on('pageerror', (error) => issues.push(error.message));
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        /\/rpc\/(save_holding|cancel_holding_save)$/.test(request.url())
      )
        writes.push(request.url());
    });
    let sale;
    if (scenario) {
      const client = createClient(config.API_URL, config.PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const login = await client.auth.signInWithPassword(credentials);
      assert.ifError(login.error);
      sale = await prepareSale(client, page, scenario);
    }
    await page.goto(app.href);
    await page.getByLabel('Email').fill(credentials.email);
    await page.getByLabel('Password', { exact: true }).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('link', { name: 'Net worth', exact: true }).click();

    if (sale) {
      await page.getByRole('link', { name: 'Manage balances', exact: true }).click();
      await verifySale(page, sale, audit);
      assert.deepEqual(issues, []);
      console.log(engine, 'related balances', scenario, 'passed');
      return;
    }

    const add = page.locator('#pick-cash, #asset .add');
    const create = page.locator('app-new-holding');
    const update = page.locator('app-update-holding');
    const field = (editor, name) => editor.locator('[name=' + name + ']');
    const cancel = (editor) => editor.getByRole('button', { name: 'Cancel', exact: true });
    const save = (editor) => editor.locator('.actions button:last-child');

    async function press(button, releaseAway = false) {
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      assert.ok(box);
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.waitForTimeout(110);
      const pressed = await button.boundingBox();
      assert.equal(Math.round(pressed.y), Math.round(box.y), 'Action moved during press');
      if (releaseAway) await page.mouse.move(x - 160, y - 120);
      await page.mouse.up();
      await page.waitForTimeout(250);
    }

    async function cancelCheck(editor, trigger) {
      const count = writes.length;
      await press(cancel(editor), true);
      assert.equal(await editor.count(), 1, 'Release outside cancelled the editor');
      await press(cancel(editor));
      await editor.waitFor({ state: 'detached' });
      assert.equal(writes.length, count);
      assert.ok(await trigger.evaluate((el) => el === document.activeElement));
    }

    async function invalidSave(editor, name) {
      const count = writes.length;
      await press(save(editor));
      assert.equal(writes.length, count);
      assert.ok(await field(editor, name).evaluate((el) => el === document.activeElement));
      assert.equal(await field(editor, name).getAttribute('aria-invalid'), 'true');
    }

    for (const width of [1440, 768, 375, 320]) {
      await page.setViewportSize({ width, height: 1200 });
      await add.click();
      await field(create, 'name').focus();
      await cancelCheck(create, add);

      await add.click();
      await field(create, 'name').fill('Invalid');
      await field(create, 'amount').fill('wrong');
      await invalidSave(create, 'amount');
      await cancel(create).click();

      if (width === 1440) {
        await add.click();
        await field(create, 'name').fill('Wallet');
        await field(create, 'amount').fill('1000');
        await save(create).click();
        await create.waitFor({ state: 'detached' });
        await page.locator('.trend .receipt-amount').filter({ hasText: '1,000.00' }).waitFor();
        await page.getByRole('link', { name: 'Manage balances', exact: true }).click();
      }

      const row = page.locator('app-holding-row');
      await row.locator('.close').click();
      await field(update, 'finalAmount').waitFor();
      await cancelCheck(update, row.locator('.close'));

      await row.locator('.close').click();
      await invalidSave(update, 'finalAmount');
      await cancel(update).click();

      await row.locator('.update').click();
      await field(update, 'amount').fill('');
      await cancelCheck(update, row.locator('.update'));

      await row.locator('.update').click();
      await field(update, 'amount').fill('wrong');
      await invalidSave(update, 'amount');
      await cancel(update).click();

      await add.tap();
      await field(create, 'name').focus();
      await cancel(create).tap();
      await create.waitFor({ state: 'detached' });
      console.log(engine, width, 'pointer cancellation, invalid save, focus and touch passed');
    }
    const backToWorth = page
      .getByRole('navigation', { name: 'Net worth navigation' })
      .getByRole('link', { name: 'Net worth', exact: true });
    async function checkViews(amount) {
      await backToWorth.click();
      await page
        .locator('.receipt-amount')
        .filter({ hasText: 'EUR ' + amount })
        .waitFor();
      await page.getByRole('link', { name: 'View history', exact: true }).click();
      await page.locator('.history tbody tr:not(.history-message)').first().waitFor();
      assert.equal(await page.locator('.history tbody tr').count(), 1);
      assert.equal(
        (await page.locator('.history tbody tr td strong').first().innerText()).trim(),
        amount,
      );
      await backToWorth.click();
      await page.getByRole('link', { name: 'Manage balances', exact: true }).click();
      await page.locator('#asset .add').waitFor();
      assert.equal(await page.locator('.receipt-amount').count(), 0);
    }
    await checkViews('1,000.00');
    const wallet = page.locator('app-holding-row');
    await wallet.locator('.update').click();
    await field(update, 'amount').fill('1500');
    await field(update, 'amount').press('Enter');
    await update.waitFor({ state: 'detached' });
    assert.equal(await wallet.locator('.feedback').innerText(), 'Saved');
    await wallet.getByRole('button', { name: 'History for Wallet' }).click();
    const holdingHistory = page.getByRole('dialog', { name: 'Wallet · History' });
    await holdingHistory.getByText('New EUR 1,500.00', { exact: true }).waitFor();
    await holdingHistory.getByRole('button', { name: 'Dismiss history' }).press('Escape');
    await holdingHistory.waitFor({ state: 'hidden' });
    await checkViews('1,500.00');
    await wallet.locator('.close').click();
    await field(update, 'finalAmount').fill('1500');
    await save(update).click();
    await update.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.archive').getAttribute('open'), null);
    assert.equal(
      await page.locator('.archive summary').evaluate((node) => document.activeElement === node),
      true,
    );
    await checkViews('0.00');
    console.log(engine, 'first save, update and closure reconcile across all Net worth views');
    await add.click();
    await field(create, 'name').fill('Checking');
    await field(create, 'amount').fill('1000');
    const include = page.getByRole('button', { name: 'Include another balance' });
    await include.click();
    const picker = page.getByRole('dialog', { name: 'Include another balance' });
    await audit('related balances picker');
    await picker.getByRole('searchbox').press('Escape');
    await picker.waitFor({ state: 'hidden' });
    assert.equal(await field(create, 'amount').inputValue(), '1000');
    assert.ok(await include.evaluate((element) => element === document.activeElement));
    await include.click();
    await picker.getByRole('button', { name: 'New asset' }).click();
    const related = page.locator('app-related-balances .group');
    const newAccount = related.locator('app-new-holding').nth(1);
    await field(newAccount, 'name').fill('Savings');
    await related.getByRole('button', { name: 'Save together' }).click();
    const missing = field(newAccount, 'amount');
    await newAccount.locator('[name=amount][aria-invalid=true]:focus').waitFor();
    await missing.evaluate((input) => {
      if (
        !input.getAttribute('aria-describedby') ||
        !document.getElementById(input.getAttribute('aria-describedby'))
      ) {
        throw new Error('No accessible error for the related amount');
      }
    });
    assert.ok(await missing.evaluate((input) => input === document.activeElement));
    await audit('missing related amount');
    await missing.fill('250');
    await field(newAccount, 'amount').press('Enter');
    assert.equal(await related.count(), 1, 'Enter must leave a grouped draft open');
    await related.getByText('EUR 1,250.00', { exact: true }).waitFor();
    await audit('related balances editor');
    await related.getByRole('button', { name: 'Save together' }).click();
    await related.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'History for Savings' }).click();
    const savingsHistory = page.getByRole('dialog', { name: 'Savings · History' });
    await savingsHistory.getByRole('button', { name: 'Related balances' }).click();
    const receipt = page.getByRole('dialog', { name: 'Related balances', exact: true });
    await receipt.getByText('Checking', { exact: true }).waitFor();
    await receipt.getByText('Savings', { exact: true }).waitFor();
    await audit('related balances receipt');
    await receipt.getByRole('button', { name: 'Dismiss related balances' }).click();
    await savingsHistory.getByRole('button', { name: 'Dismiss history' }).click();
    await checkViews('1,250.00');
    await page.getByRole('button', { name: 'Update balance for Checking', exact: true }).click();
    await field(update, 'amount').fill('850');
    await include.click();
    await picker.getByRole('button', { name: /Savings/ }).click();
    await related.getByLabel('Action for Savings').selectOption('reference');
    const entries = related.getByLabel('Saved entry for Savings');
    await entries.locator('option').nth(1).waitFor({ state: 'attached' });
    await entries.selectOption({ index: 1 });
    await related.getByText('EUR 1,100.00', { exact: true }).waitFor();
    await related.getByRole('button', { name: 'Save together' }).click();
    await related.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'History for Savings' }).click();
    await savingsHistory.getByRole('button', { name: 'Related balances 2' }).waitFor();
    assert.equal(await savingsHistory.locator('ol li').count(), 1);
    assert.equal(await savingsHistory.getByRole('button', { name: /Related balances/ }).count(), 2);
    await savingsHistory.getByRole('button', { name: 'Dismiss history' }).click();
    console.log(
      engine,
      'related balances save together and link existing entries without a duplicate valuation',
    );
    assert.deepEqual(issues, []);
  } finally {
    await browser?.close();
    const cleanup = [
      'balance_group_items',
      'balance_groups',
      'holding_saves',
      'balance_entries',
      'holdings',
    ]
      .map((table) => 'delete from finance.' + table + " where owner_id='" + id + "';")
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
for (const engine of ['chrome', 'webkit']) {
  for (const scenario of [
    undefined,
    'checking',
    'house',
    'mortgage',
    'linked',
    'backdated',
    'correction',
    'conflict',
  ]) {
    await verify(engine, scenario);
  }
}
