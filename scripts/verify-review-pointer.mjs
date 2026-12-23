// Run against the local app with Playwright's Chrome and WebKit installed.
// FISH_PLAYWRIGHT_MODULE can point to an external playwright-core installation.
import assert from 'node:assert/strict';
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

async function verify(engine) {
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
    const writes = [];
    page.on('pageerror', (error) => issues.push(error.message));
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        /\/rpc\/(save_holding|cancel_holding_save)$/.test(request.url())
      )
        writes.push(request.url());
    });
    await page.goto(app.href);
    await page.getByLabel('Email').fill(credentials.email);
    await page.getByLabel('Password', { exact: true }).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('link', { name: 'Review', exact: true }).click();

    const add = page.locator('#asset .add');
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
      }

      const row = page.locator('app-holding-row');
      if ((await row.locator('details').getAttribute('open')) === null)
        await row.locator('summary').click();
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
    assert.deepEqual(issues, []);
  } finally {
    await browser?.close();
    const cleanup = ['holding_saves', 'balance_entries', 'holdings']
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
for (const engine of ['chrome', 'webkit']) await verify(engine);
