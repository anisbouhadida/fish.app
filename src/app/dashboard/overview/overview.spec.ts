import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideRouter, Router } from '@angular/router';
import { HistoryService } from '../history-service';
import { Overview } from './overview';
import { BudgetService } from '../../budget/budget-service';
import { SavingsService } from '../../budget/savings-service';
import { blankPlan, currentMonth } from '../../budget/budget-model';

describe('Overview', () => {
  const history = vi.fn();
  const budget = vi.fn();
  const activity = vi.fn();
  beforeEach(async () => {
    history.mockReset();
    budget.mockReset().mockResolvedValue(null);
    activity.mockReset().mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '', component: Overview }]),
        { provide: SavingsService, useValue: { activity } },
        { provide: HistoryService, useValue: { load: history, revision: signal(0) } },
      ],
    }).overrideComponent(Overview, {
      set: { providers: [{ provide: BudgetService, useValue: { load: budget } }] },
    });
    await TestBed.compileComponents();
  });

  it('links the partial monthly overage to its report and supports an empty month', async () => {
    history.mockResolvedValue([]);
    const line = {
      id: 'one',
      category_id: 'c',
      category: 'Groceries',
      kind: 'essentials',
      planned: 30000,
      actual: 33000,
    };
    budget.mockResolvedValueOnce({
      ...blankPlan(currentMonth() + '-01'),
      expected_pay: 200000,
      version: 1,
      lines: [line, { ...line, id: 'two', category: 'Bus', planned: 1000, actual: null }],
    });
    const harness = await RouterTestingHarness.create('/');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.textContent).toContain('Partial');
    expect(page.textContent).toContain('EUR 30.00 over plan');
    expect(page.querySelector('.overage')?.getAttribute('href')).toBe(
      '/budget?month=' + currentMonth() + '&view=actuals',
    );
    page.querySelector<HTMLButtonElement>('.last-month')!.click();
    await fixture.whenStable();
    expect(page.textContent).toContain('No plan saved');
    expect(TestBed.inject(Router).url).toContain('month=');
    expect(page.querySelector('.overage')).toBeNull();
  });

  it('shows one net total for a savings-only plan without an empty spending report', async () => {
    history.mockResolvedValue([]);
    const month = currentMonth() + '-01';
    const line = {
      id: '1',
      category_id: 'a',
      kind: 'savings',
      category: 'Reserve',
      planned: 10000,
      actual: null,
    };
    budget.mockResolvedValue({
      ...blankPlan(month),
      version: 1,
      lines: [line, { ...line, id: '2', category_id: 'b' }],
    });
    activity.mockResolvedValue([
      {
        id: 'entry',
        month,
        holding_id: 'a',
        category: 'bank',
        name: 'Reserve',
        currency: 'EUR',
        kind: 'contribution',
        amount: 20000,
        purpose: null,
      },
    ]);
    const harness = await RouterTestingHarness.create('/');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelectorAll('app-savings-report h3')).toHaveLength(1);
    expect(page.textContent).toContain('Net savings 200.00');
    expect(page.textContent).toContain('Planned savings EUR 200.00');
    expect(page.textContent).not.toContain('0 of 0');
  });

  it('recovers from an unavailable history and links to the first review', async () => {
    history.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    const harness = await RouterTestingHarness.create('/');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('[role=alert]')).toBeTruthy();
    page.querySelector<HTMLButtonElement>('button')!.click();
    await fixture.whenStable();
    expect(page.querySelector('a')?.getAttribute('href')).toBe('/review');
    expect(document.activeElement).toBe(page.querySelector('h1'));
    expect(page.textContent).toContain('first review');
  });

  it('keeps the month available when history fails and preserves it across currency navigation', async () => {
    history.mockRejectedValueOnce(new Error('offline'));
    budget.mockResolvedValue({ ...blankPlan('2026-01-01'), received_pay: 200000, lines: [] });
    const harness = await RouterTestingHarness.create('/?currency=DZD&month=2026-01');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.answers .monthly .headline')?.textContent).toContain('2,000.00');
    expect(page.querySelector('.answers .monthly a')?.getAttribute('href')).toBe(
      '/budget?month=2026-01',
    );
    expect(page.querySelector('.answers [role=alert]')).toBeTruthy();
    await harness.navigateByUrl('/?currency=EUR&month=2026-01');
    await harness.fixture.whenStable();
    expect(budget).toHaveBeenCalledOnce();
  });

  it('returns focus to the monthly heading on retry', async () => {
    history.mockResolvedValue([]);
    budget.mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    const retry = page.querySelector<HTMLButtonElement>('.monthly [role=alert] + button')!;
    retry.focus();
    retry.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(page.querySelector('#budget-heading'));
  });

  it('identifies same-day reviews by save order even within the same second', async () => {
    const snapshot = {
      date: '2026-06-01',
      savedAt: '2026-06-02T09:30:00Z',
      items: [
        {
          holding_id: 'a',
          name: 'Cash',
          category: 'cash',
          currency: 'EUR',
          amount: 500,
          due: null,
        },
      ],
    };
    history.mockResolvedValue([
      { ...snapshot, id: 'later', order: 17 },
      { ...snapshot, id: 'earlier', order: 14 },
      { ...snapshot, date: '2026-05-01', id: 'single', order: 9 },
    ]);
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const rows = harness.routeNativeElement!.querySelectorAll('.history tbody tr');
    for (const [index, label] of [
      '1 Jun 2026 · Review 2',
      '1 Jun 2026 · Review 1',
      '1 May 2026',
    ].entries()) {
      expect(rows[index].querySelector('a')?.textContent?.trim()).toBe(label);
      expect(rows[index].querySelector('summary')?.getAttribute('aria-label')).toContain(label);
    }
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/review?saved=later');
  });

  it('uses the latest daily position and compares with the previous save in that currency', async () => {
    const item = {
      holding_id: 'cash',
      name: 'Cash',
      category: 'cash',
      currency: 'EUR',
      valuation_date: '2026-06-01',
      amount: 150000,
      due: null,
    };
    history.mockResolvedValue([
      {
        id: 'old-receipt',
        date: '2026-06-01',
        savedAt: '2026-06-01T08:00:00Z',
        order: 1,
        items: [{ ...item, amount: 100000 }],
      },
      {
        id: 'daily-EUR-2026-06-01',
        date: '2026-06-01',
        savedAt: '2026-06-01T09:00:00Z',
        order: 0,
        daily: true,
        items: [item],
        lastSave: { previous: 100000, resulting: 150000 },
      },
    ]);
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.headline')?.textContent).toContain('1,500.00');
    expect(page.querySelector('.change')?.textContent).toContain('+EUR 500.00');
    expect(page.querySelector('.change')?.textContent).toContain('since last update');
    expect(page.querySelectorAll('.history tbody tr')).toHaveLength(1);
    expect(page.querySelector('a[href="/review?saved=old-receipt"]')).not.toBeNull();
  });

  it('keeps a first-save comparison absent when an earlier valuation is added', async () => {
    const item = {
      holding_id: 'cash',
      name: 'Cash',
      category: 'cash',
      currency: 'EUR',
      valuation_date: '2026-06-01',
      amount: 100000,
      due: null,
    };
    const lastSave = { previous: null, resulting: 100000 };
    history.mockResolvedValue([
      {
        id: 'earlier',
        daily: true,
        date: '2026-05-01',
        order: 0,
        savedAt: '2026-06-01T09:00:00Z',
        items: [{ ...item, amount: 80000 }],
        lastSave,
      },
      {
        id: 'latest',
        daily: true,
        date: '2026-06-01',
        order: 0,
        savedAt: '2026-06-01T09:00:00Z',
        items: [item],
        lastSave,
      },
    ]);
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.change')?.textContent).toContain('No earlier comparison');
    expect(page.querySelector('.change')?.textContent).not.toContain('200.00');
    expect(page.querySelector('.history tbody')?.textContent).toContain('+EUR 200.00');
  });

  it('matches newly tracked namesakes by holding ID in the current breakdown', async () => {
    const item = {
      holding_id: 'aaaaaaaa-aaaa',
      name: 'Wallet',
      category: 'cash',
      currency: 'EUR',
      valuation_date: '2026-06-01',
      amount: 100000,
      due: null,
    };
    const added = { ...item, holding_id: 'bbbbbbbb-bbbb' };
    const daily = {
      id: 'daily',
      daily: true,
      date: '2026-06-01',
      order: 0,
      savedAt: '2026-06-01T09:00:00Z',
      items: [item, added],
      lastSave: { previous: 100000, resulting: 200000, addedHolding: added.holding_id },
    };
    history.mockResolvedValue([
      daily,
      {
        ...daily,
        id: 'current-EUR',
        current: true,
        items: daily.items.map((item) => ({ ...item })),
      },
    ]);
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.added')?.textContent).toContain('bbbbbbbb');
    const rows = Array.from(page.querySelectorAll('app-breakdown .item'));
    expect(rows.find((row) => row.textContent?.includes('bbbbbbbb'))?.textContent).toContain('New');
    expect(rows.find((row) => row.textContent?.includes('aaaaaaaa'))?.textContent).not.toContain(
      'New',
    );
  });

  it('uses the current balance for V1-only currencies and retains future receipts without plotting them', async () => {
    const item = {
      holding_id: 'a',
      name: 'Cash',
      category: 'cash',
      currency: 'EUR',
      valuation_date: '2026-01-01',
      amount: 10000,
      due: null,
    };
    history.mockResolvedValue([
      {
        id: 'legacy',
        date: '2026-01-01',
        savedAt: '2026-01-01T12:00:00Z',
        order: 1,
        items: [item],
      },
      {
        id: 'future',
        date: '2027-01-01',
        savedAt: '2026-01-01T12:00:00Z',
        order: 2,
        items: [{ ...item, amount: 100000 }],
      },
      {
        id: 'current-EUR',
        current: true,
        date: '2026-06-01',
        savedAt: '2026-06-01T12:00:00Z',
        order: 0,
        items: [{ ...item, amount: 15000 }],
      },
    ]);
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.headline')?.textContent).toContain('150.00');
    expect(page.querySelector('.change')?.textContent).toContain('Current balances');
    expect(page.querySelectorAll('.history tbody tr')).toHaveLength(1);
    expect(page.querySelector('a[href="/review?saved=future"]')).not.toBeNull();
  });

  it('identifies a newly tracked asset within a single daily position', async () => {
    const item = {
      holding_id: 'one',
      name: 'Wallet',
      category: 'cash',
      currency: 'EUR',
      valuation_date: '2026-01-01',
      amount: 100000,
      due: null,
    };
    const added = { ...item, holding_id: 'two', name: 'Savings', amount: 50000 };
    const daily = {
      id: 'daily',
      date: '2026-01-01',
      savedAt: '2026-01-01T12:00:00Z',
      order: 0,
      daily: true,
      items: [item, added],
      lastSave: { previous: 100000, resulting: 150000, addedHolding: 'two' },
    };
    history.mockResolvedValue([
      daily,
      { ...daily, id: 'current-EUR', current: true, daily: false, lastSave: undefined },
    ]);
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.added')?.textContent).toContain('Savings');
    expect(page.querySelector('.change')?.textContent).toContain('+EUR 500.00');
    expect(page.querySelectorAll('.history tbody tr')).toHaveLength(1);
  });

  it('keeps identities and same-second legacy receipts distinguishable after cutover', async () => {
    const item = {
      holding_id: 'aaaaaaaa-aaaa',
      name: 'Wallet',
      category: 'cash',
      currency: 'EUR',
      valuation_date: '2026-01-01',
      amount: 10000,
      due: null,
    };
    const receipt = { date: '2026-01-01', savedAt: '2026-01-01T12:00:00Z', items: [item] };
    history.mockResolvedValue([
      { ...receipt, id: 'one', order: 1 },
      { ...receipt, id: 'two', order: 2 },
      {
        ...receipt,
        id: 'daily',
        order: 0,
        daily: true,
        items: [item, { ...item, holding_id: 'bbbbbbbb-bbbb' }],
      },
    ]);
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('a[href="/review?saved=one"]')?.textContent).toContain('Review 1');
    expect(page.querySelector('a[href="/review?saved=two"]')?.textContent).toContain('Review 2');
    expect(page.querySelector('.history tbody')?.textContent).toContain('aaaaaaaa');
    expect(page.querySelector('.history tbody')?.textContent).toContain('bbbbbbbb');
  });

  it('shows the worked example and keeps each currency separate', async () => {
    const item = {
      name: 'Wallet',
      holding_id: 'a',
      amount: 300000,
      category: 'cash',
      currency: 'EUR',
      valuation_date: '2025-06-01',
      due: null,
    };
    history.mockResolvedValueOnce([
      {
        id: 'r',
        date: '2026-01-01',
        savedAt: '2026-01-03T13:00:00Z',
        order: 1,
        items: [
          item,
          { ...item, holding_id: 'b', name: 'Apartment', category: 'property', amount: 700000 },
          {
            ...item,
            holding_id: 'c',
            name: 'Mortgage',
            category: 'long_term_debt',
            amount: 400000,
            due: 150000,
          },
          { ...item, holding_id: 'd', name: 'Dinars', currency: 'DZD', amount: 4200 },
        ],
      },
    ]);
    const harness = await RouterTestingHarness.create('/');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.textContent).toContain('6,000.00');
    expect(page.textContent).toContain('60%');
    expect(page.textContent).toContain('2×');
    expect(page.textContent).toContain('Wallet');
    expect(page.textContent).not.toContain('Dinars');
    page.querySelector<HTMLButtonElement>('button[value=DZD]')!.click();
    await fixture.whenStable();
    expect(page.textContent).toContain('42.00');
    expect(page.textContent).toContain('Dinars');
    expect(page.textContent).not.toContain('Wallet');
    expect(TestBed.inject(Router).url).toContain('currency=DZD');
    await harness.navigateByUrl('/?currency=EUR&month=2026-01');
    await fixture.whenStable();
    expect(page.textContent).toContain('6,000.00');
    expect(budget).toHaveBeenLastCalledWith('2026-01-01');
  });
});
