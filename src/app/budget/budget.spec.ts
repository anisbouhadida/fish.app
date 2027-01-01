import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Auth } from '../auth/auth';
import { Budget } from './budget';
import { blankPlan, currentMonth, previousMonth } from './budget-model';
import { BudgetService } from './budget-service';
import { EmergencyService } from './emergency-service';
import { SavingsPage } from './savings-page';
import { SavingsService } from './savings-service';

describe('Budget route', () => {
  // jsdom does not implement the native dialog methods.
  beforeAll(() => {
    if (!HTMLDialogElement.prototype.showModal) {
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
    }
    return undefined;
  });
  const session = signal<object | null>(null);
  const load = vi.fn();
  const save = vi.fn();
  beforeEach(() => {
    vi.setSystemTime(new Date(2026, 0, 15));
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
    });
    const providers = [{ provide: BudgetService, useValue: { load, save } }];
    TestBed.overrideComponent(Budget, { set: { providers } });
    TestBed.overrideComponent(SavingsPage, { set: { providers } });
  });
  afterEach(() => vi.useRealTimers());
  async function createPlan(harness: RouterTestingHarness) {
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('.create-plan')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('dialog.planSheet[open] #sheet-heading')?.textContent).toContain(
      'Create a plan',
    );
  }

  async function editPlan(harness: RouterTestingHarness) {
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('.budgetActions button')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('dialog.planSheet[open]')).toBeTruthy();
  }

  it('keeps a blank month read-only until creation and returns focus on cancel', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/budget');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.budgetLead h2')?.textContent).toBe('Left to allocate');
    expect(page.querySelector('.budgetNumber')?.textContent).toContain('—');
    expect(page.querySelector('.empty-budget h2')?.textContent).toBe('No budget for January yet');
    expect(page.querySelector('.copy-plan, .budgetActions, .budgetStrip, .plan-editor')).toBeNull();
    await createPlan(harness);
    expect(document.activeElement).toBe(page.querySelector('#sheet-heading'));
    expect(page.querySelector('.section-heading h2')?.textContent).toBe('Allocations');
    expect(page.querySelector('.add-allocation')?.textContent).toContain('Add allocation');
    expect(page.querySelector('button[type=submit]:disabled')).toBeTruthy();
    page.querySelector<HTMLButtonElement>('.closeSheet')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.planSheet')).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('.create-plan'));
    expect(save).not.toHaveBeenCalled();
  });

  it('copies only the plan, discards the draft on cancel and saves a fresh zero pay', async () => {
    session.set({ user: { id: 'a' } });
    load.mockResolvedValueOnce(null).mockResolvedValueOnce({
      ...blankPlan('2025-12-01'),
      version: 1,
      received_pay: 240000,
      expected_pay: 230000,
      annual_tax: 12000,
      lines: [
        {
          id: 'one',
          category: 'Rent',
          category_id: 'home',
          kind: 'essentials',
          planned: 80000,
          actual: 78000,
        },
      ],
    });
    const harness = await RouterTestingHarness.create('/budget');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const copy = page.querySelector<HTMLButtonElement>('.copy-plan')!;
    expect(copy.textContent).toContain('EUR 800.00 planned');
    copy.click();
    await harness.fixture.whenStable();
    expect(page.querySelector<HTMLInputElement>('#planned-0')?.value).toBe('800.00');
    expect(page.querySelector('.spentValue')?.textContent).toContain('Not reported');
    for (const field of ['expected', 'received', 'annualTax']) {
      expect(page.querySelector<HTMLInputElement>('#' + field)?.value).toBe('');
    }
    const discard = vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      page.querySelector<HTMLButtonElement>('.summary button[type=button]')!.click();
      await harness.fixture.whenStable();
      expect(discard).toHaveBeenCalledOnce();
      expect(document.activeElement).toBe(copy);
    } finally {
      discard.mockRestore();
    }
    expect(save).not.toHaveBeenCalled();
    await createPlan(harness);
    expect(page.querySelector('.allocation')).toBeNull();
    const pay = page.querySelector<HTMLInputElement>('#received')!;
    pay.value = '0';
    pay.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    save.mockResolvedValueOnce(1);
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        month: '2026-01-01',
        received_pay: 0,
        lines: [],
      }),
    );
    expect(page.querySelector('.planSheet, .empty-budget')).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('.budgetActions button'));
  });

  it('recovers when a retry finds no prior allocations', async () => {
    session.set({ user: { id: 'a' } });
    load.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/budget');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('.copy-plan')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.copy-plan, .planSheet')).toBeNull();
    expect(page.querySelector('.empty-budget [role=status]')?.textContent).toContain(
      'December 2025',
    );
    expect(document.activeElement).toBe(page.querySelector('.create-plan'));
    await createPlan(harness);
    expect(page.querySelector('.draft-hint')?.textContent).toContain('take-home pay');
  });
  it.each(['/budget?month=2026-01&view=actuals', '/savings?month=2026-01&view=emergency'])(
    'offers one way to create the missing spending plan from %s',
    async (url) => {
      session.set({ user: { id: 'a' } });
      const harness = await RouterTestingHarness.create(url);
      await harness.fixture.whenStable();
      const page = harness.routeNativeElement!;
      expect(page.querySelector('app-silk-state img, app-actuals table')).toBeNull();
      const plan = page.querySelector<HTMLElement>(
        'app-silk-state[data-state=empty] :is(a,button)',
      )!;
      expect(plan.textContent).toContain('Add an expense');
      plan.click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/budget?month=2026-01');
      expect(page.querySelector('#category-0')).toBeTruthy();
      expect(document.activeElement).toBe(page.querySelector('#category-0'));
      expect(save).not.toHaveBeenCalled();
      save.mockResolvedValueOnce(1);
      for (const [selector, value] of [
        ['#category-0', 'Rent'],
        ['#planned-0', '450'],
      ]) {
        const field = page.querySelector<HTMLInputElement>(selector)!;
        field.value = value;
        field.dispatchEvent(new Event('input'));
      }
      page.querySelector<HTMLButtonElement>('.summary button[type=submit]')!.click();
      await harness.fixture.whenStable();
      expect(page.querySelector('.returnView')?.getAttribute('href')).toBe(url);
    },
  );
  it('keeps savings out of Actuals and allows retrying a failed savings read on the plan', async () => {
    session.set({ user: { id: 'a' } });
    const activity = vi
      .spyOn(TestBed.inject(SavingsService), 'activity')
      .mockRejectedValueOnce(new Error('offline'));
    load.mockResolvedValue({ ...blankPlan('2026-01-01'), version: 1 });
    const harness = await RouterTestingHarness.create('/budget?month=2026-01&view=actuals');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('app-savings-report, app-load-error')).toBeNull();
    expect(page.querySelector('app-actuals a')?.textContent).toContain('Add an expense');
    expect(activity).not.toHaveBeenCalled();
    page.querySelector<HTMLAnchorElement>('.view-links a')!.click();
    await harness.fixture.whenStable();
    page.querySelector<HTMLButtonElement>('.actualSavings button')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.actualSavings')?.textContent).toContain('Not reported');
    expect(activity).toHaveBeenCalledTimes(2);
  });
  it('shows the selected historical month without offering to create a past plan', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/budget?month=2025-12');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.historicalBudget')?.textContent).toContain('December 2025');
    expect(page.querySelector('form, .budgetActions')).toBeNull();
    page.querySelector<HTMLButtonElement>('.monthBar button')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.empty-budget h2')?.textContent).toContain(
      'No budget for January yet',
    );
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
    const harness = await RouterTestingHarness.create('/savings?month=2026-02&view=emergency');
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
        await harness.navigateByUrl('/savings?month=2026-02&view=emergency');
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
    await editPlan(harness);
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
    await createPlan(harness);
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

  it('uses the main currency on a new month and copies only categories across currencies', async () => {
    session.set({ user: { id: 'a', user_metadata: { fish_main_currency: 'DZD' } } });
    const previous = {
      ...blankPlan('2026-01-01'),
      version: 1,
      received_pay: 240000,
      lines: [
        {
          id: 'one',
          category: 'Rent',
          category_id: 'home',
          kind: 'essentials',
          planned: 80000,
          actual: 78000,
        },
      ],
    };
    load.mockResolvedValueOnce(null).mockResolvedValueOnce(previous);
    const harness = await RouterTestingHarness.create('/budget?month=2026-02');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.meterHeading')?.textContent).toContain('DZD');
    expect(page.querySelector('.copy-plan')?.textContent).toContain('1 category');
    expect(page.querySelector('.copy-plan')?.textContent).not.toContain('800.00');
    page.querySelector<HTMLButtonElement>('.copy-plan')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('#pay-heading')?.textContent).toContain('DZD');
    expect(page.querySelector('app-allocations')?.textContent).toContain('Rent');
    expect(page.querySelector<HTMLInputElement>('#planned-0')?.value).toBe('');
    expect(page.querySelector<HTMLInputElement>('#received')?.value).toBe('');
    expect(previous.lines[0].planned).toBe(80000);
  });

  it('ignores a prior-month lookup that finishes after navigation', async () => {
    session.set({ user: { id: 'a' } });
    let finish!: (plan: unknown) => void;
    load
      .mockResolvedValueOnce(null)
      .mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const harness = await RouterTestingHarness.create('/budget?month=2026-04');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement!.querySelector('.create-plan')).toBeTruthy();
    await harness.navigateByUrl('/budget?month=2026-06');
    await harness.fixture.whenStable();
    finish({ ...blankPlan('2026-03-01'), version: 1, lines: [{ category: 'Rent' }] });
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement!.querySelector('.copy-plan')).toBeNull();
    expect(harness.routeNativeElement!.querySelector('app-load-error')).toBeNull();
  });

  it('keeps the currency of a saved plan after a preference change', async () => {
    session.set({ user: { id: 'a', user_metadata: { fish_main_currency: 'DZD' } } });
    load.mockResolvedValueOnce({ ...blankPlan('2026-01-01'), version: 1 });
    const harness = await RouterTestingHarness.create('/budget?month=2026-01');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement!.querySelector('.budgetStrip')?.textContent).toContain('EUR');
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
    const copy = page.querySelector<HTMLButtonElement>('.copy-plan')!;
    expect(copy.textContent).toContain('2 categories');
    expect(copy.textContent).toContain('EUR 20.00 planned');
    copy.focus();
    copy.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.draft-hint')?.textContent).toContain('ready to edit');
    expect(document.activeElement).toBe(page.querySelector('#sheet-heading'));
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
    expect(load).toHaveBeenCalledWith('2026-01-01');
    expect(harness.routeNativeElement!.querySelector('.copy-plan')).toBeNull();
    await createPlan(harness);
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
    await editPlan(harness);
    const groups = page.querySelectorAll('.meterLegend>div');
    expect(groups[0].querySelector('b')?.textContent).toContain('1,000.00');
    expect(groups[0].querySelector('.targetAmount')?.textContent).toContain('1,000.00');
    expect(groups[2].querySelector('b')?.textContent).toContain('400.00');
    expect(groups[2].querySelector('.targetAmount')?.textContent).toContain('400.00');
    expect(page.querySelector('select[formcontrolname=currency]:enabled')).toBeNull();
    expect(page.querySelector<HTMLInputElement>('[formcontrolname=planned]')!.readOnly).toBe(false);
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
  it('reveals Actuals only after the first expense is saved, including a zero plan', async () => {
    session.set({ user: { id: 'a' } });
    save.mockRejectedValueOnce(new Error()).mockResolvedValue(1);
    const harness = await RouterTestingHarness.create('/budget?month=2026-01');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    expect(page.querySelector('.budgetActions a')).toBeNull();
    await createPlan(harness);
    page.querySelector<HTMLButtonElement>('.add-allocation')!.click();
    await harness.fixture.whenStable();
    for (const [selector, value] of [
      ['#category-0', 'Rent'],
      ['#planned-0', '0'],
    ]) {
      const field = page.querySelector<HTMLInputElement>(selector)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
    }
    const submit = page.querySelector<HTMLButtonElement>('.summary button[type=submit]')!;
    submit.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.budgetActions a')).toBeNull();
    expect(page.querySelector('.summary [role=alert]')).toBeTruthy();
    submit.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.budgetActions a')?.getAttribute('href')).toBe(
      '/budget?month=2026-01&view=actuals',
    );
    await editPlan(harness);
    page.querySelector<HTMLButtonElement>('.details-toggle')!.click();
    await harness.fixture.whenStable();
    page.querySelector<HTMLButtonElement>('[aria-label="Remove allocation 1"]')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.budgetActions a')).toBeTruthy();
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.budgetActions a')).toBeNull();
    load.mockResolvedValue({
      ...blankPlan('2026-02-01'),
      version: 1,
      lines: [
        {
          id: '2',
          category_id: 'savings',
          category: 'Savings',
          kind: 'savings',
          planned: 500,
          actual: null,
        },
      ],
    });
    await harness.navigateByUrl('/budget?month=2026-02');
    await harness.fixture.whenStable();
    expect(page.querySelector('.budgetActions a')).toBeNull();
  });

  it('replaces the view navigation during an outage and retries the same month', async () => {
    load.mockResolvedValue({
      ...blankPlan('2026-01-01'),
      version: 1,
      lines: [
        {
          id: '1',
          category_id: 'rent',
          category: 'Rent',
          kind: 'essentials',
          planned: 500,
          actual: null,
        },
      ],
    });
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/budget?month=2026-01');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const actuals = page.querySelector<HTMLElement>('.budgetActions a')!;
    load.mockRejectedValueOnce(new Error('offline'));
    actuals.focus();
    actuals.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('.budgetActions, .monthBar')).toBeNull();
    expect(page.querySelector('app-load-error h1')?.textContent).toContain('your actuals');
    expect(document.activeElement).toBe(page.querySelector('h1'));
    page.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await harness.fixture.whenStable();
    expect(load).toHaveBeenLastCalledWith('2026-01-01');
    expect(page.querySelector('.view-links a')?.textContent).toContain('Back to plan');
    expect(page.querySelector('app-load-error')).toBeNull();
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
    expect(page.querySelector('main h1')?.textContent).toContain('Monthly budget');
    expect(
      page.querySelector('.monthBar [aria-pressed=true]')?.getAttribute('aria-label'),
    ).toContain('December 2025');
    expect(page.querySelector('.plan-editor, app-actuals')).toBeNull();
    expect(page.querySelector('.plan .budgetLead')?.textContent).toContain('Left to allocate');
    expect(page.querySelector('.plan .groups')?.textContent).toContain('Savings');
    expect(page.querySelector('.pay-fields, .plan-summary, .empty-budget')).toBeNull();
    expect(page.querySelector('main [role=status]')?.textContent).toContain('Loading');
    await harness.navigateByUrl('/budget?month=2026-01');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/budget?month=2026-01');
    resolve({ ...blankPlan('2025-01-01'), expected_pay: 999 });
    await harness.fixture.whenStable();
    expect(page.querySelector('.budgetStrip')?.textContent).toContain('EUR 1.00');
    session.set(null);
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/sign-in');
  });
  it('keeps the worked plan and target amounts after a failed save', async () => {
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
    expect(page.querySelector('.budgetNumber')?.textContent).toContain('150.00');
    expect(page.querySelector('.targetAmount')).toBeNull();
    await editPlan(harness);
    expect(page.querySelector('.targetAmount')?.textContent).toContain('1,000.00');
    page.querySelector<HTMLElement>('#sheet-heading')!.blur();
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
    expect(document.activeElement).toBe(page.querySelector('.budgetActions button'));
    await editPlan(harness);
    const received = page.querySelector<HTMLInputElement>('[formcontrolname=received]')!;
    received.value = '1900';
    received.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    expect(page.textContent).toContain('Overallocated');
    expect(page.querySelector('.remainder')?.textContent).toContain('150.00');
  });

  it('keeps a dirty plan without a prompt when the link only spells out the current month', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/budget');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    await createPlan(harness);
    const pay = page.querySelector<HTMLInputElement>('#expected')!;
    const month = currentMonth();
    expect(load.mock.calls).toEqual([[month + '-01'], [previousMonth(month) + '-01']]);
    load.mockClear();
    pay.value = '125';
    pay.dispatchEvent(new Event('input'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      await harness.navigateByUrl('/budget?month=' + month);
      await harness.fixture.whenStable();
      expect(confirm).not.toHaveBeenCalled();
      expect(load).not.toHaveBeenCalled();
      expect(pay.value).toBe('125');
      await harness.navigateByUrl('/savings');
      expect(confirm).toHaveBeenCalledOnce();
    } finally {
      confirm.mockRestore();
    }
  });

  it('shows fixed targets on the same allocation bar and keeps reported spending when the plan changes', async () => {
    session.set({
      user: {
        id: 'a',
        user_metadata: {
          fish_budget_style: 'amount',
          fish_budget_amounts: { EUR: [150000, 50000, 50000] },
        },
      },
    });
    load.mockResolvedValue({
      ...blankPlan('2026-01-01'),
      version: 1,
      received_pay: 300000,
      lines: [
        {
          id: 'one',
          category_id: 'one',
          category: 'Groceries',
          kind: 'essentials',
          actual: 50000,
          planned: 36000,
        },
      ],
    });
    save.mockResolvedValueOnce(2);
    const harness = await RouterTestingHarness.create('/budget');
    await harness.fixture.whenStable();
    await editPlan(harness);
    const page = harness.routeNativeElement!;
    expect(page.querySelectorAll('.sheetMeter .segments')).toHaveLength(1);
    expect(page.querySelectorAll('.targetTick')).toHaveLength(3);
    expect(page.querySelector('.targetAmount')?.textContent).toContain('1,500.00');
    const amount = page.querySelector<HTMLInputElement>('#planned-0')!;
    amount.value = '510';
    amount.dispatchEvent(new Event('input'));
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(save.mock.calls[0][0]).toMatchObject({
      targets: null,
      lines: [{ actual: 50000, planned: 51000 }],
    });
    expect(page.querySelector('dialog.planSheet')).toBeNull();
  });
});
