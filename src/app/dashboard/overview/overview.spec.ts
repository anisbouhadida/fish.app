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
