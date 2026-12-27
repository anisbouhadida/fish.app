import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Auth } from '../auth/auth';
import { Budget } from './budget';
import { blankPlan } from './budget-model';
import { BudgetService } from './budget-service';
import { EmergencyService } from './emergency-service';
import { SavingsService } from './savings-service';

describe('Budget route', () => {
  const session = signal<object | null>(null);
  const load = vi.fn();
  const save = vi.fn();
  beforeEach(() => {
    session.set(null);
    load.mockReset().mockResolvedValue(null);
    save.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: SavingsService, useValue: { activity: async () => [] } },
        {
          provide: EmergencyService,
          useValue: {
            load: async () => ({
              version: 1,
              plan_version: 1,
              method: 'plan',
              categories: ['rent'],
              holdings: [],
              history: [],
              target_months: 6,
            }),
          },
        },
        { provide: Auth, useValue: { session, ready: Promise.resolve(), configured: true } },
      ],
    }).overrideComponent(Budget, {
      set: { providers: [{ provide: BudgetService, useValue: { load, save } }] },
    });
  });
  it.each(['actuals', 'emergency'])(
    'offers one way to create the missing spending plan from %s',
    async (view) => {
      session.set({ user: { id: 'a' } });
      const harness = await RouterTestingHarness.create('/budget?month=2026-01&view=' + view);
      await harness.fixture.whenStable();
      const page = harness.routeNativeElement!;
      expect(page.querySelectorAll('app-silk-state.illustrated')).toHaveLength(1);
      const plan = page.querySelector<HTMLElement>(
        'app-silk-state[data-state=empty] :is(a,button)',
      )!;
      expect(plan.textContent).toContain('Plan this month');
      plan.click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/budget?month=2026-01');
      expect(page.querySelector('.add-allocation')).toBeTruthy();
      expect(save).not.toHaveBeenCalled();
    },
  );
  it('prioritizes savings recovery over an empty Actuals table without hiding the plan link', async () => {
    session.set({ user: { id: 'a' } });
    vi.spyOn(TestBed.inject(SavingsService), 'activity').mockRejectedValueOnce(
      new Error('offline'),
    );
    const harness = await RouterTestingHarness.create('/budget?month=2026-01&view=actuals');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const art = 'app-silk-state.illustrated';
    expect(page.querySelectorAll(art)).toHaveLength(1);
    expect(page.querySelector(art)?.getAttribute('data-state')).toBe('error');
    expect(page.querySelector('app-actuals a')?.textContent).toContain('Plan this month');
    page.querySelector<HTMLButtonElement>('app-savings-report button')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelectorAll(art)).toHaveLength(1);
    expect(page.querySelector(art)?.getAttribute('data-state')).toBe('empty');
    expect(document.activeElement).toBe(page.querySelector('app-savings-report h2'));
    expect(load).toHaveBeenCalledOnce();
  });
  it('opens an editable emergency allocation without saving, reusing an existing one', async () => {
    session.set({ user: { id: 'a' } });
    const line = {
      id: '1',
      category_id: 'rent',
      category: 'Rent',
      kind: 'essentials',
      planned: 100000,
      actual: null,
    };
    const plan = { ...blankPlan('2026-02-01'), version: 1, lines: [line] };
    load.mockResolvedValue(plan);
    const harness = await RouterTestingHarness.create('/budget?month=2026-02&view=emergency');
    const page = harness.routeNativeElement!;
    for (const existing of [false, true]) {
      if (existing) {
        plan.lines.push({
          ...line,
          id: '2',
          category_id: 'fund',
          category: 'Emergency fund',
          kind: 'savings',
          planned: 1000,
        });
        vi.spyOn(window, 'confirm').mockReturnValueOnce(true);
        await harness.navigateByUrl('/budget?month=2026-02&view=emergency');
        vi.restoreAllMocks();
      }
      await harness.fixture.whenStable();
      page.querySelector<HTMLButtonElement>('.gap button')!.click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/budget?month=2026-02');
      expect(page.querySelectorAll('.allocation')).toHaveLength(2);
      expect(page.querySelector<HTMLSelectElement>('.allocation:last-of-type select')?.value).toBe(
        'savings',
      );
      const input = page.querySelector<HTMLInputElement>('#planned-1')!;
      expect(input.value).toBe(existing ? '10.00' : '');
      expect(input.readOnly).toBe(false);
      expect(document.activeElement).toBe(input);
      expect(save).not.toHaveBeenCalled();
    }
  });
  it('updates the remaining amount from inline edits and opens hidden tax validation', async () => {
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue({
      ...blankPlan('2026-12-01'),
      received_pay: 250000,
      version: 1,
      lines: [
        {
          id: 'a',
          category_id: 'a',
          category: 'Insurance',
          kind: 'essentials',
          planned: 6000,
          actual: null,
        },
      ],
    });
    const harness = await RouterTestingHarness.create('/budget?month=2026-12');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const amount = page.querySelector<HTMLInputElement>('#planned-0')!;
    const tax = page.querySelector<HTMLInputElement>('#annualTax')!;
    expect(tax.closest('details')?.open).toBe(false);
    expect(page.querySelector('#plan-summary')?.textContent).toContain('2,440.00');
    amount.value = '110';
    amount.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    expect(page.querySelector('#plan-summary')?.textContent).toContain('2,390.00');
    tax.value = '1.234';
    tax.dispatchEvent(new Event('input'));
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(tax.closest('details')?.open).toBe(true);
    expect(document.activeElement).toBe(tax);
    expect(save).not.toHaveBeenCalled();
  });
  it('keeps a focused allocation above the summary when an incomplete decimal expands it', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/budget');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('.add-allocation')!.click();
    await harness.fixture.whenStable();
    const category = page.querySelector<HTMLInputElement>('#category-0')!;
    category.value = 'Travel';
    category.dispatchEvent(new Event('input'));
    const amount = page.querySelector<HTMLInputElement>('#planned-0')!;
    amount.focus();
    amount.scrollIntoView = vi.fn();
    vi.spyOn(amount, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 656, 120, 44));
    const summary = page.querySelector<HTMLElement>('#plan-summary')!;
    vi.spyOn(summary, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 663, 375, 149));
    amount.value = '1.';
    amount.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    expect(amount.scrollIntoView).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(amount);
    expect(page.textContent).toContain('Plan total unavailable');
    const details = page.querySelector<HTMLButtonElement>('.details-toggle')!;
    details.scrollIntoView = vi.fn();
    vi.spyOn(details, 'getBoundingClientRect').mockReturnValue(new DOMRect(280, 680, 68, 44));
    details.focus();
    await harness.fixture.whenStable();
    expect(details.scrollIntoView).toHaveBeenCalledOnce();
  });

  it('leads from copied allocations to pay and distinguishes repeated names as they change', async () => {
    session.set({ user: { id: 'a' } });
    const line = {
      id: 'a',
      category_id: 'one',
      category: 'Loan',
      kind: 'required_debt',
      planned: 1000,
      actual: null,
    };
    load.mockResolvedValueOnce(null).mockResolvedValueOnce({
      ...blankPlan('2026-01-01'),
      lines: [line, { ...line, id: 'b', category_id: 'two', kind: 'extra_debt' }],
    });
    const harness = await RouterTestingHarness.create('/budget?month=2026-02');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const copy = page.querySelector<HTMLButtonElement>('.starter button')!;
    copy.focus();
    copy.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.starter')?.textContent).toContain('January 2026');
    expect(document.activeElement).toBe(page.querySelector('#expected'));
    const names = () =>
      Array.from(page.querySelectorAll('.identity strong'), (e) => e.textContent.trim());
    expect(names()).toEqual(['1 · Loan', '2 · Loan']);
    page.querySelector<HTMLButtonElement>('.details-toggle')!.click();
    await harness.fixture.whenStable();
    const category = page.querySelector<HTMLInputElement>('#category-0')!;
    category.value = 'Mortgage';
    category.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.fixture.whenStable();
    expect(names()).toEqual(['Mortgage', 'Loan']);
  });

  it('protects the direct link', async () => {
    await RouterTestingHarness.create('/budget');
    expect(TestBed.inject(Router).url).toBe('/sign-in');
    expect(load).not.toHaveBeenCalled();
  });
  it('follows same-route query changes and keeps the active month when discard is cancelled', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/budget?month=2025-12');
    await harness.navigateByUrl('/budget?month=2026-01');
    await harness.fixture.whenStable();
    expect(load).toHaveBeenLastCalledWith('2026-01-01');
    const input = harness.routeNativeElement!.querySelector<HTMLInputElement>(
      '[formcontrolname=expected]',
    )!;
    input.value = '300';
    input.dispatchEvent(new Event('input'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      await harness.navigateByUrl('/budget?month=2026-02');
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toContain('month=2026-01');
      expect(input.value).toBe('300');
    } finally {
      confirm.mockRestore();
    }
  });
  it('counts required and extra debt toward different targets and focuses malformed amounts', async () => {
    session.set({ user: { id: 'a' } });
    const line = {
      id: 'r',
      category_id: 'c',
      category: 'Loan',
      kind: 'required_debt',
      planned: 100000,
      actual: 0,
    };
    load.mockResolvedValue({
      ...blankPlan('2025-12-01'),
      expected_pay: 200000,
      version: 1,
      lines: [line, { ...line, id: 'b', kind: 'extra_debt', planned: 40000, actual: null }],
    });
    const harness = await RouterTestingHarness.create('/budget?month=2025-12');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const groups = page.querySelectorAll('.target-grid > div');
    expect(groups[0].textContent).toContain('Planned EUR 1,000.00');
    expect(groups[2].textContent).toContain('EUR 0.00 vs target');
    expect(page.querySelector('select[formcontrolname=currency]:enabled')).toBeNull();
    expect(page.querySelector<HTMLInputElement>('[formcontrolname=planned]')!.readOnly).toBe(true);
    expect(
      page.querySelector('fieldset.allocation input[formcontrolname=category]:read-only'),
    ).toBeTruthy();
    const input = page.querySelectorAll<HTMLInputElement>('[formcontrolname=planned]')[1];
    input.value = '1.234';
    input.dispatchEvent(new Event('input'));
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(input.getAttribute('aria-describedby')!)?.textContent).toContain(
      'Allocation 2',
    );
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Allocation 2');
    input.value = '0';
    input.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    expect(page.querySelector('[role=alert]')).toBeNull();
    expect(input.getAttribute('aria-invalid')).not.toBe('true');
  });
  it('keeps the focused view navigation mounted when the next view fails to load', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/budget?month=2026-01');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const actuals = Array.from(page.querySelectorAll<HTMLElement>('.views button,.views a')).find(
      (x) => x.textContent.trim() === 'Actuals',
    )!;
    load.mockRejectedValueOnce(new Error('offline'));
    actuals.focus();
    actuals.click();
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(actuals);
    expect(page.contains(actuals)).toBe(true);
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Could not load');
    expect(page.querySelector('app-silk-state[data-state=error]')).toBeTruthy();
    expect(page.querySelector('app-silk-state[data-state=empty]')).toBeNull();
  });
  it('ignores a stale month response and clears the view on sign out', async () => {
    session.set({ user: { id: 'a' } });
    let resolve!: (value: unknown) => void;
    load
      .mockReturnValueOnce(new Promise((r) => (resolve = r)))
      .mockResolvedValueOnce({ ...blankPlan('2026-01-01'), expected_pay: 100, version: 1 });
    const harness = await RouterTestingHarness.create('/budget?month=2025-12');
    const page = harness.routeNativeElement!;
    expect(load).toHaveBeenCalledWith('2025-12-01');
    expect(page.querySelector('app-silk-state[data-state=loading]')).toBeTruthy();
    const month = page.querySelector<HTMLInputElement>('input[type=month]')!;
    month.value = '2026-01';
    month.dispatchEvent(new Event('input'));
    month.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/budget?month=2026-01');
    resolve({ ...blankPlan('2025-01-01'), expected_pay: 999 });
    await harness.fixture.whenStable();
    expect(page.querySelector<HTMLInputElement>('[formcontrolname=expected]')!.value).toBe('1.00');
    session.set(null);
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/sign-in');
  });
  it('keeps the worked plan and disables targets without changing amounts after a failed save', async () => {
    session.set({ user: { id: 'a' } });
    const plan = {
      ...blankPlan('2026-01-01'),
      expected_pay: 220000,
      annual_tax: 240000,
      version: 1,
      lines: [
        {
          id: 'r',
          category_id: 'c',
          category: 'Rent',
          kind: 'essentials',
          planned: 185000,
          actual: null,
        },
      ],
    };
    load.mockResolvedValue(plan);
    save.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(2);
    const harness = await RouterTestingHarness.create('/budget');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.textContent).toContain('EUR 150.00');
    expect(page.textContent).toContain('EUR 1,000.00');
    page.querySelector<HTMLInputElement>('[formcontrolname=targetsEnabled]')!.click();
    await harness.fixture.whenStable();
    expect(page.textContent).toContain('EUR 150.00');
    expect(page.textContent).not.toContain('EUR 1,000.00');
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Could not save');
    expect(document.activeElement).toBe(page.querySelector('[role=alert]'));
    expect(page.querySelector<HTMLInputElement>('[formcontrolname=planned]')!.value).toBe(
      '1850.00',
    );
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(save.mock.calls[0][0]).toEqual(save.mock.calls[1][0]);
    expect(page.textContent).toContain('Plan saved.');
    expect(document.activeElement).toBe(page.querySelector('.save-status'));
    const received = page.querySelector<HTMLInputElement>('[formcontrolname=received]')!;
    received.value = '1900';
    received.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    expect(page.textContent).toContain('Overallocated');
    expect(page.textContent).toContain('EUR 150.00');
  });

  it('keeps a dirty plan without a prompt when the link only spells out the current month', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/budget');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const pay = page.querySelector<HTMLInputElement>('#expected')!;
    pay.value = '125';
    pay.dispatchEvent(new Event('input'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      page.querySelector<HTMLAnchorElement>('.views a')!.click();
      await harness.fixture.whenStable();
      expect(confirm).not.toHaveBeenCalled();
      expect(load).toHaveBeenCalledOnce();
      expect(pay.value).toBe('125');
      await harness.navigateByUrl('/budget?view=savings');
      expect(confirm).toHaveBeenCalledOnce();
    } finally {
      confirm.mockRestore();
    }
  });

  it('associates an incorrect split total with every target and a bad value with just its field', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/budget');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const savings = page.querySelector<HTMLInputElement>('#savings')!;
    savings.value = '21';
    savings.dispatchEvent(new Event('input'));
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelectorAll('.percent [aria-invalid=true]')).toHaveLength(3);
    expect(document.activeElement?.id).toBe('needs');
    expect(
      document.getElementById(savings.getAttribute('aria-describedby')!)?.textContent,
    ).toContain('100%');
    savings.value = '-1';
    savings.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    expect(page.querySelectorAll('.percent [aria-invalid=true]')).toHaveLength(1);
    expect(savings.getAttribute('aria-invalid')).toBe('true');
  });
});
