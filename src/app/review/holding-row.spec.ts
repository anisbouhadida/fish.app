import { TestBed } from '@angular/core/testing';
import { createHolding, reviewItem } from './holding-form';
import { HoldingRowComponent } from './holding-row';
import { Holding, ReviewService } from './review-service';

describe('holding inputs', () => {
  it('allows zero cash and requires bank details only for accounts', () => {
    const row = createHolding('cash', '2026-01-01');
    row.form.patchValue({ name: 'Pocket', amount: '0' });
    expect(row.form.valid).toBe(true);
    expect(reviewItem(row).amount).toBe(0);
    row.form.controls.category.setValue('bank');
    expect(row.form.valid).toBe(false);
    row.form.patchValue({ institution: 'Bank', accountType: 'Checking' });
    expect(row.form.valid).toBe(true);
  });
  it('checks the debt portion against the outstanding amount', () => {
    const row = createHolding('long_term_debt', '2026-01-01');
    row.form.patchValue({ name: 'Loan', amount: '20', due: '21' });
    expect(row.form.invalid).toBe(true);
    row.form.patchValue({ due: '0' });
    expect(row.form.valid).toBe(true);
    row.form.patchValue({ amount: '-10' });
    expect(row.form.invalid).toBe(true);
  });
});

const loan: Holding = {
  holding_id: 'loan',
  entry_id: 'first',
  name: 'Loan',
  category: 'long_term_debt',
  amount: 25000,
  due: 5000,
  currency: 'EUR',
  valuation_date: '2025-01-01',
  account_type: null,
  institution: null,
  saved_at: null,
  review_date: null,
  is_closure: false,
  carried: false,
};

async function setup() {
  const history = vi.fn();
  TestBed.configureTestingModule({
    providers: [{ provide: ReviewService, useValue: { history } }],
  });
  const fixture = TestBed.createComponent(HoldingRowComponent);
  const date = '2026-01-01';
  const row = createHolding(loan.category, date, loan);
  for (const [key, value] of Object.entries({ row, date, debt: true, index: 0 })) {
    fixture.componentRef.setInput(key, value);
  }
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  const click = async (text: string) => {
    const button = Array.from(page.querySelectorAll('button')).find((button) =>
      button.textContent.includes(text),
    );
    expect(button).toBeDefined();
    button!.click();
    await fixture.whenStable();
  };
  const fill = async (name: string, value: string) => {
    const input = page.querySelector<HTMLInputElement>(`[formcontrolname="${name}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  return { row, page, click, fill, history, fixture };
}

it('carries the entry until the unchanged amount is explicitly confirmed', async () => {
  const { row, page, click } = await setup();
  expect(page.textContent).toContain('Carried from 1 Jan 2025');
  expect(reviewItem(row)).toEqual({ holding_id: 'loan', entry_id: 'first' });
  await click('Confirm');
  expect(page.textContent).not.toContain('Carried from');
  expect(reviewItem(row)).toEqual({
    holding_id: 'loan',
    amount: 25000,
    due: 5000,
    valuation_date: '2026-01-01',
  });
});

it('keeps the previous valuation and pending closure distinct with Details collapsed', async () => {
  const { page, click, fill } = await setup();
  await click('Close liability');
  await fill('finalAmount', '0');
  await fill('closedOn', '2025-12-01');
  page.querySelector('details')!.open = false;
  const preview = page.querySelector('.primary-row')!;
  expect(preview.textContent).toContain('Previous 250.00 · 1 Jan 2025');
  expect(preview.textContent).toContain('Final 0 EUR · 1 Dec 2025');
  await click('Cancel closure');
  expect(preview.textContent).toContain('Carried from 1 Jan 2025');
  expect(preview.textContent).not.toContain('Final');
});

it('requires a dated final zero, clears the due portion and allows cancelling a closure', async () => {
  const { row, click, fill } = await setup();
  await click('Close liability');
  expect(document.activeElement?.getAttribute('formcontrolname')).toBe('finalAmount');
  expect(row.form.invalid).toBe(true);
  await fill('finalAmount', '1');
  expect(row.form.invalid).toBe(true);
  await fill('finalAmount', '0');
  await fill('closedOn', '2024-01-01');
  expect(row.form.invalid).toBe(true);
  await fill('closedOn', '2025-12-01');
  expect(row.form.valid).toBe(true);
  expect(reviewItem(row)).toEqual({
    holding_id: 'loan',
    amount: 0,
    due: 0,
    valuation_date: '2025-12-01',
    is_closure: true,
  });
  await click('Cancel closure');
  expect(row.form.valid).toBe(true);
  expect(reviewItem(row)).toEqual({ holding_id: 'loan', entry_id: 'first' });
});

it('loads balance history on demand and retries a failed read', async () => {
  const { history, click, page } = await setup();
  expect(history).not.toHaveBeenCalled();
  history.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([
    {
      effective_date: '2025-01-01',
      saved_at: '2026-03-01T12:01:02Z',
      previous_amount: 25000,
      amount: 0,
      is_closure: true,
    },
  ]);
  await click('Balance history');
  expect(history).toHaveBeenCalledWith('loan');
  expect(page.querySelector('[role=alert]')).toBeTruthy();
  page.querySelector<HTMLButtonElement>('app-balance-history [role=alert] + button')!.focus();
  await click('Retry');
  expect(document.activeElement).toBe(page.querySelector('app-balance-history [aria-expanded]'));
  expect(page.textContent).toContain('EUR 250.00');
  expect(page.textContent).toContain('EUR 0.00');
  expect(page.textContent).toContain('1 Jan 2025');
});
