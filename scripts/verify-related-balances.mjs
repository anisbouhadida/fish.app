// Runs inside verify-review-pointer's local, disposable account per scenario.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const today = '2026-12-20';

export async function prepareSale(client, page, scenario) {
  const rpc = async (name, args) => {
    const { data, error } = await client.rpc(name, args);
    assert.ifError(error);
    return data;
  };
  const save = (p_item) =>
    rpc('save_holding', { p_item, p_request_id: randomUUID(), p_today: today });
  const seed = (name, category, amount) =>
    save({ name, category, amount, currency: 'EUR', valuation_date: '2026-01-01' });
  await seed('Home', 'property', 25000000);
  await seed('Mortgage', 'long_term_debt', 10000000);
  const cash = await seed('Checking', 'cash', 1000000);
  const updateChecking = (amount, valuation_date) =>
    save({
      holding_id: cash.holding_id,
      expected_entry_id: cash.entry_id,
      expected_date_entry_id: cash.entry_id,
      amount,
      valuation_date,
    });
  if (scenario === 'linked') await updateChecking(15500000, today);
  if (scenario === 'backdated' || scenario === 'correction')
    await updateChecking(15800000, '2026-11-01');
  await page.clock.setFixedTime(new Date(today + 'T12:00:00Z'));
  await page.setViewportSize({ width: scenario === 'backdated' ? 320 : 1280, height: 800 });
  return { scenario, rpc, updateChecking, cash };
}

export async function verifySale(page, { scenario, rpc, updateChecking, cash }, audit) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const group = page.locator('app-related-balances .group');
  const member = (name) => group.getByRole('group', { name, exact: true });
  const include = async (name) => {
    await page.getByRole('button', { name: 'Include another balance' }).click();
    await page.locator('.picker').getByRole('button', { name }).click();
    await member(name).waitFor();
  };
  const change = async (name, action) => {
    await group.getByLabel('Action for ' + name).selectOption(action);
    // Angular reuses the input and swaps its control on the next render.
    if (action === 'close') await member(name).getByLabel('Final balance').waitFor();
    if (action === 'update')
      await member(name)
        .getByLabel(/New balance|New amount owed/)
        .waitFor();
  };
  const amount = (name) => member(name).locator('input[type=text]').first();
  const confirm = group.getByLabel('Confirm the closures');
  const submit = button('Save together');
  const backdated = scenario === 'backdated' || scenario === 'correction';
  const linked = scenario === 'linked' || scenario === 'backdated';
  const date = backdated ? '2026-09-01' : today;
  if (backdated) {
    // Exclude while the dated snapshot is still in flight. The November value
    // must not become a September correction in the single editor.
    await button('Update balance for Checking').click();
    await include('Home');
    await group.locator('.summary').waitFor();
    const slow = '**/rpc/holding_positions*';
    let release;
    const wait = new Promise((resolve) => (release = resolve));
    await page.route(slow, async (route) => {
      await wait;
      // The grouped request can be cancelled when Angular switches editors.
      await route.continue().catch((error) => {
        if (!error.message.includes('already handled')) throw error;
      });
    });
    try {
      await group.getByLabel('Effective date').fill(date);
      await group.getByText('Loading recorded balances…').waitFor();
      await button('Exclude Home').click();
      assert.equal(await page.locator('[name=valuationDate]').inputValue(), date);
      assert.equal(await page.locator('[name=amount]').inputValue(), '');
    } finally {
      release();
      await page.unroute(slow);
    }
    await button('Cancel').click();
  }
  if (scenario === 'checking') {
    await button('Update balance for Checking').click();
    await page.locator('[name=valuationDate]').fill('');
    await page.locator('[name=amount]').fill('155000');
    await include('Home');
    assert.equal(await group.getByLabel('Effective date').inputValue(), '');
    await submit.click();
    await group.locator('input[type=date][aria-invalid=true]').waitFor();
    await group.getByLabel('Effective date').fill(date);
    await button('Exclude Home').click();
    assert.equal(await page.locator('[name=amount]').inputValue(), '155000');
    await include('Home');
  } else if (scenario === 'mortgage') {
    await button('Close liability Mortgage').click();
    await include('Checking');
    await include('Home');
  } else {
    await button('Close asset Home').click();
    await page.locator('[name=finalAmount]').fill('240000');
    await include('Checking');
  }
  if (scenario === 'checking' || scenario === 'mortgage') {
    await change('Home', 'close');
    await amount('Home').fill('240000');
    await change('Home', 'update');
    assert.equal(await amount('Home').inputValue(), '250000.00');
    await change('Home', 'close');
  }
  assert.equal(await amount('Home').inputValue(), '240000');
  if (scenario !== 'mortgage') {
    await include('Mortgage');
    await change('Mortgage', 'close');
  }
  assert.equal(await amount('Mortgage').inputValue(), '0');
  if (backdated) {
    await group.getByLabel('Effective date').fill(date);
    await member('Checking')
      .getByText(/10,000.00/)
      .waitFor();
    assert.equal(await amount('Checking').inputValue(), '10000.00');
  }
  if (linked) {
    await change('Checking', 'reference');
    const saved = group.getByLabel('Saved entry for Checking');
    await saved.locator('option').nth(1).waitFor({ state: 'attached' });
    await saved.selectOption({ index: 1 });
    if (backdated) await group.getByText(/stays as recorded/).waitFor();
  } else if (scenario !== 'checking') await amount('Checking').fill('155000');
  const summary = group.locator('.summary');
  await summary.waitFor();
  if (backdated) await audit('backdated sale');
  if (scenario === 'mortgage') {
    assert.deepEqual(await summary.locator('dd').allInnerTexts(), [
      'EUR 160,000.00',
      '−EUR 5,000.00',
      'EUR 155,000.00',
    ]);
    await page.evaluate(() => (document.documentElement.style.zoom = '2'));
    await audit('sale at 200% CSS zoom');
    await page.evaluate(() => (document.documentElement.style.zoom = ''));
  }
  await confirm.check();
  if (scenario === 'linked') {
    await page.clock.setFixedTime(new Date('2026-12-21T12:00:00Z'));
    await submit.click();
    await group.getByText(/The day changed/).waitFor();
    await summary.waitFor();
    assert.ok(!(await confirm.isChecked()));
    assert.equal(await amount('Home').inputValue(), '240000');
    await confirm.check();
  }
  if (scenario === 'conflict') {
    await updateChecking(1100000, today);
    await submit.click();
    await button('Refresh and review').waitFor();
    assert.equal(await summary.count(), 0);
    await button('Refresh and review').click();
    await summary.getByText('EUR 161,000.00').waitFor();
    assert.equal(await amount('Checking').inputValue(), '155000');
    assert.ok(!(await confirm.isChecked()));
    await confirm.check();
  }
  const attempts = [];
  if (scenario === 'checking' || scenario === 'mortgage') {
    // The write commits, but the browser cannot verify the first response.
    await page.route('**/rpc/save_balance_group', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      attempts.push(route.request().postDataJSON());
      if (attempts.length > 1) return route.continue();
      const response = await route.fetch();
      assert.ok(response.ok());
      if (scenario === 'mortgage') await route.abort('failed');
      else await route.fulfill({ response, json: {} });
    });
  }
  await submit.click();
  if (scenario === 'checking' || scenario === 'mortgage') {
    await button('Retry save').waitFor();
    assert.ok(await amount('Checking').isDisabled());
    await page.getByRole('link', { name: 'Overview', exact: true }).click();
    assert.ok(await group.isVisible());
    await button(scenario === 'checking' ? 'Retry save' : 'Cancel').click();
  }
  await group.waitFor({ state: 'detached' });
  if (scenario === 'checking') {
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
  }
  const history = await rpc('ledger_balance_history', { p_holding_id: cash.holding_id });
  const correction = scenario === 'correction';
  assert.equal(history.length, scenario === 'conflict' || correction ? 3 : 2);
  if (backdated) assert.equal(history[0].amount, 15800000);
  const saved = history[correction ? 1 : 0];
  assert.equal(saved.group_ids.length, 1);
  const receipt = await rpc('get_balance_group', { p_group_id: saved.group_ids[0] });
  assert.equal(receipt.effective_date, date);
  assert.equal(
    receipt.dated_before,
    scenario === 'conflict' ? 16100000 : scenario === 'linked' ? 30500000 : 16000000,
  );
  assert.equal(receipt.dated_after, backdated && linked ? 1000000 : 15500000);
  assert.equal(receipt.current_after, backdated ? 15800000 : 15500000);
  assert.equal(receipt.rows.length, 3);
  for (const [name, value] of [
    ['Home', 24000000],
    ['Mortgage', 0],
  ]) {
    const row = receipt.rows.find((item) => item.name === name);
    assert.equal(row.action, 'close');
    assert.equal(row.amount, value);
  }
  if (scenario === 'checking') {
    await button('Update balance for Checking').click();
    await include('Mortgage');
    await change('Checking', 'reference');
    await button('Exclude Mortgage').click();
    assert.ok(await submit.isDisabled());
    await button('Exclude Checking').click();
    await button('Update balance for Checking').waitFor();
    assert.equal(await group.count(), 0);
    await page.locator('.archive summary').click();
    await button('History for Home').click();
    await button('Related balances').click();
    const receiptView = page.getByRole('dialog', { name: 'Related balances', exact: true });
    await receiptView.getByText('EUR 240,000.00', { exact: true }).waitFor();
    await button('Dismiss related balances').click();
    await button('Correct earlier balance').click();
    await page.locator('[name=amount]').fill('225000');
    await include('Checking');
    await button('Exclude Checking').click();
    const editor = page.locator('app-update-holding [name=amount]');
    await editor.waitFor();
    assert.equal(await editor.inputValue(), '225000');
    assert.ok(await editor.evaluate((element) => element === document.activeElement));
    await button('Cancel').click();
  }
}
