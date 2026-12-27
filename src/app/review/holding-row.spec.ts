import { TestBed } from '@angular/core/testing';
import { createHolding, reviewItem } from './holding-form';
import { HoldingRowComponent } from './holding-row';
import { HistoryService } from '../dashboard/history-service';
import { Holding, ReviewService } from './review-service';

describe('holding inputs', () => {
  it('allows zero cash and requires bank details only for accounts', () => {
    const row = createHolding('cash', '2026-01-01');
    row.form.patchValue({ name: 'Pocket', amount: '0' });
    expect(row.form.valid).toBe(true);
    expect(reviewItem(row).amount).toBe(0);
    row.form.controls.category.setValue('bank');
    expect(row.form.valid).toBe(false);
    row.form.patchValue({ institution: 'Bank', accountType: 'checking' });
    expect(row.form.valid).toBe(true);
  });
  it('requires an explicit structured bank type and a custom label for Other', () => {
    const row = createHolding('bank', '2026-01-01');
    row.form.patchValue({ name: 'Deposit', institution: 'Example', amount: '1200' });
    expect(row.form.invalid).toBe(true);
    row.form.patchValue({ accountType: 'other' });
    expect(row.form.invalid).toBe(true);
    row.form.patchValue({ otherAccountType: '  Notice deposit  ' });
    expect(row.form.valid).toBe(true);
    expect(reviewItem(row)).toMatchObject({
      category: 'bank',
      bank_account_type: 'other',
      institution: 'Example',
      account_type: 'Notice deposit',
    });
  });
  it('maps bank investment accounts and directly selected investment accounts to the same payload', () => {
    const fromBank = createHolding('bank', '2026-01-01');
    const direct = createHolding('investment', '2026-01-01');
    const common = {
      name: 'Portfolio',
      institution: 'Broker',
      amount: '5000',
      currency: 'DZD' as const,
    };
    fromBank.form.patchValue({ ...common, accountType: 'investment_account' });
    direct.form.patchValue({ ...common, investmentHoldingType: 'account' });
    expect(fromBank.form.valid).toBe(true);
    expect(direct.form.valid).toBe(true);
    expect(reviewItem(fromBank)).toEqual(reviewItem(direct));
    expect(reviewItem(direct)).toMatchObject({
      category: 'investment',
      investment_holding_type: 'account',
      institution: 'Broker',
    });
    expect(reviewItem(direct)).not.toHaveProperty('bank_account_type');
  });
  it('requires an investment holding type and excludes hidden metadata after switching to a direct stake or cash', () => {
    const row = createHolding('investment', '2026-01-01');
    row.form.patchValue({ name: 'Business', amount: '800' });
    expect(row.form.invalid).toBe(true);
    row.form.patchValue({ investmentHoldingType: 'account' });
    expect(row.form.invalid).toBe(true);
    row.form.patchValue({
      institution: 'Broker',
      investmentHoldingType: 'business',
      accountType: 'other',
      otherAccountType: 'Old custom',
    });
    expect(row.form.valid).toBe(true);
    expect(reviewItem(row)).toMatchObject({
      category: 'investment',
      investment_holding_type: 'business',
      amount: 80000,
    });
    expect(reviewItem(row)).not.toHaveProperty('institution');
    expect(reviewItem(row)).not.toHaveProperty('account_type');
    row.form.controls.category.setValue('cash');
    expect(reviewItem(row)).not.toHaveProperty('investment_holding_type');
    expect(reviewItem(row)).not.toHaveProperty('bank_account_type');
    expect(reviewItem(row)).not.toHaveProperty('institution');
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
  fixture.componentRef.setInput('holding', loan);
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  const click = async (text: string) => {
    const button = Array.from(document.querySelectorAll('button')).find((button) =>
      button.textContent.includes(text),
    );
    expect(button).toBeDefined();
    button!.click();
    await fixture.whenStable();
  };
  return { page, click, history, fixture };
}

it('shows a saved balance with date, and provides an explicit update action', async () => {
  const { page, fixture, click } = await setup();
  const update = vi.fn();
  fixture.componentInstance.update.subscribe(update);
  expect(page.textContent).toContain('1 Jan 2025');
  expect(page.textContent).toContain('EUR 250.00');
  expect(page.textContent).toContain('50.00');
  await click('Update');
  expect(update).toHaveBeenCalledOnce();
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
  await click('History');
  expect(history).toHaveBeenCalledWith('loan');
  expect(document.querySelector('[role=alert]')).toBeTruthy();
  document.querySelector<HTMLButtonElement>('[role=alert] + button')!.focus();
  await click('Retry');
  expect(document.activeElement).toBe(document.querySelector('[aria-label="Dismiss history"]'));
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('EUR 250.00');
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('EUR 0.00');
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('1 Jan 2025');
});

it('refreshes an expanded history after a saved valuation or historical correction', async () => {
  const { history, click, page, fixture } = await setup();
  history
    .mockResolvedValueOnce([
      {
        effective_date: '2025-01-01',
        saved_at: '2026-01-01T00:00:00Z',
        previous_amount: null,
        amount: 25000,
        is_closure: false,
      },
    ])
    .mockResolvedValueOnce([
      {
        effective_date: '2025-01-01',
        saved_at: '2026-01-01T00:00:00Z',
        previous_amount: 25000,
        amount: 20000,
        is_closure: false,
      },
    ]);
  await click('History');
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('New EUR 250.00');
  TestBed.inject(HistoryService).revision.update((value) => value + 1);
  await fixture.whenStable();
  expect(document.querySelector('[role=dialog]')?.textContent).toContain('New EUR 200.00');
  expect(history).toHaveBeenCalledTimes(2);
});
