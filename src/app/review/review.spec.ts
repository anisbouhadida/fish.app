import { signal } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Auth } from '../auth/auth';
import { HistoryService } from '../dashboard/history-service';
import { Review } from './review';
import { BalanceGroupService } from './balance-group-service';
import { ReviewService, ReviewValidationError } from './review-service';

describe('Review route', () => {
  const session = signal<object | null>(null);
  const load = vi.fn();
  const history = vi.fn();
  const daily = vi.fn();
  const positions = vi.fn();
  const saveHolding = vi.fn();
  const cancelHolding = vi.fn();
  beforeEach(() => {
    session.set(null);
    load.mockReset().mockResolvedValue([]);
    daily.mockReset().mockResolvedValue([]);
    positions.mockReset().mockResolvedValue([]);
    history.mockReset().mockResolvedValue([]);
    saveHolding.mockReset();
    cancelHolding.mockReset();
    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideRouter(routes),
        {
          provide: HistoryService,
          useValue: {
            load: history,
            loadReviews: history,
            loadDaily: daily,
            loadPositions: positions,
            revision: signal(0),
          },
        },
        { provide: BalanceGroupService, useValue: { reserves: async () => new Map() } },
        { provide: Auth, useValue: { session, ready: Promise.resolve(), configured: true } },
      ],
    }).overrideComponent(Review, {
      set: {
        providers: [{ provide: ReviewService, useValue: { load, saveHolding, cancelHolding } }],
      },
    });
  });
  it('protects a deep link', async () => {
    await RouterTestingHarness.create('/review?view=balances');
    expect(TestBed.inject(Router).url).toBe('/sign-in');
    expect(document.title).toBe('Sign in · Fish.app');
    expect(load).not.toHaveBeenCalled();
  });

  it('shows the saved review heading while waiting without stealing focus', async () => {
    session.set({ user: { id: 'a' } });
    let finish!: (items: unknown[]) => void;
    load.mockReturnValueOnce(new Promise<unknown[]>((resolve) => (finish = resolve)));
    const harness = await RouterTestingHarness.create('/review?saved=one');
    const page = harness.routeNativeElement!;
    expect(document.title).toBe('Saved review · Fish.app');
    expect(page.querySelector('main h1')?.textContent).toContain('Saved review');
    expect(page.querySelector('.receipt, main input')).toBeNull();
    expect(page.querySelector('main [role=status]')?.textContent).toContain('Loading');
    const nav = page.querySelector<HTMLAnchorElement>('nav a')!;
    nav.focus();
    finish([{ name: 'Wallet', category: 'cash', currency: 'EUR', amount: 100 }]);
    await harness.fixture.whenStable();
    expect(page.querySelector('h1')?.textContent).toContain('Saved review');
    await vi.waitFor(() => expect(page.textContent).toContain('Wallet'));
    expect(page.querySelector('app-silk-state')).toBeNull();
    expect(document.activeElement).toBe(nav);
  });

  it('treats a missing receipt as a failed read without showing balances', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/review?saved=gone&currency=DZD');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('app-load-error h1')?.textContent).toContain('saved review');
    expect(page.querySelector('main header')).toBeNull();
    expect(page.querySelector('#asset')).toBeNull();
  });

  it('shows one error for a failed read, then an empty position without implying zero', async () => {
    session.set({ user: { id: 'a' } });
    daily.mockRejectedValueOnce(new Error());
    positions.mockRejectedValueOnce(new Error());
    history.mockRejectedValueOnce(new Error());
    const harness = await RouterTestingHarness.create('/review?currency=EUR');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelectorAll('h1')).toHaveLength(1);
    expect(page.querySelector('h1')?.textContent.trim()).toBe('We couldn’t load your net worth');
    expect(page.querySelector('app-load-error p')?.textContent).toBe(
      'Try again now or come back in a few minutes.',
    );
    expect(
      page.querySelector('.chart, .actions, .currency, .indicator, .receipt-amount'),
    ).toBeNull();
    const retry = page.querySelector<HTMLButtonElement>('app-load-error button')!;
    retry.focus();
    retry.click();
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(page.querySelector('h1'));
    expect(
      page.querySelector('.first-worth app-silk-state[data-state=empty]')?.textContent,
    ).toContain('Choose an asset or debt below. Save its value to see your net worth.');
    expect(page.querySelector('.subtotal, .indicator, .chart, app-silk-state img')).toBeNull();
    expect(page.querySelectorAll('.first-worth button')).toHaveLength(9);
    expect(page.textContent).not.toContain('View history');
    expect(page.textContent).not.toContain('0.00');
    await harness.navigateByUrl('/review?view=history&currency=EUR');
    await harness.fixture.whenStable();
    expect(page.querySelector('.history table')).toBeNull();
    expect(page.querySelector('.history a')?.getAttribute('href')).toBe(
      '/review?view=balances&currency=EUR',
    );
    expect(page.querySelector('.history app-silk-state')?.getAttribute('data-state')).toBe('empty');
  });

  it('opens each first balance in the selected currency and returns focus to the original choice', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/review?currency=DZD');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    for (const [category, label] of [
      ['bank', 'Bank account'],
      ['cash', 'Cash'],
      ['investment', 'Investment'],
      ['gold', 'Gold'],
      ['property', 'Property'],
      ['other', 'Other asset'],
      ['credit', 'Credit card balance'],
      ['long_term_debt', 'Loan or mortgage'],
      ['current_debt', 'Other short-term debt'],
    ]) {
      const selector = '#pick-' + category;
      const choice = page.querySelector<HTMLButtonElement>(selector)!;
      expect(choice.textContent).toContain(label);
      choice.click();
      await harness.fixture.whenStable();
      expect(page.querySelector('app-first-balance-choices')).toBeNull();
      const editor = page.querySelector('app-new-holding')!;
      expect(document.activeElement).toBe(editor.querySelector('input[name=name]'));
      expect(editor.querySelector<HTMLSelectElement>('[name=currency]')?.value).toBe('DZD');
      const type = editor.querySelector<HTMLSelectElement>('[name=category]')!;
      expect(type.value).toBe(category);
      type.selectedIndex = (type.selectedIndex + 1) % type.options.length;
      type.dispatchEvent(new Event('change'));
      await harness.fixture.whenStable();
      editor.querySelector<HTMLButtonElement>('.actions button:first-child')!.click();
      await harness.fixture.whenStable();
      expect(document.activeElement).toBe(page.querySelector(selector));
    }
    expect(saveHolding).not.toHaveBeenCalled();
  });

  it('replaces the first-use choices with the saved position and history after a retry', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/review?currency=EUR');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const click = async (selector: string) => {
      page.querySelector<HTMLButtonElement>(selector)!.click();
      await harness.fixture.whenStable();
    };
    await click('#pick-cash');
    const editor = page.querySelector('app-new-holding')!;
    for (const [name, value] of [
      ['name', 'Wallet'],
      ['amount', '125'],
    ]) {
      const input = editor.querySelector<HTMLInputElement>(`input[name=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    const currency = editor.querySelector<HTMLSelectElement>('select[name=currency]')!;
    currency.value = 'DZD';
    currency.dispatchEvent(new Event('change'));
    saveHolding
      .mockRejectedValueOnce(new Error('Response lost'))
      .mockResolvedValueOnce({ holding_id: 'wallet' });
    await click('app-new-holding .actions button:last-child');
    expect(page.querySelector('#new-save-error')?.textContent).toContain('Retry');
    expect(positions).toHaveBeenCalledOnce();
    const saved = {
      date: '2026-04-04',
      items: [{ ...wallet, amount: 12500, currency: 'DZD' }],
    };
    positions.mockResolvedValue([{ ...saved, id: 'current-DZD', current: true }]);
    daily.mockResolvedValue([{ ...saved, id: 'daily-DZD', daily: true }]);
    await click('app-new-holding .actions button:last-child');
    expect(saveHolding.mock.calls[1]).toEqual(saveHolding.mock.calls[0]);
    expect(TestBed.inject(Router).url).toBe('/review?currency=DZD');
    expect(page.querySelector('.first-worth, app-new-holding')).toBeNull();
    expect(page.querySelector('a[href="/review?view=history&currency=DZD"]')).toBeTruthy();
    expect(page.querySelector('.trend .receipt-amount')?.textContent).toContain('125.00');
    expect(page.querySelector('app-data-heading [role=status]')?.textContent).toContain(
      'Wallet saved.',
    );
    expect(page.querySelector('.snapshot')?.textContent).toContain('Based on 1 asset');
    expect(page.querySelector('.chart, .indicator')).toBeNull();
    expect(page.querySelector('app-breakdown')).toBeTruthy();
    expect(document.activeElement).toBe(page.querySelector('h1'));
  });

  it('keeps the dashboard for a recorded zero and for balances in another currency', async () => {
    session.set({ user: { id: 'a' } });
    const zero = { date: '2026-01-01', items: [{ ...wallet, amount: 0 }] };
    positions.mockResolvedValue([{ ...zero, id: 'current-EUR', current: true }]);
    daily.mockResolvedValue([{ ...zero, id: 'daily-EUR', daily: true }]);
    const harness = await RouterTestingHarness.create('/review?currency=EUR');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.first-worth')).toBeNull();
    expect(page.querySelector('.trend .receipt-amount')?.textContent).toContain('0.00');
    expect(
      page.querySelector('a[href="/review?view=history&currency=EUR"]')?.textContent,
    ).toContain('View history');
    await harness.navigateByUrl('/review?currency=DZD');
    await harness.fixture.whenStable();
    expect(page.querySelector('.first-worth')).toBeNull();
    expect(page.querySelector('.position-state')?.textContent).toContain('DZD');
    expect(page.textContent).not.toContain('View history');
  });

  it('keeps a saved receipt accessible only in its currency when it falls outside the chart', async () => {
    session.set({ user: { id: 'a' } });
    history.mockResolvedValue([{ id: 'receipt', date: '2026-02-01', items: [wallet] }]);
    positions.mockResolvedValue([
      { id: 'current-EUR', current: true, date: '2026-01-01', items: [] },
    ]);
    const harness = await RouterTestingHarness.create('/review?currency=EUR');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.chart')).toBeNull();
    expect(page.textContent).toContain('View history');
    await harness.navigateByUrl('/review?currency=DZD');
    await harness.fixture.whenStable();
    expect(page.textContent).not.toContain('View history');
  });

  it('counts distinct dates per currency and uses the final balance for each date', async () => {
    session.set({ user: { id: 'a' } });
    const entry = (day: string, amount: number, order = 1, currency = 'EUR') => ({
      id: currency + day + order,
      date: '2026-01-' + day,
      order,
      items: [{ ...wallet, currency, amount }],
    });
    history.mockResolvedValue([
      entry('01', 9000),
      entry('01', 12500, 2),
      entry('02', 15000),
      entry('02', 17500, 2),
      entry('01', 500, 1, 'DZD'),
      entry('01', 600, 2, 'DZD'),
    ]);
    const harness = await RouterTestingHarness.create('/review?currency=EUR');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.snapshot')?.textContent).toContain('+EUR 50.00 since 1 Jan 2026');
    expect(page.querySelector('.chart, .indicator')).toBeNull();
    await harness.navigateByUrl('/review?currency=DZD');
    await harness.fixture.whenStable();
    expect(page.querySelector('.current')?.textContent).toContain('DZD 6.00');
    expect(page.querySelector('.current')?.textContent).toContain('Based on 1 asset');
    expect(page.querySelector('.chart, .indicator')).toBeNull();
    expect(page.querySelector('.current')?.textContent).not.toContain('since');
  });

  it('keeps the same-day change prominent and labels the prior entry comparison in history', async () => {
    session.set({ user: { id: 'a' } });
    const days = [
      { id: 'first', daily: true, date: '2026-01-01', items: [wallet] },
      {
        id: 'second',
        daily: true,
        date: '2026-01-03',
        items: [{ ...wallet, amount: 0 }],
        lastSave: { previous: 100, resulting: 0 },
      },
    ];
    daily.mockResolvedValue(days);
    history.mockResolvedValue(days);
    positions.mockResolvedValue([
      { id: 'current-EUR', date: '2026-01-05', current: true, items: [wallet] },
    ]);
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.valuation-date')?.textContent).toContain('3 Jan 2026');
    expect(page.querySelector('.snapshot')?.textContent).toContain('−EUR 1.00 since last update');
    expect(page.querySelector('.chart')).toBeNull();
    await harness.navigateByUrl('/review?view=history');
    await harness.fixture.whenStable();
    expect(page.querySelector('.history thead')?.textContent).toContain('Change since prior date');
    expect(page.querySelector('.history tbody tr')?.textContent).toContain('−1,000.00');
  });

  it('restores the chart, indicators and last save comparison on the third date', async () => {
    session.set({ user: { id: 'a' } });
    daily.mockResolvedValue(
      ['01', '02', '03'].map((day) => ({
        id: day,
        daily: true,
        date: '2026-01-' + day,
        items: [wallet],
        lastSave: { previous: 99000, resulting: wallet.amount },
      })),
    );
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.snapshot')).toBeNull();
    expect(page.querySelector('.current')?.textContent).toContain('+EUR 10.00 since last update');
    expect(page.querySelector('.chart .series')).toBeTruthy();
    expect(page.querySelectorAll('.indicator')).toHaveLength(2);
  });

  it('waits for a successful retry before treating missing history as empty', async () => {
    session.set({ user: { id: 'a' } });
    daily.mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.first-worth')).toBeNull();
    page.querySelector<HTMLButtonElement>('app-data-heading button')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.first-worth')).toBeTruthy();
    expect(positions).toHaveBeenCalledOnce();
    expect(history).toHaveBeenCalledOnce();
  });

  it('starts the reads together and shows actions while the figures load', async () => {
    session.set({ user: { id: 'a' } });
    let finish!: (rows: unknown[]) => void;
    positions.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    daily.mockRejectedValueOnce(new Error('daily'));
    const harness = await RouterTestingHarness.create('/review');
    const page = harness.routeNativeElement!;
    expect(history).toHaveBeenCalledOnce();
    expect(daily).toHaveBeenCalledOnce();
    expect(positions).toHaveBeenCalledOnce();
    expect(positions.mock.calls[0][0]).toBe(daily.mock.calls[0][0]);
    expect(page.querySelector('app-data-heading h1')?.textContent).toContain('Net worth');
    expect(page.querySelector('app-data-heading button')).toBeNull();
    expect(page.querySelector('.actions a')).toBeTruthy();
    expect(page.querySelector('app-load-error')).toBeNull();
    finish([{ id: 'current-EUR', current: true, date: '2026-01-01', items: [wallet] }]);
    await harness.fixture.whenStable();
    expect(page.querySelector('.receipt-amount')?.textContent).toContain('1,000.00');
    expect(page.querySelector('app-data-heading button')).toBeTruthy();
  });

  it('keeps the current amount and actions available while the history is still loading', async () => {
    session.set({ user: { id: 'a' } });
    positions.mockResolvedValue([
      { id: 'current-EUR', current: true, date: '2026-01-01', items: [wallet] },
    ]);
    let finish!: (rows: unknown[]) => void;
    daily.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const harness = await RouterTestingHarness.create('/review');
    const page = harness.routeNativeElement!;
    await vi.waitFor(() =>
      expect(page.querySelector('.receipt-amount')?.textContent).toContain('1,000.00'),
    );
    expect(page.querySelector('.chart [role=status]')?.textContent).toContain('Loading history…');
    expect(page.querySelector('.gap, app-unavailable, app-data-heading button')).toBeNull();
    const actions = page.querySelector('.actions');
    expect(actions).toBeTruthy();
    expect(page.textContent).not.toContain('View history');
    finish([]);
    await harness.fixture.whenStable();
    expect(page.querySelector('.actions')).toBe(actions);
    expect(page.textContent).not.toContain('View history');
    expect(page.textContent).not.toContain('Loading history…');
  });

  it('keeps verified categories while current balances are pending without marking them failed', async () => {
    session.set({ user: { id: 'a' } });
    history.mockResolvedValue([{ id: 'old', date: '2025-01-01', items: [wallet], order: 1 }]);
    let finish!: (rows: unknown[]) => void;
    positions.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const harness = await RouterTestingHarness.create('/review');
    const page = harness.routeNativeElement!;
    await vi.waitFor(() =>
      expect(page.querySelector('.current')?.textContent).toContain('Loading balances…'),
    );
    await vi.waitFor(() =>
      expect(page.querySelector('.split dt')?.textContent).toContain('Liquid assets'),
    );
    expect(page.querySelector('.split dd app-pending-amount')).toBeTruthy();
    expect(page.querySelectorAll('.indicator app-pending-amount')).toHaveLength(2);
    expect(page.querySelector('.split')?.textContent).not.toContain('1,000');
    expect(page.querySelector('app-unavailable,.gap,app-data-heading button')).toBeNull();
    finish([{ id: 'current-EUR', current: true, date: '2026-01-01', items: [wallet] }]);
    await harness.fixture.whenStable();
    expect(
      page.querySelector(
        '.current app-pending-amount, .split app-pending-amount, .indicator app-pending-amount',
      ),
    ).toBeNull();
    expect(page.querySelector('.receipt-amount')?.textContent).toContain('1,000.00');
  });

  it('keeps current values when history fails and retries only the failed requests', async () => {
    session.set({ user: { id: 'a' } });
    positions.mockResolvedValue([
      { id: 'current-EUR', current: true, date: '2026-01-01', items: [wallet] },
    ]);
    history.mockRejectedValueOnce(new Error('offline'));
    daily.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const retry = page.querySelector<HTMLButtonElement>('app-data-heading button')!;
    expect(page.querySelectorAll('app-data-heading button')).toHaveLength(1);
    expect(page.querySelector('app-data-heading')?.textContent).toContain(
      'We couldn’t load everything.',
    );
    expect(page.querySelector('.chart .full')).toBeTruthy();
    expect(page.querySelector('.receipt-amount')?.textContent).toContain('1,000.00');
    expect(page.querySelector('.split dd')?.textContent).toContain('EUR 1,000.00');
    retry.focus();
    retry.click();
    retry.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('app-data-heading button')).toBe(retry);
    expect(document.activeElement).toBe(retry);
    expect(history).toHaveBeenCalledTimes(2);
    expect(daily).toHaveBeenCalledTimes(2);
    retry.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('app-data-heading button,.gap')).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('h1'));
    expect(daily).toHaveBeenCalledTimes(3);
    expect(history).toHaveBeenCalledTimes(2);
    expect(positions).toHaveBeenCalledOnce();
  });

  it('keeps dated categories but never promotes a dated balance to current on failure', async () => {
    session.set({ user: { id: 'a' } });
    history.mockResolvedValue([{ id: 'old', date: '2025-01-01', items: [wallet], order: 1 }]);
    positions.mockRejectedValueOnce(new Error('positions'));
    daily.mockRejectedValueOnce(new Error('daily'));
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.receipt-amount app-unavailable')).toBeTruthy();
    await vi.waitFor(() =>
      expect(page.querySelector('.split dt')?.textContent).toContain('Liquid assets'),
    );
    expect(page.querySelector('.split dd app-unavailable')).toBeTruthy();
    expect(page.querySelector('.chart .gap[aria-label="Recent history unavailable"]')).toBeTruthy();
    expect(page.querySelectorAll('.indicator [aria-label=Unavailable]')).toHaveLength(2);
    expect(page.querySelector('.current')?.textContent).not.toMatch(/1,000|No balances/);
    expect(page.querySelector('.split')?.textContent).not.toMatch(/1,000|No liabilities/);
    expect(page.querySelector('app-silk-state,app-load-error')).toBeNull();
  });

  it('uses the verified daily valuation after cutover and preserves the active currency on retry', async () => {
    session.set({ user: { id: 'a' } });
    const dinar = { ...wallet, currency: 'DZD', amount: 32500 };
    positions.mockResolvedValue([
      {
        id: 'current-DZD',
        current: true,
        date: '2026-01-01',
        items: [{ ...dinar, amount: 12500 }],
      },
    ]);
    daily.mockResolvedValue([
      {
        id: 'daily-DZD',
        daily: true,
        date: '2025-02-01',
        items: [dinar],
        lastSave: { previous: 30000, resulting: 32500 },
      },
    ]);
    history.mockRejectedValueOnce(new Error('reviews'));
    const harness = await RouterTestingHarness.create('/review?currency=DZD');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.current')?.textContent).toContain('DZD 325.00');
    expect(page.querySelector('.current')?.textContent).toContain('+DZD 25.00');
    expect(
      page.querySelector('.chart .gap[aria-label="Earlier history unavailable"]'),
    ).toBeTruthy();
    page.querySelector<HTMLButtonElement>('app-data-heading button')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.gap,app-data-heading button')).toBeNull();
    expect(page.querySelector('.currency [aria-current=true]')?.textContent).toContain('DZD');
    expect(positions).toHaveBeenCalledOnce();
    expect(daily).toHaveBeenCalledOnce();
  });

  it('restores the history table after a successful retry', async () => {
    session.set({ user: { id: 'a' } });
    history.mockRejectedValueOnce(new Error());
    const harness = await RouterTestingHarness.create('/review?view=history');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('app-load-error h1')?.textContent).toContain(
      'your net worth history',
    );
    expect(page.querySelector('.history table')).toBeNull();
    page.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.history app-silk-state')?.getAttribute('data-state')).toBe('empty');
  });

  it('keeps a recorded zero and a missing currency distinct from first use', async () => {
    session.set({ user: { id: 'a' } });
    history.mockResolvedValue([
      { id: 'current-EUR', current: true, date: '2026-12-01', items: [{ ...wallet, amount: 0 }] },
    ]);
    const harness = await RouterTestingHarness.create('/review?currency=EUR');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.receipt-amount')?.textContent).toContain('0.00');
    expect(page.querySelector('app-silk-state')).toBeNull();
    await harness.navigateByUrl('/review?currency=DZD');
    await harness.fixture.whenStable();
    expect(page.textContent).toContain('No balances recorded in DZD');
    expect(page.querySelector('app-silk-state')).toBeNull();
  });

  it('keeps focus on Review across retry and repeated failure', async () => {
    session.set({ user: { id: 'a' } });
    load.mockRejectedValueOnce(new Error()).mockRejectedValueOnce(new Error());
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const retry = page.querySelector<HTMLButtonElement>('app-load-error button')!;
    retry.focus();
    retry.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('h1')?.textContent).toContain('your balances');
    expect(document.activeElement).toBe(retry);
    expect(retry.textContent.trim()).toBe('Try again');
    expect(page.querySelector('app-load-error p')?.textContent).toBe(
      'Try again now or come back in a few minutes.',
    );
    retry.click();
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(page.querySelector('h1'));
    expect(page.textContent).toContain('Add asset');
    expect(page.querySelectorAll('.first-balance app-silk-state')).toHaveLength(2);
    expect(page.querySelector('.archive, .ledger-head, app-silk-state img')).toBeNull();
  });

  it('filters balances by currency and defaults a new holding to the selected currency', async () => {
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue([
      {
        holding_id: 'eur',
        name: 'Euro wallet',
        category: 'cash',
        currency: 'EUR',
        amount: 100,
        due: null,
      },
      {
        holding_id: 'dzd',
        name: 'Dinar wallet',
        category: 'cash',
        currency: 'DZD',
        amount: 200,
        due: null,
      },
    ]);
    const harness = await RouterTestingHarness.create('/review?view=balances&currency=DZD');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('app-holding-row .amount')?.textContent).toContain('DZD 2.00');
    expect(page.textContent).toContain('Dinar wallet');
    expect(page.textContent).not.toContain('Euro wallet');
    page.querySelector<HTMLButtonElement>('#asset .add')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector<HTMLSelectElement>('app-new-holding [name=currency]')?.value).toBe(
      'DZD',
    );
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      await harness.navigateByUrl('/review?view=balances&currency=EUR');
      await harness.fixture.whenStable();
      expect(page.querySelector('app-new-holding')).toBeNull();
      expect(page.textContent).toContain('Euro wallet');
      expect(page.textContent).not.toContain('Dinar wallet');
    } finally {
      confirm.mockRestore();
    }
  });

  it('announces errors for an untouched row on submit', async () => {
    session.set({ user: { email: 'demo@example.test' } });
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('#asset button')!.click();
    await harness.fixture.whenStable();
    page.querySelector<HTMLButtonElement>('app-new-holding .actions button:last-child')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Enter a name');
    const name = page.querySelector<HTMLInputElement>('[formcontrolname=name]')!;
    expect(document.activeElement).toBe(name);
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(name.getAttribute('aria-describedby')!)?.textContent).toContain(
      'Enter a name',
    );
  });

  it('opens the new editor at Type without adding a holding and cancels independently', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    for (const section of ['asset', 'debt', 'asset']) {
      const group = page.querySelector('#' + section)!;
      group.querySelector<HTMLButtonElement>('.add')!.click();
      await harness.fixture.whenStable();
      const editor = group.querySelector('app-new-holding')!;
      expect(page.querySelector('app-silk-state')).toBeNull();
      expect(document.activeElement).toBe(editor.querySelector('select[name=category]'));
      expect(page.querySelector('app-holding-row')).toBeNull();
      const type = editor.querySelector<HTMLSelectElement>('select[name=category]')!;
      type.dispatchEvent(new Event('blur'));
      await harness.fixture.whenStable();
      expect(editor.querySelector('[role=alert]')).toBeNull();
      editor.querySelector<HTMLButtonElement>('.actions button:first-child')!.click();
      await harness.fixture.whenStable();
      expect(group.querySelector('app-new-holding')).toBeNull();
      expect(document.activeElement).toBe(group.querySelector('.add'));
    }
    expect(saveHolding).not.toHaveBeenCalled();
  });

  it('keeps field focus through pointer press and submits only on activation', async () => {
    const { harness, page, editor, fill } = await openWallet();
    await fill('amount', '');
    const amount = editor.querySelector<HTMLInputElement>('input[name=amount]')!;
    const cancel = editor.querySelector<HTMLButtonElement>('.actions button:first-child')!;
    amount.focus();
    expect(
      cancel.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true })),
    ).toBe(false);
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(amount);
    expect(editor.querySelector('#update-error-amount')).toBeNull();
    expect(saveHolding).not.toHaveBeenCalled();
    cancel.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('app-update-holding')).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('.update'));
  });

  it('saves an explicit zero cash balance independently and retries the same request', async () => {
    session.set({ user: { id: 'a' } });
    saveHolding
      .mockRejectedValueOnce(new Error('Response lost'))
      .mockResolvedValueOnce({ holding_id: 'wallet', previous_net: null, resulting_net: 0 });
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('#asset .add')!.click();
    await harness.fixture.whenStable();
    const editor = page.querySelector('app-new-holding')!;
    for (const [name, value] of [
      ['name', 'Wallet'],
      ['amount', '0'],
    ]) {
      const input = editor.querySelector<HTMLInputElement>(`input[name=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    const button = editor.querySelector<HTMLButtonElement>('.actions button:last-child')!;
    button.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('#new-save-error')?.textContent).toContain('Retry');
    expect(page.querySelector('.first-total')).toBeNull();
    load.mockResolvedValue([
      {
        holding_id: 'wallet',
        category: 'cash',
        currency: 'EUR',
        name: 'Wallet',
        amount: 0,
        due: null,
        entry_id: 'entry',
        valuation_date: '2026-12-23',
      },
    ]);
    button.click();
    await harness.fixture.whenStable();
    expect(saveHolding).toHaveBeenCalledTimes(2);
    expect(saveHolding.mock.calls[0]).toEqual(saveHolding.mock.calls[1]);
    expect(saveHolding.mock.calls[0][1]).toMatchObject({
      name: 'Wallet',
      amount: 0,
      currency: 'EUR',
    });
    expect(page.querySelector('app-new-holding')).toBeNull();
    expect(page.querySelector('app-holding-row')?.textContent).toContain('Wallet');
    expect(page.querySelector('app-holding-row .amount')?.textContent).toContain('EUR 0.00');
    expect(page.querySelector('.first-total')?.textContent).toContain('EUR 0.00');
    expect(page.querySelector('.first-total a')?.getAttribute('href')).toBe('/?currency=EUR');
    expect(TestBed.inject(Router).url).toBe('/review?view=balances');
  });

  it('reconciles a possibly committed asset when cancelling after a lost response', async () => {
    session.set({ user: { id: 'a' } });
    saveHolding.mockRejectedValueOnce(new Error('Response lost'));
    cancelHolding
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce({ holding_id: 'cash', previous_net: null, resulting_net: 1200 });
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('#asset .add')!.click();
    await harness.fixture.whenStable();
    const editor = page.querySelector('app-new-holding')!;
    for (const [name, value] of [
      ['name', 'Cash'],
      ['amount', '12'],
    ]) {
      const input = editor.querySelector<HTMLInputElement>(`input[name=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    editor.querySelector<HTMLButtonElement>('.actions button:last-child')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('#new-save-error')).not.toBeNull();
    load.mockResolvedValue([
      {
        holding_id: 'cash',
        category: 'cash',
        currency: 'EUR',
        name: 'Cash',
        amount: 1200,
        due: null,
        entry_id: 'entry',
        valuation_date: '2026-12-23',
      },
    ]);
    editor.querySelector<HTMLButtonElement>('.actions button:first-child')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('app-new-holding')).not.toBeNull();
    expect(page.querySelector('#new-save-error')).not.toBeNull();
    editor.querySelector<HTMLButtonElement>('.actions button:first-child')!.click();
    await harness.fixture.whenStable();
    expect(cancelHolding.mock.calls[0]).toEqual(cancelHolding.mock.calls[1]);
    expect(page.querySelector('app-new-holding')).toBeNull();
    expect(page.querySelector('app-holding-row .amount')?.textContent).toContain('EUR 12.00');
    expect(saveHolding).toHaveBeenCalledOnce();
    expect(page.textContent).toContain('Cash was already saved');
  });

  it('clears the checklist on session loss', async () => {
    session.set({ user: { email: 'demo@example.test' } });
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.textContent).toContain('Add asset');
    session.set(null);
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.textContent).not.toContain('Add asset');
    expect(TestBed.inject(Router).url).toBe('/sign-in');
  });

  it('discards the old draft when another tab switches owners', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('#asset button')!.click();
    await harness.fixture.whenStable();
    session.set({ user: { id: 'b' } });
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.querySelector('app-new-holding')).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  const wallet = {
    holding_id: 'wallet',
    category: 'cash',
    currency: 'EUR',
    name: 'Wallet',
    amount: 100000,
    due: null,
    entry_id: 'first',
    valuation_date: '2025-01-01',
    is_closure: false,
  };
  async function openWallet(holding: Omit<typeof wallet, 'due'> & { due: number | null } = wallet) {
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue([holding]);
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('.update')!.click();
    await harness.fixture.whenStable();
    const editor = page.querySelector('app-update-holding')!;
    const fill = async (name: string, value: string) => {
      const field = editor.querySelector<HTMLInputElement>('input[name=' + name + ']')!;
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      await harness.fixture.whenStable();
    };
    const submit = async () => {
      editor.querySelector<HTMLButtonElement>('.actions button:last-child')!.click();
      await harness.fixture.whenStable();
    };
    return { harness, page, editor, fill, submit };
  }

  it('refreshes an idle review before opening an editor on the next day', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    try {
      const { harness, page } = await openWallet();
      page
        .querySelector<HTMLButtonElement>('app-update-holding .actions button:first-child')!
        .click();
      await harness.fixture.whenStable();
      vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
      load.mockResolvedValue([{ ...wallet, entry_id: 'tomorrow', amount: 150000 }]);
      page.querySelector<HTMLButtonElement>('.update')!.click();
      await harness.fixture.whenStable();
      expect(load).toHaveBeenLastCalledWith('2026-12-24', undefined);
      expect(page.querySelector<HTMLInputElement>('input[name=amount]')!.value).toBe('1500.00');
      expect(page.querySelector<HTMLInputElement>('input[name=valuationDate]')!.value).toBe(
        '2026-12-24',
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('refreshes a draft across midnight without sending an unreviewed save', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    try {
      const { page, fill, submit } = await openWallet();
      await fill('amount', '1200');
      vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
      await submit();
      expect(saveHolding).not.toHaveBeenCalled();
      expect(page.querySelector<HTMLInputElement>('input[name=valuationDate]')!.value).toBe(
        '2026-12-24',
      );
      expect(page.querySelector<HTMLInputElement>('input[name=amount]')!.value).toBe('1200');
      saveHolding.mockResolvedValue({
        holding_id: 'wallet',
        entry_id: 'second',
        previous_net: 100000,
        resulting_net: 120000,
        affects_current: true,
      });
      await submit();
      expect(saveHolding.mock.calls[0][0]).toBe('2026-12-24');
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores a late midnight refresh when the original draft has been excluded', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    try {
      const { harness, page } = await openWallet();
      page.querySelector<HTMLButtonElement>('.start-related')!.click();
      await harness.fixture.whenStable();
      let finish!: (items: unknown[]) => void;
      const refresh = new Promise<unknown[]>((resolve) => (finish = resolve));
      load.mockReturnValueOnce(refresh);
      vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
      window.dispatchEvent(new Event('focus'));
      expect(load).toHaveBeenLastCalledWith('2026-12-24');
      document.querySelector<HTMLButtonElement>('.picker .actions button')!.click();
      await harness.fixture.whenStable();
      const amount = page.querySelector<HTMLInputElement>('app-new-holding input[name=amount]')!;
      amount.value = '725';
      amount.dispatchEvent(new Event('input', { bubbles: true }));
      page.querySelector<HTMLButtonElement>('[aria-label="Exclude Wallet"]')!.click();
      await harness.fixture.whenStable();
      finish([wallet]);
      await refresh;
      harness.detectChanges();
      await harness.fixture.whenStable();
      expect(page.querySelector('app-update-holding')).toBeNull();
      expect(
        page.querySelector<HTMLInputElement>('app-new-holding input[name=amount]')?.value,
      ).toBe('725');
      expect(saveHolding).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('preserves an explicit historical date and typed value when another tab saves across midnight', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    try {
      const { harness, page, fill, submit } = await openWallet();
      await fill('valuationDate', '2026-12-22');
      await fill('amount', '1200');
      vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
      const current = {
        ...wallet,
        entry_id: 'tomorrow',
        amount: 150000,
        valuation_date: '2026-12-24',
      };
      load.mockImplementation((date: string) =>
        Promise.resolve([date === '2026-12-24' ? current : wallet]),
      );
      await submit();
      expect(saveHolding).not.toHaveBeenCalled();
      expect(page.querySelector('app-holding-row .amount')?.textContent).toContain('1,500.00');
      page.querySelector<HTMLButtonElement>('.reconcile')!.click();
      await harness.fixture.whenStable();
      expect(page.querySelector<HTMLInputElement>('input[name=amount]')!.value).toBe('1200');
      expect(page.querySelector<HTMLInputElement>('input[name=valuationDate]')!.value).toBe(
        '2026-12-22',
      );
      saveHolding.mockResolvedValue({
        holding_id: 'wallet',
        entry_id: 'earlier',
        previous_net: 150000,
        resulting_net: 150000,
        affects_current: false,
      });
      await submit();
      expect(saveHolding.mock.calls[0][1]).toMatchObject({
        expected_entry_id: 'tomorrow',
        expected_date_entry_id: 'first',
        valuation_date: '2026-12-22',
        amount: 120000,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('retries an uncertain request across midnight with its original intent and fresh as-of date', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    try {
      const { fill, submit } = await openWallet();
      await fill('amount', '1200');
      saveHolding.mockRejectedValueOnce(new Error('Connection lost'));
      await submit();
      vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
      saveHolding.mockResolvedValue({
        holding_id: 'wallet',
        entry_id: 'saved',
        previous_net: 100000,
        resulting_net: 120000,
        affects_current: true,
      });
      await submit();
      expect(saveHolding.mock.calls[1]).toEqual([
        '2026-12-24',
        ...saveHolding.mock.calls[0].slice(1),
      ]);
      expect(load).toHaveBeenLastCalledWith('2026-12-24');
    } finally {
      vi.useRealTimers();
    }
  });

  it('refreshes a rejected new asset across midnight before accepting the correction', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    try {
      const { harness, page } = await openWallet();
      page
        .querySelector<HTMLButtonElement>('app-update-holding .actions button:first-child')!
        .click();
      await harness.fixture.whenStable();
      page.querySelector<HTMLButtonElement>('#asset .add')!.click();
      await harness.fixture.whenStable();
      const editor = page.querySelector('app-new-holding')!;
      const fill = (name: string, value: string) => {
        const field = editor.querySelector<HTMLInputElement>('input[name=' + name + ']')!;
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      };
      const save = editor.querySelector<HTMLButtonElement>('.actions button:last-child')!;
      fill('name', 'Cash');
      fill('amount', '90071992547409.91');
      saveHolding.mockRejectedValueOnce(
        new ReviewValidationError('The total exceeds the supported amount.'),
      );
      save.click();
      await harness.fixture.whenStable();
      vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
      window.dispatchEvent(new Event('focus'));
      await harness.fixture.whenStable();
      expect(editor.querySelector<HTMLInputElement>('input[name=valuationDate]')!.value).toBe(
        '2026-12-24',
      );
      expect(editor.textContent).toContain('The day changed');
      fill('amount', '45');
      saveHolding.mockResolvedValue({ holding_id: 'cash', affects_current: true });
      save.click();
      await harness.fixture.whenStable();
      expect(saveHolding.mock.calls[1][1]).toMatchObject({
        name: 'Cash',
        amount: 4500,
        valuation_date: '2026-12-24',
      });
      expect(saveHolding.mock.calls[1][2]).not.toBe(saveHolding.mock.calls[0][2]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('refreshes the editor when a rejection arrives after midnight', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    try {
      const { harness, editor, fill } = await openWallet();
      await fill('amount', '1200');
      let reject!: (error: Error) => void;
      saveHolding.mockReturnValueOnce(new Promise((_, fail) => (reject = fail)));
      editor.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
      reject(new ReviewValidationError('Check the amount.'));
      await harness.fixture.whenStable();
      expect(editor.querySelector<HTMLInputElement>('input[name=valuationDate]')!.value).toBe(
        '2026-12-24',
      );
      expect(editor.querySelector<HTMLInputElement>('input[name=amount]')!.value).toBe('1200');
      expect(editor.textContent).toContain('The day changed');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a chosen historical date after rejection and refreshes before retrying', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    try {
      const { editor, fill, submit } = await openWallet();
      await fill('valuationDate', '2026-12-22');
      await fill('amount', '1200');
      saveHolding.mockRejectedValueOnce(new ReviewValidationError('Check the amount.'));
      await submit();
      vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
      await submit();
      expect(saveHolding).toHaveBeenCalledOnce();
      expect(editor.querySelector<HTMLInputElement>('input[name=valuationDate]')!.value).toBe(
        '2026-12-22',
      );
      expect(editor.querySelector<HTMLInputElement>('input[name=amount]')!.value).toBe('1200');
      saveHolding.mockResolvedValue({ holding_id: 'wallet', affects_current: false });
      await submit();
      expect(saveHolding.mock.calls[1][1]).toMatchObject({
        valuation_date: '2026-12-22',
        amount: 120000,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('allows correcting a rejected closure after the month changes', async () => {
    vi.setSystemTime(new Date(2026, 10, 30, 23, 59));
    try {
      const { harness, page } = await openWallet();
      page
        .querySelector<HTMLButtonElement>('app-update-holding .actions button:first-child')!
        .click();
      await harness.fixture.whenStable();
      page.querySelector<HTMLButtonElement>('.close')!.click();
      await harness.fixture.whenStable();
      const editor = page.querySelector('app-update-holding')!;
      const final = editor.querySelector<HTMLInputElement>('input[name=finalAmount]')!;
      final.value = '0';
      final.dispatchEvent(new Event('input', { bubbles: true }));
      saveHolding.mockRejectedValueOnce(
        new ReviewValidationError('Closure conflicts with savings activity', 'closure'),
      );
      editor.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await harness.fixture.whenStable();
      vi.setSystemTime(new Date(2026, 11, 1, 0, 1));
      window.dispatchEvent(new Event('focus'));
      await harness.fixture.whenStable();
      expect(editor.querySelector<HTMLInputElement>('input[name=closedOn]')!.max).toBe(
        '2026-12-01',
      );
      expect(editor.querySelector<HTMLInputElement>('input[name=closedOn]')!.value).toBe(
        '2026-12-01',
      );
      expect(final.value).toBe('0');
      saveHolding.mockResolvedValue({ holding_id: 'wallet', affects_current: true });
      editor.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await harness.fixture.whenStable();
      expect(saveHolding.mock.calls[1][1]).toMatchObject({
        is_closure: true,
        valuation_date: '2026-12-01',
        amount: 0,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the original retry intent when the write succeeds but the refresh fails', async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59));
    try {
      const { editor, fill, submit } = await openWallet();
      await fill('amount', '1500');
      saveHolding.mockResolvedValue({ holding_id: 'wallet', affects_current: true });
      load.mockRejectedValueOnce(new Error('Refresh lost'));
      await submit();
      expect(
        editor.querySelector<HTMLInputElement>('input[name=amount]')!.matches(':disabled'),
      ).toBe(true);
      vi.setSystemTime(new Date(2026, 11, 24, 0, 1));
      await submit();
      expect(saveHolding.mock.calls[1]).toEqual([
        '2026-12-24',
        ...saveHolding.mock.calls[0].slice(1),
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('loads dated debt defaults and keeps a deliberately edited amount across a refresh', async () => {
    const loan = { ...wallet, category: 'long_term_debt', due: 10000 };
    const { editor, fill, submit, harness } = await openWallet(loan);
    const amount = editor.querySelector<HTMLInputElement>('[name=amount]')!;
    const due = editor.querySelector<HTMLInputElement>('[name=due]')!;
    load.mockResolvedValueOnce([{ ...loan, amount: 120000, due: 30000, entry_id: 'prior' }]);
    const today = editor.querySelector<HTMLInputElement>('[name=valuationDate]')!.value;
    await fill('valuationDate', '2024-06-01');
    expect(amount.value).toBe('1200.00');
    expect(due.value).toBe('300.00');
    await fill('valuationDate', today);
    await fill('amount', '850');
    saveHolding.mockRejectedValueOnce(new ReviewValidationError('Balance changed', 'stale'));
    load.mockResolvedValue([{ ...loan, due: 20000, entry_id: 'newer' }]);
    await submit();
    editor.querySelector<HTMLButtonElement>('.reconcile')!.click();
    await harness.fixture.whenStable();
    expect(amount.value).toBe('850');
    expect(due.value).toBe('200.00');
  });

  it('distinguishes an absent earlier currency total from a recorded zero', async () => {
    const { editor, fill } = await openWallet();
    load.mockResolvedValueOnce([{ ...wallet, holding_id: 'dzd', currency: 'DZD', amount: 0 }]);
    await fill('valuationDate', '2024-06-01');
    expect(editor.querySelector<HTMLInputElement>('[name=amount]')!.value).toBe('');
    await fill('amount', '1000');
    expect(editor.querySelector('.preview')?.textContent).not.toContain('Change in net worth');
    expect(editor.querySelector('.preview')?.textContent).not.toContain('Net worth before saving');
    load.mockResolvedValueOnce([{ ...wallet, amount: 0 }]);
    await fill('valuationDate', '2024-06-02');
    expect(editor.querySelector('.preview')?.textContent).toContain('EUR 0.00');
    expect(editor.querySelector('.preview')?.textContent).toContain('+EUR 1,000.00');
  });

  it('restores focus to the update and closure actions when cancelling', async () => {
    const { harness, page } = await openWallet();
    const cancel = async () => {
      page
        .querySelector<HTMLButtonElement>('app-update-holding .actions button:first-child')!
        .click();
      await harness.fixture.whenStable();
    };
    await cancel();
    page.querySelector<HTMLButtonElement>('.update')!.click();
    await harness.fixture.whenStable();
    await cancel();
    expect(document.activeElement).toBe(page.querySelector('.update'));
    page.querySelector<HTMLButtonElement>('app-holding-row .close')!.click();
    await harness.fixture.whenStable();
    await cancel();
    expect(document.activeElement).toBe(page.querySelector('app-holding-row .close'));
  });

  it('distinguishes namesakes in the editor and save status', async () => {
    const first = { ...wallet, holding_id: 'aaaaaaaa-aaaa' };
    const second = { ...wallet, holding_id: 'bbbbbbbb-bbbb', entry_id: 'second' };
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue([first, second]);
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('#holding-bbbbbbbb-bbbb .update')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('app-update-holding .identity')?.textContent).toContain(
      'Wallet · bbbbbbbb',
    );
    const amount = page.querySelector<HTMLInputElement>('app-update-holding input[name=amount]')!;
    amount.value = '1200';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    saveHolding.mockResolvedValue({
      holding_id: second.holding_id,
      entry_id: 'changed',
      previous_net: 200000,
      resulting_net: 220000,
      affects_current: true,
    });
    page.querySelector<HTMLButtonElement>('app-update-holding button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.save-status')?.textContent).toContain('Wallet · bbbbbbbb saved.');
  });

  it('restores the earlier correction action within a closed liability', async () => {
    const closed = {
      ...wallet,
      category: 'long_term_debt',
      amount: 0,
      is_closure: true,
      valuation_date: '2026-05-01',
    };
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue([closed]);
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLElement>('.archive summary')!.click();
    page.querySelector<HTMLButtonElement>('.history-action')!.click();
    await harness.fixture.whenStable();
    document.querySelector<HTMLButtonElement>('.correct')!.click();
    await harness.fixture.whenStable();
    page
      .querySelector<HTMLButtonElement>('app-update-holding .actions button:first-child')!
      .click();
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(page.querySelector('.history-action'));
  });

  it('updates just the selected balance and shows the preview before saving', async () => {
    const { page, editor, fill, submit } = await openWallet();
    expect(page.querySelector('app-holding-row .amount')?.textContent).toContain('1,000.00');
    expect(document.activeElement?.getAttribute('name')).toBe('amount');
    await fill('amount', '1500');
    expect(editor.querySelector('.preview')?.textContent).toContain('EUR 1,500.00');
    expect(editor.querySelector('.preview')?.textContent).toContain('+EUR 500.00');
    expect(page.querySelector('app-holding-row .amount')?.textContent).toContain('1,000.00');
    load.mockResolvedValue([{ ...wallet, amount: 150000, entry_id: 'second' }]);
    saveHolding.mockResolvedValue({
      holding_id: 'wallet',
      entry_id: 'second',
      previous_net: 100000,
      resulting_net: 150000,
      affects_current: true,
    });
    await submit();
    expect(saveHolding).toHaveBeenCalledOnce();
    expect(saveHolding.mock.calls[0][1]).toMatchObject({
      holding_id: 'wallet',
      expected_entry_id: 'first',
      expected_date_entry_id: 'first',
      amount: 150000,
    });
    expect(page.querySelector('app-holding-row .amount')?.textContent).toContain('1,500.00');
    expect(page.querySelector('app-update-holding')).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('.update'));
    expect(page.textContent).not.toContain('Save review');
  });

  it('requires confirmation for unchanged balances and lets Cancel discard only the edit', async () => {
    const { page, editor, fill, submit, harness } = await openWallet();
    await submit();
    expect(saveHolding).not.toHaveBeenCalled();
    const checkbox = editor.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    expect(checkbox.getAttribute('aria-invalid')).toBe('true');
    checkbox.click();
    await harness.fixture.whenStable();
    expect(checkbox.checked).toBe(true);
    await fill('amount', '1500');
    editor.querySelector<HTMLButtonElement>('.actions button:first-child')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('app-holding-row .amount')?.textContent).toContain('1,000.00');
    expect(page.querySelector('app-update-holding')).toBeNull();
    expect(saveHolding).not.toHaveBeenCalled();
  });

  it('loads earlier values, keeps today unchanged, and saves with both expected versions', async () => {
    const { editor, page, fill, submit } = await openWallet();
    load.mockResolvedValueOnce([
      { ...wallet, entry_id: 'earlier', amount: 80000, valuation_date: '2024-01-01' },
    ]);
    await fill('valuationDate', '2024-06-01');
    await fill('amount', '900');
    expect(editor.textContent).toContain('EUR 800.00');
    expect(editor.textContent).toContain('EUR 900.00');
    expect(editor.textContent).toContain('+EUR 100.00');
    expect(editor.textContent).toContain("Today's balance will stay EUR 1,000.00");
    saveHolding.mockResolvedValue({
      holding_id: 'wallet',
      entry_id: 'historical',
      previous_net: 100000,
      resulting_net: 100000,
      affects_current: false,
    });
    await submit();
    expect(saveHolding.mock.calls[0][1]).toMatchObject({
      expected_entry_id: 'first',
      expected_date_entry_id: 'earlier',
      valuation_date: '2024-06-01',
      amount: 90000,
    });
    expect(page.textContent).toContain('Earlier balance saved');
  });

  it('prefills dated gold weight, requires value confirmation and preserves the current position', async () => {
    const gold = { ...wallet, category: 'gold', name: 'Gold', weight_mg: 20000 };
    const { harness, page, editor, fill, submit } = await openWallet(gold);
    const weight = editor.querySelector<HTMLInputElement>('input[name=weightGrams]')!;
    expect(weight.value).toBe('20');
    load.mockResolvedValueOnce([
      {
        ...gold,
        entry_id: 'earlier',
        amount: 80000,
        valuation_date: '2024-01-01',
        weight_mg: 31103,
      },
    ]);
    await fill('valuationDate', '2024-06-01');
    expect(weight.value).toBe('31.103');
    await fill('weightGrams', '25,001');
    await fill('amount', '900');
    await submit();
    expect(saveHolding).not.toHaveBeenCalled();
    expect(editor.textContent).toContain('Confirm the total value for this weight and date.');
    editor.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await harness.fixture.whenStable();
    saveHolding.mockResolvedValue({
      holding_id: gold.holding_id,
      entry_id: 'historical',
      previous_net: 100000,
      resulting_net: 100000,
      affects_current: false,
    });
    await submit();
    expect(saveHolding.mock.calls[0][1]).toMatchObject({
      expected_entry_id: 'first',
      expected_date_entry_id: 'earlier',
      valuation_date: '2024-06-01',
      amount: 90000,
      weight_mg: 25001,
      confirmed_weight: true,
    });
    expect(page.querySelector('app-holding-row')?.textContent).toContain('Weight · 20 g');
  });

  it('shows a stale balance and retains the typed amount until the user refreshes and reviews', async () => {
    const { harness, page, editor, fill, submit } = await openWallet();
    await fill('amount', '1500');
    const refreshed = { ...wallet, entry_id: 'newer', amount: 125000 };
    load.mockResolvedValue([refreshed]);
    saveHolding.mockRejectedValueOnce(new ReviewValidationError('This holding changed.', 'stale'));
    await submit();
    expect(editor.querySelector('.identity')?.textContent).toContain('1,250.00');
    expect(editor.querySelector('.preview')).toBeNull();
    expect(editor.querySelector<HTMLInputElement>('input[name=amount]')?.value).toBe('1500');
    expect(editor.querySelector<HTMLButtonElement>('button[type=submit]')?.disabled).toBe(true);
    editor.querySelector<HTMLButtonElement>('.reconcile')!.click();
    await harness.fixture.whenStable();
    expect(editor.querySelector<HTMLInputElement>('input[name=amount]')?.value).toBe('1500');
    expect(editor.querySelector('.preview')?.textContent).toContain('+EUR 250.00');
    saveHolding.mockResolvedValue({
      holding_id: 'wallet',
      entry_id: 'latest',
      previous_net: 125000,
      resulting_net: 150000,
      affects_current: true,
    });
    load.mockResolvedValue([{ ...refreshed, amount: 150000 }]);
    await submit();
    expect(saveHolding.mock.calls[1][1]).toMatchObject({
      expected_entry_id: 'newer',
      expected_date_entry_id: 'newer',
      amount: 150000,
    });
    expect(saveHolding.mock.calls[1][2]).not.toBe(saveHolding.mock.calls[0][2]);
  });

  it('protects an open editor during navigation and unload and clears state after sign-out', async () => {
    const { harness, page, fill } = await openWallet();
    await fill('amount', '1500');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false);
      await harness.navigateByUrl('/');
      expect(TestBed.inject(Router).url).toBe('/review?view=balances');
      await harness.navigateByUrl('/review?view=breakdown');
      expect(TestBed.inject(Router).url).toBe('/review?view=balances');
      await harness.navigateByUrl('/review?view=balances&currency=DZD');
      expect(TestBed.inject(Router).url).toBe('/review?view=balances');
      await harness.navigateByUrl('/review?saved=old');
      expect(TestBed.inject(Router).url).toBe('/review?view=balances');
      expect(page.querySelector<HTMLInputElement>('input[name=amount]')?.value).toBe('1500');
      session.set(null);
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/sign-in');
    } finally {
      confirm.mockRestore();
    }
  });

  it('closes an asset independently and retains its final balance and a zero net worth', async () => {
    const { harness, page } = await openWallet();
    page
      .querySelector<HTMLButtonElement>('app-update-holding .actions button:first-child')!
      .click();
    await harness.fixture.whenStable();
    page.querySelector<HTMLButtonElement>('button[aria-label="Close asset Wallet"]')!.click();
    await harness.fixture.whenStable();
    const final = page.querySelector<HTMLInputElement>('input[name=finalAmount]')!;
    final.value = '75';
    final.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.fixture.whenStable();
    expect(page.querySelector('.preview')?.textContent).toContain('−EUR 1,000.00');
    saveHolding.mockResolvedValue({
      holding_id: 'wallet',
      entry_id: 'closed',
      previous_net: 100000,
      resulting_net: 0,
      affects_current: true,
    });
    load.mockResolvedValue([{ ...wallet, amount: 7500, is_closure: true, entry_id: 'closed' }]);
    page.querySelector<HTMLButtonElement>('app-update-holding button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(saveHolding.mock.calls[0][1]).toMatchObject({
      holding_id: 'wallet',
      amount: 7500,
      is_closure: true,
      due: null,
    });
    expect(page.querySelector('#asset app-holding-row')).toBeNull();
    expect(page.textContent).toContain('Closed holdings');
    expect(page.querySelector('app-silk-state')).toBeNull();
    expect(page.textContent).toContain('EUR 75.00');
  });
  it('saves an explicitly confirmed unchanged balance with its date', async () => {
    const { harness, page, editor, submit } = await openWallet();
    editor.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await harness.fixture.whenStable();
    saveHolding.mockResolvedValue({
      holding_id: 'wallet',
      entry_id: 'confirmed',
      previous_net: 100000,
      resulting_net: 100000,
      affects_current: true,
    });
    await submit();
    expect(saveHolding.mock.calls[0][1]).toMatchObject({
      confirmed_unchanged: true,
      amount: 100000,
      expected_entry_id: 'first',
    });
    expect(page.querySelector('app-update-holding')).toBeNull();
  });

  it('keeps one update request when a response is lost and prevents double submission', async () => {
    const { harness, page, editor, fill, submit } = await openWallet();
    await fill('amount', '1500');
    let fail!: (reason: Error) => void;
    saveHolding.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    const button = editor.querySelector<HTMLButtonElement>('button[type=submit]')!;
    button.click();
    button.click();
    expect(saveHolding).toHaveBeenCalledOnce();
    fail(new Error('Response lost'));
    await harness.fixture.whenStable();
    expect(editor.querySelector('input[name=amount]')).not.toBeNull();
    saveHolding.mockResolvedValue({
      holding_id: 'wallet',
      entry_id: 'updated',
      previous_net: 100000,
      resulting_net: 150000,
      affects_current: true,
    });
    load.mockResolvedValue([{ ...wallet, amount: 150000, entry_id: 'updated' }]);
    await submit();
    expect(saveHolding.mock.calls[0]).toEqual(saveHolding.mock.calls[1]);
    expect(page.querySelector('app-holding-row .amount')?.textContent).toContain('1,500.00');
  });

  it('shows a concurrent closure and cannot reopen it with a stale edit', async () => {
    const { harness, page, editor, fill, submit } = await openWallet();
    await fill('amount', '1500');
    const closed = { ...wallet, entry_id: 'closure', is_closure: true, amount: 0 };
    load.mockResolvedValue([closed]);
    saveHolding.mockRejectedValueOnce(new ReviewValidationError('This holding changed.', 'stale'));
    await submit();
    expect(page.querySelectorAll('app-update-holding')).toHaveLength(1);
    expect(page.querySelectorAll('#holding-wallet')).toHaveLength(1);
    expect(editor.querySelector('.identity')?.textContent).toContain('Closed');
    expect(editor.querySelector('.preview')).toBeNull();
    expect(editor.querySelector<HTMLInputElement>('input[name=amount]')?.value).toBe('1500');
    editor.querySelector<HTMLButtonElement>('.reconcile')!.click();
    await harness.fixture.whenStable();
    expect(editor.textContent).toContain('This holding is closed');
    expect(editor.querySelector<HTMLButtonElement>('button[type=submit]')?.disabled).toBe(true);
    cancelHolding.mockResolvedValue(null);
    editor.querySelector<HTMLButtonElement>('.actions button:first-child')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('app-update-holding')).toBeNull();
    expect(page.textContent).toContain('Closed holdings');
    expect(document.activeElement).toBe(page.querySelector('.archive summary'));
  });

  it('allows a dated correction of a closed holding, preserving the final value', async () => {
    session.set({ user: { id: 'a' } });
    const closed = {
      ...wallet,
      entry_id: 'closure',
      is_closure: true,
      amount: 5000,
      valuation_date: '2026-06-01',
    };
    load.mockImplementation((date: string) =>
      Promise.resolve(date === '2026-05-31' ? [{ ...wallet, entry_id: 'first' }] : [closed]),
    );
    const harness = await RouterTestingHarness.create('/review?view=balances');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLElement>('.archive summary')!.click();
    page.querySelector<HTMLButtonElement>('.history-action')!.click();
    await harness.fixture.whenStable();
    document.querySelector<HTMLButtonElement>('.correct')!.click();
    await harness.fixture.whenStable();
    const editor = page.querySelector('app-update-holding')!;
    expect(editor.querySelector<HTMLInputElement>('input[name=valuationDate]')?.value).toBe(
      '2026-05-31',
    );
    expect(editor.querySelector<HTMLInputElement>('input[name=amount]')?.value).toBe('');
    expect(editor.textContent).toContain('holding stays closed');
    const input = editor.querySelector<HTMLInputElement>('input[name=amount]')!;
    input.value = '900';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.fixture.whenStable();
    saveHolding.mockResolvedValue({
      holding_id: 'wallet',
      entry_id: 'earlier',
      previous_net: 0,
      resulting_net: 0,
      affects_current: false,
    });
    editor.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(saveHolding.mock.calls[0][1]).toMatchObject({
      expected_entry_id: 'closure',
      expected_date_entry_id: 'first',
      amount: 90000,
      valuation_date: '2026-05-31',
    });
    expect(page.querySelector('#asset app-holding-row')).toBeNull();
    expect(page.textContent).toContain('EUR 50.00');
  });

  it('clears a pending update on session loss and ignores its late response', async () => {
    const { harness, fill, editor } = await openWallet();
    await fill('amount', '1500');
    let finish!: (outcome: object) => void;
    saveHolding.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    editor.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    expect(saveHolding).toHaveBeenCalledOnce();
    session.set(null);
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/sign-in');
    finish({
      holding_id: 'wallet',
      entry_id: 'updated',
      previous_net: 100000,
      resulting_net: 150000,
      affects_current: true,
    });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/sign-in');
    expect(harness.routeNativeElement?.textContent).not.toContain('Wallet');
  });
});
