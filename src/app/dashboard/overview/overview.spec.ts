import { SignedInLayout } from '../../auth/signed-in-layout';
import { Auth } from '../../auth/auth';
import { signal } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideRouter, Router } from '@angular/router';
import { HistoryService } from '../history-service';
import { Review } from '../../review/review';
import { Overview } from './overview';
import { BudgetService } from '../../budget/budget-service';
import { SavingsService } from '../../budget/savings-service';
import { blankPlan, currentMonth } from '../../budget/budget-model';

describe('Overview', () => {
  const history = vi.fn();
  const daily = vi.fn();
  const positions = vi.fn();
  const budget = vi.fn();
  const activity = vi.fn();
  const destinations = vi.fn();
  const save = vi.fn();
  beforeEach(async () => {
    daily.mockReset().mockResolvedValue([]);
    positions.mockReset().mockResolvedValue([]);
    history.mockReset();
    budget.mockReset().mockResolvedValue(null);
    activity.mockReset().mockResolvedValue([]);
    destinations.mockReset().mockResolvedValue([]);
    save.mockReset();
    const loadActivity = async () =>
      (await activity()).map((row: object) => ({
        name: 'Rainy day',
        category: 'bank',
        holding_id: 'holding',
        ...row,
      }));
    TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        provideRouter([
          {
            path: '',
            component: SignedInLayout,
            children: [
              { path: '', component: Overview },
              { path: 'review', component: Review },
            ],
          },
        ]),
        { provide: Auth, useValue: { session: signal({ user: { id: 'a' } }) } },
        { provide: SavingsService, useValue: { allActivity: loadActivity, destinations, save } },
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
      ],
    }).overrideComponent(Overview, {
      set: { providers: [{ provide: BudgetService, useValue: { load: budget } }] },
    });
    await TestBed.compileComponents();
  });

  it('keeps allocation in the budget card and clears the report for an empty month', async () => {
    history.mockResolvedValue([
      {
        id: 'cash',
        date: '2026-01-01',
        savedAt: '2026-01-01T12:00:00Z',
        order: 1,
        items: [
          {
            holding_id: 'a',
            name: 'Wallet',
            category: 'cash',
            currency: 'EUR',
            amount: 10000,
            due: null,
          },
        ],
      },
    ]);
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
      received_pay: 200000,
      annual_tax: 120000,
      version: 1,
      lines: [line, { ...line, id: 'two', category: 'Bus', planned: 1000, actual: null }],
    });
    const harness = await RouterTestingHarness.create('/');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    const report = page.querySelector('.reporting')!;
    expect(page.querySelector('.budget-summary')?.textContent).toContain('EUR 310.00 allocated');
    expect(page.textContent?.match(/EUR 310\.00/g)).toHaveLength(1);
    expect(report.querySelector('time')?.getAttribute('datetime')).toBe(currentMonth());
    expect(
      Array.from(report.querySelectorAll('.axis span, .axis b'), (cell) =>
        cell.textContent?.trim(),
      ).slice(0, 6),
    ).toEqual([
      'Received pay',
      'EUR 2,000.00',
      'Tax reserve',
      'EUR 100.00',
      'Available',
      'EUR 1,900.00',
    ]);

    const spending = page.querySelector('.actual')!;
    expect(spending.textContent).toContain('1 of 2 categories entered');
    expect(spending.textContent).toContain('EUR 330.00');
    expect(spending.querySelector('progress')).toBeNull();
    expect(spending.textContent).not.toMatch(/%|Spending budget/);
    expect(report.querySelector('details, a')).toBeNull();
    expect(report.textContent).not.toContain('Groceries');
    page.querySelector<HTMLButtonElement>('.monthBar button:nth-child(2)')!.click();
    await fixture.whenStable();
    expect(page.textContent).toContain('No budget for');
    expect(page.querySelector('.planleft a')).toBeNull();

    expect(TestBed.inject(Router).url).toContain('month=');
    expect(page.querySelector('.reporting')).toBe(report);
    expect(page.textContent).not.toContain('EUR 310.00');
    expect(page.textContent).toContain('No savings recorded yet.');
  });

  it.each([null, 0])('distinguishes missing spending from a reported zero (%s)', async (actual) => {
    history.mockResolvedValue([]);
    budget.mockResolvedValue({
      ...blankPlan('2026-01-01'),
      currency: 'DZD',
      expected_pay: 150000,
      lines: [{ id: 'bus', category: 'Bus', kind: 'essentials', planned: 5000, actual }],
    });
    const harness = await RouterTestingHarness.create('/?month=2026-01');
    await harness.fixture.whenStable();
    const report = harness.routeNativeElement!.querySelector('.reporting')!;
    expect(report.querySelector('.axis span')?.textContent?.trim()).toBe('Expected pay');
    const spending = harness.routeNativeElement!.querySelector('.actual')!;
    expect(spending.querySelector('h3')?.textContent?.trim()).toBe('Recorded spending');
    expect(spending.textContent).toContain(actual === null ? 'Not reported' : 'DZD 0.00');
    expect(spending.querySelector('progress')?.position).toBe(actual === null ? undefined : 0);
  });

  it('compares spending and savings against their own plans', async () => {
    history.mockResolvedValue([]);
    const month = '2026-12-01';
    budget.mockResolvedValue({
      ...blankPlan(month),
      received_pay: 280000,
      annual_tax: 120000,
      lines: [
        { id: '1', category: 'Rent', kind: 'essentials', planned: 100000, actual: 100000 },
        { id: '2', category: 'Food', kind: 'essentials', planned: 45000, actual: 34400 },
        { id: '3', category: 'Reserve', kind: 'savings', planned: 50000, actual: null },
      ],
    });
    activity.mockResolvedValue([
      { month, currency: 'EUR', kind: 'contribution', amount: 48000 },
      { month, currency: 'EUR', kind: 'withdrawal', amount: 8000 },
    ]);
    const harness = await RouterTestingHarness.create('/?month=2026-12&currency=DZD');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.budget-summary')?.textContent).toContain('EUR 1,950.00 allocated');
    expect(page.querySelector('.reporting')?.textContent).toContain('December 2026');
    const spending = page.querySelector('.actual')!;
    expect(spending.textContent).toContain('EUR 1,344.00');
    expect(spending.querySelector('progress')?.max).toBe(145000);
    const bar = spending.querySelector('progress')!;
    expect(bar.position).toBeCloseTo(1344 / 1450);
    expect(bar.getAttribute('aria-valuetext')).toContain('93%');
    expect(page.querySelector('.reporting')?.textContent).toContain('EUR 500.00');
    expect(
      page.querySelector<HTMLProgressElement>('[aria-label="Monthly savings progress"]')?.position,
    ).toBe(0.96);
  });

  it.each([0, 10000])('keeps excess spending visible with a budget of %i', async (planned) => {
    history.mockResolvedValue([]);
    budget.mockResolvedValue({
      ...blankPlan('2026-01-01'),
      lines: [{ id: '1', category: 'Rent', kind: 'essentials', planned, actual: 12500 }],
    });
    const harness = await RouterTestingHarness.create('/?month=2026-01');
    await harness.fixture.whenStable();
    const spending = harness.routeNativeElement!.querySelector('.actual')!;
    expect(spending.textContent).toContain('EUR 125.00');
    expect(spending.querySelector('progress')?.position).toBe(planned ? 1 : undefined);
    if (planned)
      expect(spending.querySelector('progress')?.getAttribute('aria-valuetext')).toContain('125%');
    else expect(spending.textContent).not.toContain('%');
  });

  it('compares contributions with the plan separately from all-time savings and links to the selected month', async () => {
    history.mockResolvedValue([]);
    const month = '2026-03-01';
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
    const entry = {
      month,
      holding_id: 'a',
      name: 'Reserve',
      category: 'bank',
      currency: 'EUR',
      kind: 'contribution',
      amount: 20000,
    };
    activity.mockResolvedValue([
      entry,
      { ...entry, kind: 'withdrawal', amount: 4000 },
      { ...entry, kind: 'interest', amount: 500 },
      { ...entry, month: '2026-02-01' },
      { ...entry, holding_id: 'b', currency: 'DZD', kind: 'withdrawal', amount: 3000 },
    ]);
    const harness = await RouterTestingHarness.create('/?month=2026-03');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    const savings = page.querySelector('.pair section:last-child')!;
    expect(savings.textContent).toContain('All-time net savings');
    expect(savings.querySelector('.empty-action')).toBeNull();
    expect(savings.querySelector('.major')?.textContent).toContain('360.00');
    expect(savings.textContent).not.toContain('DZD');
    expect(page.querySelector('.actual .sum:last-of-type')?.textContent).toContain('EUR 200.00');
    expect(
      page.querySelector<HTMLProgressElement>('[aria-label="Monthly savings progress"]')?.position,
    ).toBe(1);
    expect(page.querySelector('.savedmonth a')?.getAttribute('href')).toBe(
      '/savings?month=2026-03&currency=EUR',
    );
    await harness.navigateByUrl('/?month=2026-03&currency=DZD');
    expect(savings.textContent).toContain('−30.00');
    expect(activity).toHaveBeenCalledOnce();
  });

  it('pairs the plan currency with spending and keeps other savings separate', async () => {
    history.mockResolvedValue([]);
    const month = '2026-06-01';
    budget.mockResolvedValue({
      ...blankPlan(month),
      currency: 'DZD',
      lines: [
        { id: '1', category: 'Travel', kind: 'occasional', planned: 100000, actual: 55000 },
        { id: '2', category: 'Reserve', kind: 'savings', planned: 50000, actual: null },
      ],
    });
    activity.mockResolvedValue([
      { month, currency: 'EUR', kind: 'contribution', amount: 1000 },
      { month, currency: 'DZD', kind: 'contribution', amount: 30000 },
    ]);
    const harness = await RouterTestingHarness.create('/?month=2026-06');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.actual')?.textContent).toContain('DZD 300.00');
    expect(
      page.querySelector<HTMLProgressElement>('[aria-label="Monthly savings progress"]')?.position,
    ).toBe(0.6);
    expect(page.querySelector('.pair section:last-child .major')?.textContent).toContain('10.00');
    expect(page.querySelector('.pair progress')).toBeNull();
  });

  it('shows independent savings in an unplanned month without using a target', async () => {
    history.mockResolvedValue([]);
    activity.mockResolvedValue([
      { month: '2026-11-01', currency: 'EUR', kind: 'contribution', amount: 40000 },
    ]);
    const harness = await RouterTestingHarness.create('/?month=2026-11');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('progress')).toBeNull();
    expect(page.querySelector('.actual')?.textContent).toContain('EUR 400.00');
    expect(page.querySelector('time')?.getAttribute('datetime')).toBe('2026-11');
  });

  it('recovers from an unavailable history and links to the first review', async () => {
    history.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    const harness = await RouterTestingHarness.create('/');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    const retry = page.querySelector<HTMLButtonElement>('app-data-heading .notice button')!;
    expect(retry.textContent.trim()).toBe('Try again');
    retry.focus();
    retry.click();
    await fixture.whenStable();
    expect(page.querySelector('.links a')?.getAttribute('href')).toBe('/review?currency=EUR');
    expect(page.querySelectorAll('.welcome .links a')).toHaveLength(1);
    expect(document.activeElement).toBe(page.querySelector('h1'));
    expect(page.textContent).toContain('Add one account or debt');
  });

  it('keeps the month available when history fails and preserves it across currency navigation', async () => {
    history.mockRejectedValueOnce(new Error('offline'));
    budget.mockResolvedValue({ ...blankPlan('2026-01-01'), received_pay: 200000, lines: [] });
    const harness = await RouterTestingHarness.create('/?currency=DZD&month=2026-01');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.answers .monthly .major')?.textContent).toContain('2,000.00');
    expect(page.querySelector('.answers .monthly a')?.getAttribute('href')).toBe(
      '/budget?month=2026-01',
    );
    expect(page.querySelector('app-data-heading [role=status]')?.textContent).toContain(
      'We couldn’t load everything.',
    );
    expect(page.querySelector('.answers .headline app-unavailable')).toBeTruthy();
    expect(page.querySelector('.links a')?.getAttribute('href')).toBe('/review?currency=DZD');
    await harness.navigateByUrl('/?currency=EUR&month=2026-01');
    await harness.fixture.whenStable();
    expect(budget).toHaveBeenCalledOnce();
  });

  it('offers balance, activity and budget actions with the selected period and currency', async () => {
    history.mockResolvedValue([]);
    const harness = await RouterTestingHarness.create('/?month=2099-09&currency=DZD');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.welcome img')).toBeNull();
    expect(page.querySelectorAll('.welcome a')).toHaveLength(2);
    expect(page.querySelector('.links a')?.getAttribute('href')).toBe('/review?currency=DZD');
    expect(page.querySelector('.monthly a')?.getAttribute('href')).toBe('/budget?month=2099-09');
    expect(page.querySelector('.monthly a')?.textContent).toContain('Plan September');
    expect(page.querySelector('.pair .empty-action button')?.textContent?.trim()).toBe(
      'Record activity',
    );
    expect(destinations).not.toHaveBeenCalled();
  });

  describe('recording savings on Overview', () => {
    beforeAll(() => {
      if (typeof HTMLDialogElement.prototype.showModal === 'function') return;
      HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
      };
      HTMLDialogElement.prototype.close = function () {
        this.open = false;
      };
      return () => {
        Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
        Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
      };
    });

    async function openActivity() {
      history.mockResolvedValue([]);
      const harness = await RouterTestingHarness.create('/?month=2026-03&currency=DZD');
      const fixture = harness.fixture;
      await fixture.whenStable();
      const page = harness.routeNativeElement!;
      page.querySelector<HTMLButtonElement>('.pair .empty-action button')!.click();
      await fixture.whenStable();
      const dialog = page.querySelector<HTMLDialogElement>('dialog.recording')!;
      expect(dialog.open).toBe(true);
      expect(destinations).toHaveBeenCalledWith('2026-03-01');
      expect(dialog.querySelector('#entryMonth')?.textContent).toContain('March 2026 · DZD');
      return { fixture, page, dialog };
    }

    it('offers a first destination and closes without changing the overview', async () => {
      const { fixture, page, dialog } = await openActivity();
      expect(dialog.querySelector('a')?.getAttribute('href')).toBe(
        '/review?view=balances&currency=DZD',
      );
      dialog.querySelector<HTMLButtonElement>('.dismiss')!.click();
      await fixture.whenStable();
      expect(page.querySelector('dialog.recording')).toBeNull();
      expect(page.querySelector('.welcome')).toBeTruthy();
      expect(save).not.toHaveBeenCalled();
    });

    it('refreshes balances and savings after saving in place and focuses the savings heading', async () => {
      destinations.mockResolvedValue([
        { holding_id: 'holding', name: 'Rainy day', category: 'cash', currency: 'DZD', amount: 0 },
      ]);
      const { fixture, page, dialog } = await openActivity();
      const destination = dialog.querySelector('select')!;
      destination.value = 'holding';
      destination.dispatchEvent(new Event('change'));
      const amount = dialog.querySelector<HTMLInputElement>('input[name=amount]')!;
      amount.value = '125';
      amount.dispatchEvent(new Event('input'));
      const entry = { month: '2026-03-01', currency: 'DZD', kind: 'contribution', amount: 12500 };
      activity.mockResolvedValue([entry]);
      dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await fixture.whenStable();
      expect(save).toHaveBeenCalledWith(expect.objectContaining(entry));
      expect(history).toHaveBeenCalledTimes(2);
      expect(page.querySelector('dialog.recording')).toBeNull();
      const savings = page.querySelector('.pair section:last-child')!;
      expect(savings.querySelector('.major')?.textContent).toContain('125.00');
      expect(document.activeElement).toBe(savings.querySelector('h2'));
    });
  });

  it('keeps savings readable during a failed budget request, without inventing a target or starting a plan', async () => {
    history.mockResolvedValue([]);
    activity.mockResolvedValue([
      { month: '2026-09-01', currency: 'EUR', kind: 'contribution', amount: 42500 },
    ]);
    budget.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(null);
    const harness = await RouterTestingHarness.create('/?month=2026-09');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('app-load-error, .monthly app-silk-state')).toBeNull();
    expect(page.querySelector('.monthly a')?.textContent).toContain('Open plan');
    expect(page.querySelectorAll('.reporting app-unavailable')).toHaveLength(4);
    expect(page.querySelector('.actual app-unavailable')).toBeTruthy();

    expect(page.querySelector('progress, .percentage')).toBeNull();
    expect(page.textContent).toContain('EUR 425.00');
    expect(page.querySelector('.pair section:last-child .major')?.textContent).toContain('425.00');
    page.querySelector<HTMLButtonElement>('app-data-heading .notice button')!.click();
    await harness.fixture.whenStable();
    expect(activity).toHaveBeenCalledOnce();
    expect(page.querySelector('app-data-heading .notice button, .planleft a')).toBeNull();

    expect(page.textContent).toContain('EUR 425.00');
  });

  it('holds empty first responses until the remaining reads establish the welcome state', async () => {
    history.mockResolvedValue([]);
    let finish!: (value: null) => void;
    budget.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const harness = await RouterTestingHarness.create('/');
    const page = harness.routeNativeElement!;
    await vi.waitFor(() =>
      expect(page.querySelector('app-page-status [role=status]')?.textContent).toContain(
        'Loading your overview',
      ),
    );
    const headings = () => Array.from(page.querySelectorAll('.answers h2'), (h) => h.textContent);
    const pendingHeadings = headings();
    expect(pendingHeadings).toEqual(['Net worth', 'Savings', 'Monthly budget']);
    expect(page.querySelector('.welcome, .pair a, app-unavailable')).toBeNull();
    finish(null);
    await harness.fixture.whenStable();
    expect(page.querySelector('.welcome')).toBeTruthy();
    expect(headings()).toEqual(pendingHeadings);
  });

  it('keeps known savings and marks pending pay and targets separately from a failed read', async () => {
    history.mockResolvedValue([]);
    activity.mockResolvedValue([
      { month: '2026-09-01', currency: 'EUR', kind: 'contribution', amount: 42500 },
    ]);
    let finish!: (value: null) => void;
    budget.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const harness = await RouterTestingHarness.create('/?month=2026-09');
    const page = harness.routeNativeElement!;
    await vi.waitFor(() => expect(page.textContent).toContain('Loading September…'));
    await vi.waitFor(() => expect(page.textContent).toContain('EUR 425.00'));
    expect(page.querySelectorAll('.reporting app-pending-amount')).toHaveLength(4);

    expect(
      page.querySelector('.unavailable-track, app-unavailable, app-data-heading .notice button'),
    ).toBeNull();
    finish(null);
    await harness.fixture.whenStable();
    expect(page.querySelector('app-pending-amount')).toBeNull();
    expect(page.textContent).toContain('EUR 425.00');
  });

  it('keeps the month selector mounted and clears prior amounts when switching to a slow month', async () => {
    history.mockResolvedValue([]);
    budget.mockResolvedValueOnce({ ...blankPlan('2026-09-01'), received_pay: 123400 });
    const harness = await RouterTestingHarness.create('/?month=2026-09');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.textContent).toContain('1,234.00');
    const month = page.querySelector<HTMLInputElement>('.pickerTrigger')!;
    let finish!: (value: null) => void;
    budget.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    month.focus();
    await harness.navigateByUrl('/?month=2026-10');
    expect(document.activeElement).toBe(month);
    expect(page.textContent).toContain('Loading October…');
    expect(page.textContent).not.toContain('1,234.00');
    finish(null);
    await harness.fixture.whenStable();
    expect(page.querySelector('.welcome')).toBeTruthy();
  });

  it('shows the overview during the first read and reveals partial results', async () => {
    let finish!: (items: unknown[]) => void;
    history.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    budget.mockRejectedValueOnce(new Error('offline'));
    activity.mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/');
    const page = harness.routeNativeElement!;
    expect(page.querySelector('main h1')?.textContent).toBe('Overview');
    expect(page.querySelector('.answers')).toBeTruthy();
    expect(
      page.querySelector('app-load-error, main [role=alert], app-data-heading .notice button'),
    ).toBeNull();
    finish([]);
    await harness.fixture.whenStable();
    expect(page.querySelector('.answers')).toBeTruthy();
    expect(page.querySelectorAll('app-data-heading .notice button')).toHaveLength(1);
    expect(page.querySelectorAll('.answers app-unavailable').length).toBeGreaterThanOrEqual(2);
    expect(page.querySelector('main [role=alert]')).toBeNull();
    expect(page.querySelector('app-load-error')).toBeNull();
  });

  it('keeps one notice during a retry and requests only the sections still missing', async () => {
    history
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([]);
    budget.mockResolvedValue({
      ...blankPlan('2026-09-01'),
      received_pay: 125000,
      lines: [{ id: '1', category: 'Reserve', kind: 'savings', planned: 50000, actual: null }],
    });
    activity.mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/?month=2026-09');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const retry = page.querySelector<HTMLButtonElement>('app-data-heading .notice button')!;
    const pay = page.querySelector('.reporting');
    expect(pay?.textContent).toContain('1,250.00');
    expect(pay?.textContent).toContain('EUR 500.00');
    expect(page.querySelector('[aria-label="Monthly savings progress"]')).toBeNull();

    let finish!: (entries: unknown[]) => void;
    activity.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    retry.focus();
    retry.click();
    harness.detectChanges();
    retry.click();
    harness.detectChanges();
    expect(retry.getAttribute('aria-disabled')).toBe('true');
    expect(page.querySelector('.reporting')).toBe(pay);
    expect(page.querySelector('app-silk-state, app-load-error')).toBeNull();
    finish([{ month: '2026-09-01', currency: 'EUR', kind: 'contribution', amount: 40000 }]);
    await harness.fixture.whenStable();
    expect(
      page.querySelector('[aria-label="Monthly savings progress"]')?.getAttribute('aria-valuetext'),
    ).toBe('80% of plan');
    expect(document.activeElement).toBe(retry);
    expect(retry.getAttribute('aria-disabled')).toBeNull();
    expect(page.querySelector('app-data-heading .notice button')).toBe(retry);
    retry.click();
    const month = page.querySelector<HTMLInputElement>('.pickerTrigger')!;
    month.focus();
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(month);
    expect(page.querySelector('app-data-heading .notice button, app-unavailable')).toBeNull();
    expect(page.textContent).not.toContain('We couldn’t load everything.');
    expect(history).toHaveBeenCalledTimes(3);
    expect(activity).toHaveBeenCalledTimes(2);
    expect(budget).toHaveBeenCalledOnce();
  });

  it('shows the destination during navigation and retries only its failed reads', async () => {
    history.mockRejectedValue(new Error('offline'));
    budget.mockRejectedValue(new Error('offline'));
    activity.mockRejectedValue(new Error('offline'));
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const fish = page.querySelector('app-load-error canvas');
    expect(fish).toBeTruthy();
    let fail!: (error: Error) => void;
    history.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    daily.mockRejectedValueOnce(new Error('offline'));
    positions.mockRejectedValueOnce(new Error('offline'));
    await harness.navigateByUrl('/review');
    expect(page.querySelector('nav [aria-current=page]')?.textContent).toContain('Net worth');
    expect(page.querySelector('main h1')?.textContent).toBe('Loading Net worth');
    expect(page.querySelector('app-read-reservation, .waterline')).toBeNull();
    expect(page.querySelector('app-load-error canvas')).toBe(fish);
    const button = page.querySelector<HTMLButtonElement>('app-load-error button')!;
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();
    expect(budget).toHaveBeenCalledOnce();
    fail(new Error('offline'));
    await harness.fixture.whenStable();
    expect(page.querySelector('app-load-error canvas')).toBe(fish);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(page.querySelector('h1')?.textContent).toContain('your net worth');
    history.mockResolvedValueOnce([]);
    page.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('app-load-error')).toBeNull();
    expect(page.querySelector('#pick-bank')?.textContent).toContain('Bank account');
    expect(budget).toHaveBeenCalledOnce();
    expect(activity).toHaveBeenCalledOnce();
    expect(history).toHaveBeenCalledTimes(3);
  });

  it('reveals recovered data without announcing a partial failure while retrying the other reads', async () => {
    for (const read of [history, budget, activity])
      read.mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/?month=2026-09');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    let finish!: (items: unknown[]) => void;
    history.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    budget.mockResolvedValueOnce({ ...blankPlan('2026-09-01'), received_pay: 125000 });
    page.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await vi.waitFor(() =>
      expect(page.querySelector('.reporting')?.textContent).toContain('1,250.00'),
    );
    expect(page.querySelector('app-load-error, app-data-heading .notice button')).toBeNull();
    expect(page.textContent).not.toContain('We couldn’t load everything.');
    finish([]);
    await harness.fixture.whenStable();
    expect(page.querySelector('app-data-heading .notice button')).toBeNull();
  });

  it('retries an outage once and returns to independent sections as soon as one recovers', async () => {
    history.mockRejectedValue(new Error('offline'));
    budget.mockRejectedValue(new Error('offline'));
    activity.mockRejectedValue(new Error('offline'));
    const harness = await RouterTestingHarness.create('/?month=2026-09');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelectorAll('h1')).toHaveLength(1);
    expect(page.querySelector('h1')?.textContent.trim()).toBe('We couldn’t load your overview');
    expect(page.querySelector('.answers, input, [role=alert]')).toBeNull();
    expect(page.querySelectorAll('main button')).toHaveLength(1);
    const retry = page.querySelector<HTMLButtonElement>('app-load-error button')!;
    let resolve!: (value: null) => void;
    budget.mockReturnValueOnce(new Promise<null>((done) => (resolve = done)));
    retry.focus();
    retry.click();
    harness.detectChanges();
    retry.click();
    harness.detectChanges();
    expect(retry.getAttribute('aria-disabled')).toBe('true');
    expect(retry.textContent.trim()).toBe('Try again');
    expect(document.activeElement).toBe(retry);
    expect(page.querySelector('h1')?.textContent.trim()).toBe('We couldn’t load your overview');
    resolve(null);
    await harness.fixture.whenStable();
    expect(page.querySelector('app-load-error')).toBeNull();
    expect(page.querySelectorAll('app-data-heading .notice button')).toHaveLength(1);
    expect(document.activeElement).toBe(page.querySelector('h1'));
    expect(budget).toHaveBeenLastCalledWith('2026-09-01');
    for (const read of [history, budget, activity]) expect(read).toHaveBeenCalledTimes(2);
  });

  it('recovers from an out-of-range monthly savings total without losing the plan', async () => {
    history.mockResolvedValue([]);
    budget.mockResolvedValue({ ...blankPlan('2026-09-01'), version: 1, received_pay: 240000 });
    const entry = { month: '2026-09-01', currency: 'EUR', kind: 'contribution' };
    activity.mockResolvedValueOnce([
      { ...entry, amount: Number.MAX_SAFE_INTEGER },
      { ...entry, amount: 1 },
    ]);
    const harness = await RouterTestingHarness.create('/?month=2026-09');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.monthly')?.textContent).toContain('2,400.00');
    expect(page.querySelector('.pair section:last-child app-unavailable')).toBeTruthy();
    page.querySelector<HTMLButtonElement>('app-data-heading .notice button')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('[role=alert]')).toBeNull();
    expect(budget).toHaveBeenCalledOnce();
  });

  it('keeps focus in Overview when a savings retry restores the shared empty state', async () => {
    history.mockResolvedValue([]);
    activity.mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const retry = page.querySelector<HTMLButtonElement>('app-data-heading .notice button')!;
    retry.focus();
    retry.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.welcome')).toBeTruthy();
    expect(document.activeElement).toBe(page.querySelector('h1'));
    expect(budget).toHaveBeenCalledOnce();
    expect(history).toHaveBeenCalledOnce();
  });

  it('returns focus to Overview when a successful retry removes the button', async () => {
    history.mockResolvedValue([]);
    budget.mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    const retry = page.querySelector<HTMLButtonElement>('app-data-heading .notice button')!;
    retry.focus();
    retry.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(page.querySelector('h1'));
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
    const harness = await RouterTestingHarness.create('/review?view=history');
    await harness.fixture.whenStable();
    const rows = harness.routeNativeElement!.querySelectorAll('.history tbody tr');
    for (const [index, label] of [
      '1 Jun 2026 · Review 2',
      '1 Jun 2026 · Review 1',
      '1 May 2026',
    ].entries()) {
      expect(rows[index].querySelector('a')?.textContent?.trim()).toBe(label);
      expect(rows[index].querySelector('button')?.getAttribute('aria-label')).toContain(label);
    }
    expect(rows[0].querySelector('a')?.getAttribute('href')).toBe(
      '/review?saved=later&currency=EUR',
    );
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
    expect(page.querySelector('.pair .major')?.textContent).toContain('1,500.00');
    expect(page.querySelector('.pair section:first-child p')?.textContent).toContain('+EUR 500.00');
    expect(page.querySelector('.pair section:first-child p')?.textContent).toContain(
      'since last update',
    );
    await harness.navigateByUrl('/review?view=history');
    await harness.fixture.whenStable();
    const historyPage = harness.routeNativeElement!;
    expect(historyPage.querySelectorAll('.history tbody tr')).toHaveLength(1);
    expect(
      historyPage.querySelector('a[href="/review?saved=old-receipt&currency=EUR"]'),
    ).not.toBeNull();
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
    expect(page.querySelector('.pair section:first-child p')?.textContent).toContain(
      'No earlier comparison',
    );
    expect(page.querySelector('.pair section:first-child p')?.textContent).not.toContain('200.00');
    await harness.navigateByUrl('/review?view=history');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement!.querySelector('.history tbody')?.textContent).toContain(
      '+200.00',
    );
  });

  it('summarizes open categories and keeps holdings and closures in dated history', async () => {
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
    const closed = {
      ...item,
      holding_id: 'closed',
      name: 'Former home',
      category: 'property',
      amount: 950000,
      is_closure: true,
    };
    const daily = {
      id: 'daily',
      daily: true,
      date: '2026-06-01',
      order: 0,
      savedAt: '2026-06-01T09:00:00Z',
      items: [item, added, closed],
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
    const harness = await RouterTestingHarness.create('/review?view=breakdown');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const breakdown = page.querySelector('app-breakdown')!;
    expect(breakdown.querySelectorAll('dt')).toHaveLength(1);
    expect(breakdown.querySelector('dt')?.textContent).toBe('Liquid assets');
    expect(breakdown.querySelector('dd')?.textContent).toContain('EUR 2,000.00');
    expect(breakdown.textContent).not.toMatch(/Wallet|Former home|Property|9,500|Final balance/);
    expect(breakdown.querySelector('.split :is(details, button, a, [tabindex])')).toBeNull();
    expect(breakdown.querySelector('summary')).toBeNull();

    await harness.navigateByUrl('/review?view=history');
    await harness.fixture.whenStable();
    page.querySelector<HTMLButtonElement>('.date-disclosure')!.click();
    await harness.fixture.whenStable();
    const rows = Array.from(page.querySelectorAll('.row-details p'));
    expect(rows.find((row) => row.textContent?.includes('bbbbbbbb'))?.textContent).toContain('New');
    expect(rows.find((row) => row.textContent?.includes('aaaaaaaa'))?.textContent).not.toContain(
      'New',
    );
    expect(rows.find((row) => row.textContent?.includes('Former home'))?.textContent).toContain(
      'Closed',
    );
  });

  it('keeps a recorded zero and empty category lists when the last holding closes', async () => {
    history.mockResolvedValue([
      {
        id: 'current-EUR',
        current: true,
        date: '2026-06-01',
        order: 0,
        savedAt: '2026-06-01T09:00:00Z',
        items: [
          {
            holding_id: 'closed',
            name: 'Old account',
            category: 'bank',
            currency: 'EUR',
            valuation_date: '2026-06-01',
            amount: 12345,
            due: null,
            is_closure: true,
          },
        ],
      },
    ]);
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.receipt-amount')?.textContent).toContain('EUR 0.00');
    expect(page.querySelector('.split dt')).toBeNull();
    expect(page.textContent).not.toMatch(/Old account|123.45|Final balance/);
    expect(page.querySelector('.actions')?.textContent).toContain('Manage balances');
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
    expect(page.querySelector('.pair .major')?.textContent).toContain('150.00');
    expect(page.querySelector('.pair section:first-child p')?.textContent).toContain(
      'Current balances',
    );
    await harness.navigateByUrl('/review?view=history');
    await harness.fixture.whenStable();
    const historyPage = harness.routeNativeElement!;
    expect(historyPage.querySelectorAll('.history tbody tr')).toHaveLength(1);
    expect(historyPage.querySelector('a[href="/review?saved=future&currency=EUR"]')).not.toBeNull();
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
    expect(page.querySelector('.pair section:first-child p')?.textContent).toContain('+EUR 500.00');
    await harness.navigateByUrl('/review?view=history');
    await harness.fixture.whenStable();
    const historyPage = harness.routeNativeElement!;
    expect(historyPage.querySelectorAll('.history tbody tr')).toHaveLength(1);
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
    const harness = await RouterTestingHarness.create('/review?view=history');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('a[href="/review?saved=one&currency=EUR"]')?.textContent).toContain(
      'Review 1',
    );
    expect(page.querySelector('a[href="/review?saved=two&currency=EUR"]')?.textContent).toContain(
      'Review 2',
    );
    page.querySelector<HTMLButtonElement>('.date-disclosure')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.history tbody')?.textContent).toContain('aaaaaaaa');
    expect(page.querySelector('.history tbody')?.textContent).toContain('bbbbbbbb');
  });

  it.each([
    { label: 'without liabilities', debt: null, credit: null, total: '0.00', groups: [] },
    { label: 'with paid-off liabilities', debt: 0, credit: 0, total: '0.00', groups: [] },
    {
      label: 'with both paid-off and outstanding liabilities',
      debt: 0,
      credit: 25000,
      total: '250.00',
      groups: ['Open credit', 'EUR 250.00'],
    },
  ])(
    'shows only outstanding liability categories $label',
    async ({ debt, credit, total, groups }) => {
      const asset = {
        holding_id: 'cash',
        name: 'Wallet',
        category: 'cash',
        currency: 'EUR',
        valuation_date: '2026-01-01',
        amount: 100000,
        due: null,
      };
      const items = [asset];
      if (debt !== null) {
        items.push({
          ...asset,
          holding_id: 'debt',
          name: 'Loan',
          category: 'current_debt',
          amount: debt,
        });
      }
      if (credit !== null) {
        items.push({
          ...asset,
          holding_id: 'credit',
          name: 'Credit card',
          category: 'credit',
          amount: credit,
        });
      }
      history.mockResolvedValue([
        { id: 'r', date: '2026-01-01', savedAt: '2026-01-01T12:00:00Z', order: 1, items },
      ]);
      const harness = await RouterTestingHarness.create('/review');
      await harness.fixture.whenStable();
      const liabilities = harness.routeNativeElement!.querySelector(
        'app-breakdown section:last-child',
      )!;
      expect(liabilities.querySelector('h2')?.textContent).toBe('Liabilities');
      expect(liabilities.querySelector('.subtotal')?.textContent?.trim()).toBe('EUR ' + total);
      expect(
        Array.from(liabilities.querySelectorAll('dt, dd'), (cell) => cell.textContent?.trim()),
      ).toEqual(groups);
      expect(liabilities.querySelector('p')?.textContent).toBe(
        groups.length ? undefined : 'No outstanding liabilities.',
      );
    },
  );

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
    // The debt-free DZD position has enough history to show the indicators.
    const dinars = { ...item, holding_id: 'd', name: 'Dinars', currency: 'DZD', amount: 4200 };
    history.mockResolvedValue([
      ...['2025-11-01', '2025-12-01'].map((date) => ({
        id: date,
        date,
        savedAt: date + 'T13:00:00Z',
        order: 1,
        items: [dinars],
      })),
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
          dinars,
        ],
      },
    ]);
    const harness = await RouterTestingHarness.create('/');
    const fixture = harness.fixture;
    await fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.textContent).toContain('6,000.00');
    expect(page.querySelector('.answers')?.textContent).not.toContain('Based on');
    expect(page.querySelector('app-breakdown, .history, .dashboard')).toBeNull();
    expect(page.querySelector('.answers a')?.getAttribute('href')).toBe('/review?currency=EUR');
    page.querySelector<HTMLAnchorElement>('.answers a')!.click();
    await fixture.whenStable();
    const breakdown = harness.routeNativeElement!;
    expect(breakdown.textContent).toContain('60%');
    expect(breakdown.textContent).toContain('2×');
    expect(breakdown.querySelector('.split')?.textContent).toContain('Long-term debts');
    expect(breakdown.querySelector('.split')?.textContent).toContain('EUR 4,000.00');
    expect(breakdown.textContent).not.toMatch(/Wallet|Apartment|Mortgage/);
    expect(breakdown.textContent).not.toContain('Dinars');
    const liquidity = breakdown.querySelector<HTMLButtonElement>('#liquidity-indicator')!;
    liquidity.click();
    await fixture.whenStable();
    const liquidityPanel = document.querySelector<HTMLElement>('#liquidity-explanation')!;
    expect(liquidityPanel.getAttribute('role')).toBe('dialog');
    expect(liquidityPanel.textContent).toContain('EUR 3,000.00 ÷ EUR 1,500.00');
    expect(document.querySelector('#solvency-explanation')).toBeNull();
    liquidityPanel.querySelector('button')!.click();
    await fixture.whenStable();
    breakdown.querySelector<HTMLAnchorElement>('.currency a:last-child')!.click();
    await fixture.whenStable();
    liquidity.click();
    await fixture.whenStable();
    const dinarPanel = document.querySelector<HTMLElement>('#liquidity-explanation')!;
    expect(dinarPanel.textContent).toContain('DZD 42.00 in liquid assets');
    expect(dinarPanel.textContent).not.toContain('EUR');
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(escape, 'keyCode', { value: 27 });
    dinarPanel.dispatchEvent(escape);
    await fixture.whenStable();
    expect(document.querySelector('#liquidity-explanation')).toBeNull();
    expect(document.activeElement).toBe(liquidity);
    expect(breakdown.textContent).toContain('42.00');
    expect(breakdown.querySelector('.split dd')?.textContent).toContain('DZD 42.00');
    expect(breakdown.textContent).not.toMatch(/Dinars|Long-term debts/);
    expect(breakdown.textContent).not.toContain('Wallet');
    expect(TestBed.inject(Router).url).toContain('currency=DZD');
    expect(breakdown.querySelector('.actions a:first-child')?.getAttribute('href')).toBe(
      '/review?view=balances&currency=DZD',
    );
    breakdown.querySelector<HTMLAnchorElement>('.actions a:last-child')!.click();
    await fixture.whenStable();
    expect(breakdown.querySelector('.chart, app-breakdown, .receipt-amount')).toBeNull();
    expect(breakdown.querySelectorAll('.view-links a')).toHaveLength(1);
    expect(breakdown.querySelector('.view-links a')?.getAttribute('href')).toBe(
      '/review?currency=DZD',
    );

    await harness.navigateByUrl('/?currency=EUR&month=2026-01');
    await fixture.whenStable();
    expect(harness.routeNativeElement!.textContent).toContain('6,000.00');
    expect(budget).toHaveBeenLastCalledWith('2026-01-01');
  });
});
