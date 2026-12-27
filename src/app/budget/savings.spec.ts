import { TestBed } from '@angular/core/testing';
import { Savings } from './savings';
import { SavingsService, SavingsError } from './savings-service';
import { BudgetService } from './budget-service';
import { blankPlan } from './budget-model';
import { provideRouter } from '@angular/router';

describe('Savings', () => {
  const destinations = vi.fn(),
    load = vi.fn(),
    activity = vi.fn(),
    save = vi.fn();
  beforeEach(() => {
    destinations
      .mockReset()
      .mockResolvedValue([{ holding_id: 'h', name: 'Vault', category: 'bank', currency: 'EUR' }]);
    activity.mockReset().mockResolvedValue([]);
    save.mockReset();
    load.mockReset().mockResolvedValue(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: BudgetService, useValue: { load } },
        { provide: SavingsService, useValue: { destinations, activity, save } },
      ],
    });
  });
  async function render() {
    const fixture = TestBed.createComponent(Savings);
    const plan = blankPlan('2026-01-01');
    const line = {
      id: 'a',
      category: 'Fund',
      category_id: 'a',
      kind: 'savings' as const,
      planned: 10000,
      actual: null,
    };
    plan.lines = [line, { ...line, id: 'b' }];
    fixture.componentRef.setInput('plan', plan);
    await fixture.whenStable();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }
  it('uses the picker reference when only one of two namesakes has activity', async () => {
    const bank = { name: 'Joint', category: 'bank', currency: 'EUR' };
    destinations.mockResolvedValue([
      { ...bank, holding_id: 'first' },
      { ...bank, holding_id: 'second' },
    ]);
    activity.mockResolvedValue([
      {
        ...bank,
        holding_id: 'first',
        id: 'e',
        month: '2026-01-01',
        kind: 'contribution',
        amount: 100,
      },
    ]);
    const { page } = await render();
    expect(page.querySelector('option[value=first]')?.textContent).toContain('first');
    expect(page.querySelector('app-savings-report th[scope=row]')?.textContent).toContain('first');
  });

  it('explains the month-end requirement and links to balances when no destination qualifies', async () => {
    destinations.mockResolvedValue([]);
    const { page } = await render();
    const empty = page.querySelector('app-silk-state.illustrated[data-state=empty]');
    expect(empty?.textContent).toContain('31 Jan 2026');
    expect(empty?.querySelector('a')?.getAttribute('href')).toBe('/review?view=balances');
    expect(page.querySelectorAll('app-silk-state.illustrated')).toHaveLength(1);
  });
  it('keeps quiet monthly totals visible and the entry form ahead of disclosures', async () => {
    const { page } = await render();
    const totals = [...page.querySelectorAll('article dd')];
    expect(
      totals.every((item) => item.getAttribute('aria-label') === 'No entries this month'),
    ).toBe(true);
    expect(totals.map((item) => item.textContent.trim())).toEqual(['—', '—', '—']);
    expect(page.querySelector('form, details')?.tagName).toBe('FORM');
    expect(page.querySelectorAll('details')).toHaveLength(3);
  });
  it('keeps the entry form usable when only the activity report fails', async () => {
    activity.mockRejectedValueOnce(new Error('offline'));
    const { page } = await render();
    expect(
      page.querySelector('app-savings-report app-silk-state.illustrated[data-state=error]'),
    ).toBeTruthy();
    expect(page.querySelector('select[name=destination]:enabled')).toBeTruthy();
    expect(page.querySelector('button[type=submit]:enabled')).toBeTruthy();
  });
  it('keeps the report available while destinations are unavailable', async () => {
    destinations.mockRejectedValueOnce(new Error('offline'));
    const { page } = await render();
    expect(page.querySelector('app-savings-report')?.textContent).toContain(
      'Planned savings EUR 200.00',
    );
    expect(
      page.querySelector('app-silk-state.illustrated[data-state=error]')?.textContent,
    ).toContain('Retry destinations');
    expect(page.querySelector('app-silk-state[data-state=empty]')).toBeNull();
  });
  it('focuses invalid fields and identifies the selected currency before saving', async () => {
    const { fixture, page } = await render();
    const submit = page.querySelector<HTMLButtonElement>('button[type=submit]')!;
    const holding = page.querySelector<HTMLSelectElement>('select[formcontrolname=destination]')!;
    const amount = page.querySelector<HTMLInputElement>('input[formcontrolname=amount]')!;
    submit.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(holding);
    holding.value = 'h';
    holding.dispatchEvent(new Event('change'));
    amount.value = '0';
    amount.dispatchEvent(new Event('input'));
    submit.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(amount);
    expect(amount.closest('label')?.textContent).toContain('EUR');
    expect(amount.getAttribute('aria-invalid')).toBe('true');
    amount.value = '2';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(page.querySelector('[role=alert]')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
  it('keeps inputs on failure, reuses the entry ID and reloads totals', async () => {
    load.mockResolvedValue({
      ...blankPlan('2026-01-01'),
      lines: [{ kind: 'savings', planned: 30000 }],
    });
    save.mockRejectedValueOnce(new Error('lost')).mockResolvedValueOnce('saved');
    const { fixture, page } = await render();
    const holding = page.querySelector<HTMLSelectElement>('select[formcontrolname=destination]')!;
    holding.value = 'h';
    holding.dispatchEvent(new Event('change'));
    const amount = page.querySelector<HTMLInputElement>('input[formcontrolname=amount]')!;
    amount.value = '200';
    amount.dispatchEvent(new Event('input'));
    const button = page.querySelector<HTMLButtonElement>('button[type=submit]')!;
    button.click();
    await fixture.whenStable();
    expect(amount.value).toBe('200');
    expect(page.querySelector('[role=alert]')).toBeTruthy();
    expect(document.activeElement).toBe(page.querySelector('[role=alert]'));
    button.click();
    await fixture.whenStable();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[0]).toEqual(save.mock.calls[1]);
    expect(save.mock.calls[0][0]).toMatchObject({
      amount: 20000,
      holding_id: 'h',
      month: '2026-01-01',
      currency: 'EUR',
    });
    expect(amount.value).toBe('');
    expect(activity).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(page.querySelector('.save-status'));
    expect(page.querySelector('.save-status + app-savings-report')).toBeTruthy();
    expect(page.textContent).toContain('Planned savings EUR 300.00');
  });
  it('keeps the user’s chosen focus when a pending save finishes', async () => {
    let resolve!: (value: string) => void;
    save.mockReturnValueOnce(new Promise<string>((done) => (resolve = done)));
    const { fixture, page } = await render();
    const holding = page.querySelector('select')!;
    holding.value = 'h';
    holding.dispatchEvent(new Event('change'));
    const amount = page.querySelector('input')!;
    amount.value = '200';
    amount.dispatchEvent(new Event('input'));
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    const review = page.querySelector<HTMLAnchorElement>('a[href="/review"]')!;
    review.focus();
    resolve('saved');
    await fixture.whenStable();
    expect(page.querySelector('.save-status')).toBeTruthy();
    expect(document.activeElement).toBe(review);
  });

  it('requires an explicit new entry after an edited retry finds the prior save', async () => {
    const conflict = new SavingsError('Already saved', true);
    save.mockRejectedValueOnce(new Error('lost')).mockRejectedValueOnce(conflict);
    const { fixture, page } = await render();
    const holding = page.querySelector('select')!;
    holding.value = 'h';
    holding.dispatchEvent(new Event('change'));
    const amount = page.querySelector('input')!;
    for (const value of ['200', '210']) {
      amount.value = value;
      amount.dispatchEvent(new Event('input'));
      page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await fixture.whenStable();
    }
    expect(save.mock.calls[1][0].id).toBe(save.mock.calls[0][0].id);
    expect(page.querySelector('button[type=submit]:enabled')).toBeNull();
    expect(page.textContent).toContain('Start a new entry');
    page.querySelector<HTMLButtonElement>('button[type=button]')!.click();
    await fixture.whenStable();
    expect(page.querySelector('input')?.value).toBe('');
    expect(document.activeElement).toBe(page.querySelector('select'));
  });
  it('keeps withdrawals signed, counts multiple allocations once and separates interest', async () => {
    const line = {
      id: 'one',
      holding_id: 'h',
      month: '2026-01-01',
      name: 'Vault',
      category: 'bank',
      currency: 'EUR',
      kind: 'withdrawal',
      amount: 5000,
      purpose: null,
    };
    activity.mockResolvedValue([line, { ...line, id: 'two', kind: 'interest', amount: 200 }]);
    const { page } = await render();
    expect(page.querySelector('h3')?.textContent).toContain('Net savings −50.00');
    expect(page.textContent).toContain('Planned savings EUR 200.00');
    expect(page.querySelectorAll('article')).toHaveLength(1);
    expect(page.querySelector('.entry-amount strong')?.textContent).toContain('−EUR 50.00');
  });

  it('keeps keyboard focus in each section when retry removes the button', async () => {
    destinations.mockRejectedValueOnce(new Error('offline'));
    activity.mockRejectedValueOnce(new Error('offline'));
    const { fixture, page } = await render();
    for (const label of ['Retry destinations', 'Retry savings']) {
      expect(page.querySelectorAll('app-silk-state.illustrated')).toHaveLength(1);
      expect(page.querySelector('app-silk-state.illustrated')?.textContent).toContain(label);
      const retry = Array.from(page.querySelectorAll('button')).find(
        (b) => b.textContent.trim() === label,
      )!;
      retry.focus();
      retry.click();
      await fixture.whenStable();
      expect(document.activeElement).toBe(
        label === 'Retry destinations'
          ? Array.from(page.querySelectorAll('h2')).find((h) =>
              h.textContent.includes('Record savings activity'),
            )
          : page.querySelector('app-savings-report h2'),
      );
    }
    expect(page.querySelector('app-silk-state.illustrated')).toBeNull();
  });
});
