import { Component, input } from '@angular/core';
import { Auth } from '../auth/auth';
import { PageStatus } from '../shared/page-status';
import { TestBed } from '@angular/core/testing';
import { SavingsWindow } from './savings-history';
import { Savings } from './savings';
import { SavingsService, SavingsError } from './savings-service';
import { BudgetService } from './budget-service';
import { blankPlan, type MonthlyPlan } from './budget-model';
import { provideRouter } from '@angular/router';

@Component({
  imports: [Savings, PageStatus],
  template: `
    <main>
      <app-savings unit="EUR" #view [plan]="plan()" />
      <app-page-status [read]="view.pageRead()" />
    </main>
  `,
})
class TestPage {
  readonly plan = input.required<MonthlyPlan>();
}

describe('Savings', () => {
  const destinations = vi.fn(),
    load = vi.fn(),
    activity = vi.fn(),
    save = vi.fn(),
    correct = vi.fn();
  beforeEach(() => {
    destinations
      .mockReset()
      .mockResolvedValue([
        { holding_id: 'h', name: 'Vault', category: 'bank', currency: 'EUR', amount: 50000 },
      ]);
    activity.mockReset().mockResolvedValue([]);
    save.mockReset();
    correct.mockReset();
    load.mockReset().mockResolvedValue(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        SavingsWindow,
        { provide: Auth, useValue: { session: () => null } },
        { provide: BudgetService, useValue: { load } },
        {
          provide: SavingsService,
          useValue: { destinations, allActivity: activity, save, correct },
        },
      ],
    });
  });
  async function render() {
    const fixture = TestBed.createComponent(TestPage);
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
    const page = fixture.nativeElement as HTMLElement;
    // jsdom does not implement native dialog methods.
    for (const dialog of page.querySelectorAll('dialog')) {
      dialog.showModal = () => {
        dialog.open = true;
      };
      dialog.close = () => {
        dialog.open = false;
      };
    }
    return { fixture, page };
  }
  it.each(['none', 'transfer', 'interest', 'withdrawal'])(
    'keeps an unreported contribution distinct from zero after %s',
    async (kind) => {
      if (kind !== 'none')
        activity.mockResolvedValue([
          {
            kind,
            month: '2026-01-01',
            currency: 'EUR',
            holding_id: 'h',
            name: 'Vault',
            category: 'bank',
            id: 'e',
            amount: 100,
            source_id: kind === 'transfer' ? 'other' : null,
            source_name: 'Joint',
          },
        ]);
      const { page } = await render();
      const figure = page.querySelector('.monthFigure')!;
      expect(figure.textContent).toContain('No contributions recorded');
      expect(figure.textContent).toContain('EUR 200.00 planned');
      expect(figure.textContent).not.toContain('below plan');
      expect(figure.querySelector('progress')).toBeNull();
      expect(page.querySelector('.reportStats dd')?.textContent.trim()).toBe('—');
      expect(page.querySelector('app-savings-report .glass strong')?.textContent.trim()).toBe('—');
      if (kind === 'withdrawal')
        expect(figure.querySelector('.major')?.textContent).toContain('1.00');
    },
  );

  it('uses the picker reference when only one of two namesakes has activity', async () => {
    const bank = { name: 'Joint', category: 'bank', currency: 'EUR', amount: 50000 };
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
    expect(page.querySelector('.monthFigure')?.textContent).toContain('EUR 199.00 below plan');
    expect(page.querySelector('progress')?.value).toBe(100);
    expect(page.querySelector('option[value=first]')?.textContent).toContain('first');
    expect(page.querySelector('.breakdownTable .reportLine strong')?.textContent).toContain(
      'first',
    );
  });

  it('explains the month-end requirement and links to balances when no destination qualifies', async () => {
    destinations.mockResolvedValue([]);
    const { page } = await render();
    const empty = page.querySelector('app-silk-state[data-state=empty]');
    expect(empty?.textContent).toContain('31 Jan 2026');
    expect(empty?.querySelector('a')?.getAttribute('href')).toBe(
      '/review?view=balances&currency=EUR',
    );
    expect(empty?.querySelector('img')).toBeNull();
    expect(empty?.querySelector('a')?.textContent).toContain('Add a savings destination');
  });
  it('keeps monthly plans visible while an account is needed', async () => {
    destinations.mockResolvedValue([]);
    const { fixture, page } = await render();
    expect(page.querySelector('.monthFigure')?.textContent).toContain('EUR 200.00 planned');
    fixture.componentRef.setInput('plan', blankPlan('2026-02-01'));
    await fixture.whenStable();
    expect(page.querySelector('.monthFigure')?.textContent).toContain('No savings target');
    expect(page.querySelector('.recording app-silk-state')?.textContent).toContain(
      'Where do you keep your savings?',
    );
  });
  it('keeps quiet monthly totals visible and the entry form in a separate dialog', async () => {
    const { page } = await render();
    expect(page.querySelector('.emptyHistory')?.textContent).toContain('Record a contribution');
    expect(page.querySelector('app-savings-history button')).toBeNull();
    const totals = [...page.querySelectorAll('.reportStats dd')];
    expect(totals.map((item) => item.textContent.trim())).toEqual(['—', '—', '—']);
    expect(page.querySelector('.monthActivity')?.textContent).toContain(
      'No entries for January 2026',
    );
    expect(page.querySelector('dialog.recording form')).toBeTruthy();
    expect(page.querySelector('.recordMain')?.textContent).toContain('Record activity');
  });
  it('formats chart ticks like the amounts while keeping English month labels', async () => {
    const user = { user_metadata: { fish_number_format: 'fr-FR' } };
    TestBed.overrideProvider(Auth, { useValue: { session: () => ({ user }) } });
    activity.mockResolvedValue([
      {
        month: '2001-01-01',
        kind: 'contribution',
        holding_id: 'h',
        name: 'Vault',
        currency: 'EUR',
        category: 'bank',
        amount: 150,
      },
    ]);
    const { page, fixture } = await render();
    page.querySelector<HTMLButtonElement>('.periods button:last-child')!.click();
    await fixture.whenStable();
    expect(page.querySelector('.plotArea .rule:not(.base) span')?.textContent).toBe('0,5');
    const description = page.querySelector('.plotArea button')?.getAttribute('aria-label');
    expect(description).toContain('January 2001');
    expect(description).toContain('Contributions 1,50');
  });

  it('shows earlier activity on demand with one Tab stop', async () => {
    activity.mockResolvedValue([
      {
        month: '2001-01-01',
        kind: 'interest',
        holding_id: 'h',
        name: 'Vault',
        currency: 'EUR',
        category: 'bank',
        amount: 300,
      },
    ]);
    const { page, fixture } = await render();
    expect(page.querySelector('.emptyHistory')?.textContent).toContain('Choose All');
    page.querySelector<HTMLButtonElement>('.periods button:last-child')!.click();
    await fixture.whenStable();
    expect(page.querySelectorAll('.plotArea button[tabindex="0"]')).toHaveLength(1);
    expect(page.querySelector('.plotArea button')?.getAttribute('aria-label')).toContain(
      'Interest 3.00',
    );
  });

  it('keeps the entry form usable when only the activity report fails', async () => {
    activity.mockRejectedValueOnce(new Error('offline'));
    const { page } = await render();
    expect(page.querySelector('app-savings-report [role=alert]')).toBeTruthy();
    expect(page.querySelector('app-load-error, app-silk-state img')).toBeNull();
    expect(page.querySelector('select[name=destination]:enabled')).toBeTruthy();
    expect(page.querySelector('button[type=submit]:enabled')).toBeTruthy();
  });
  it('keeps the report available while destinations are unavailable', async () => {
    destinations.mockRejectedValueOnce(new Error('offline'));
    const { page } = await render();
    expect(page.querySelector('app-savings-report')?.textContent).toContain('EUR 200.00 planned');
    expect(page.querySelector('.recording')?.textContent).toContain('Retry destinations');
    expect(page.querySelector('app-silk-state[data-state=empty]')).toBeNull();
  });
  it('focuses invalid fields and identifies the selected currency before saving', async () => {
    const { fixture, page } = await render();
    page.querySelector<HTMLButtonElement>('.recordMain')!.click();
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
    page.querySelector<HTMLButtonElement>('.recordMain')!.click();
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
    expect(page.querySelector('.recordMain')?.textContent).toContain('Entry saved');
    expect(page.textContent).toContain('EUR 300.00 planned');
  });
  it('protects the entry from duplicate saves while a request is pending', async () => {
    let resolve!: (value: string) => void;
    save.mockReturnValueOnce(new Promise<string>((done) => (resolve = done)));
    const { fixture, page } = await render();
    page.querySelector<HTMLButtonElement>('.recordMain')!.click();
    const holding = page.querySelector('select')!;
    holding.value = 'h';
    holding.dispatchEvent(new Event('change'));
    const amount = page.querySelector<HTMLInputElement>('input[name=amount]')!;
    amount.value = '200';
    amount.dispatchEvent(new Event('input'));
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    expect(save).toHaveBeenCalledOnce();
    expect(page.querySelector('.recording fieldset[disabled]')).toBeTruthy();
    resolve('saved');
    await Promise.resolve();
    await fixture.whenStable();
    expect(page.querySelector('.recordMain')?.textContent).toContain('Entry saved');
  });

  it('requires an explicit new entry after an edited retry finds the prior save', async () => {
    const conflict = new SavingsError('Already saved', true);
    save.mockRejectedValueOnce(new Error('lost')).mockRejectedValueOnce(conflict);
    const { fixture, page } = await render();
    page.querySelector<HTMLButtonElement>('.recordMain')!.click();
    const holding = page.querySelector('select')!;
    holding.value = 'h';
    holding.dispatchEvent(new Event('change'));
    const amount = page.querySelector<HTMLInputElement>('input[name=amount]')!;
    for (const value of ['200', '210']) {
      amount.value = value;
      amount.dispatchEvent(new Event('input'));
      page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await fixture.whenStable();
    }
    expect(save.mock.calls[1][0].id).toBe(save.mock.calls[0][0].id);
    expect(page.querySelector('button[type=submit]:enabled')).toBeNull();
    expect(page.textContent).toContain('Start a new entry');
    page.querySelector<HTMLButtonElement>('.entryButtons button:last-child')!.click();
    await fixture.whenStable();
    expect(page.querySelector<HTMLInputElement>('input[name=amount]')?.value).toBe('');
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
    expect(page.querySelector('.monthFigure .major')?.textContent).toContain('−50.00');
    expect(page.textContent).toContain('EUR 200.00 planned');
    expect(page.querySelectorAll('.monthFigure')).toHaveLength(1);
    expect(page.querySelector('.movements b')?.textContent).toContain('−EUR 50.00');
  });

  it('offers a single retry when both reads fail and restores the report independently', async () => {
    destinations
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'));
    activity.mockRejectedValueOnce(new Error('offline'));
    const { fixture, page } = await render();
    expect(page.querySelector('h1')?.textContent).toContain('your savings');
    expect(page.querySelector('app-savings-report')?.hasAttribute('hidden')).toBe(true);
    const retry = page.querySelector<HTMLButtonElement>('app-load-error button')!;
    retry.focus();
    retry.click();
    await fixture.whenStable();
    expect(page.querySelector('app-load-error')).toBeNull();
    expect(page.querySelector('app-savings-report')?.hasAttribute('hidden')).toBe(false);
    expect(document.activeElement).toBe(page.querySelector('app-savings-report h2'));
    expect(activity).toHaveBeenCalledTimes(2);
    expect(load).not.toHaveBeenCalled();
    page.querySelector<HTMLButtonElement>('.recordMain')!.click();
    page.querySelector<HTMLButtonElement>('.recording .entryBody button')!.click();
    await fixture.whenStable();
    expect(destinations).toHaveBeenCalledTimes(3);
    expect(activity).toHaveBeenCalledTimes(2);
    expect(document.activeElement?.textContent).toContain('Record activity');
  });

  it('checks both accounts before recording a transfer and previews the effect', async () => {
    const account = {
      name: 'Vault',
      category: 'bank',
      currency: 'EUR',
      holding_id: 'h',
      amount: 50000,
    };
    destinations.mockResolvedValue([account, { ...account, holding_id: 'b', amount: 10000 }]);
    const { fixture, page } = await render();
    page.querySelector<HTMLButtonElement>('.recordMain')!.click();
    page.querySelector<HTMLInputElement>('.recording .kindChoice label:last-child input')?.click();
    await fixture.whenStable();
    const source = page.querySelector<HTMLSelectElement>('select[name=source]')!;
    source.value = 'h';
    source.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const destination = page.querySelector<HTMLSelectElement>('select[name=destination]')!;
    expect(destination.querySelector<HTMLOptionElement>('option[value=h]')?.disabled).toBe(true);
    destination.value = 'b';
    destination.dispatchEvent(new Event('change'));
    const amount = page.querySelector<HTMLInputElement>('input[name=amount]')!;
    amount.value = '600';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    const submit = page.querySelector<HTMLButtonElement>('.recording button[type=submit]')!;
    submit.click();
    await fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('EUR 500.00');
    expect(save).not.toHaveBeenCalled();
    amount.value = '150';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    const impact = page.querySelector('.entryImpact')?.textContent;
    expect(impact).toMatch(/Vault · h.*Vault · b/s);
    expect(impact).toContain('350.00');
    expect(impact).toContain('250.00');
    expect(impact).toContain('Unchanged');
    submit.click();
    await fixture.whenStable();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'transfer', source_id: 'h', holding_id: 'b', amount: 15000 }),
    );
  });

  it.each(['edit', 'delete'])(
    'previews and commits %s with one request ID and refreshes account balances',
    async (action) => {
      const entry = {
        id: 'e',
        month: '2026-01-01',
        name: 'Vault',
        holding_id: 'h',
        category: 'bank',
        currency: 'EUR',
        kind: 'contribution',
        amount: 10000,
        purpose: null,
        version: 3,
      };
      activity.mockResolvedValue([entry]);
      correct.mockResolvedValue({
        balances: [
          {
            name: 'Vault',
            month: entry.month,
            before: 50000,
            after: action === 'edit' ? 55000 : 40000,
          },
        ],
        budgets: [
          {
            month: entry.month,
            hasPlan: true,
            before: 10000,
            after: action === 'edit' ? 15000 : 0,
          },
        ],
      });
      const { fixture, page } = await render();
      page.querySelector<HTMLButtonElement>('.movements .editMovement')!.click();
      await fixture.whenStable();
      const dialog = page.querySelector<HTMLDialogElement>('dialog.correction')!;
      expect(dialog.open).toBe(true);
      expect(correct).not.toHaveBeenCalled();
      if (action === 'edit') {
        const amount = dialog.querySelector<HTMLInputElement>('[name=correctAmount]')!;
        amount.value = '150';
        amount.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        dialog.querySelector<HTMLButtonElement>('.deleteEntry')!.click();
      }
      await fixture.whenStable();
      expect(correct).toHaveBeenCalledWith(
        expect.any(String),
        entry,
        action === 'edit' ? expect.objectContaining({ amount: 15000 }) : null,
        true,
      );
      expect(dialog.querySelector('.entryImpact')?.textContent).toContain(
        action === 'edit' ? '550.00' : '400.00',
      );
      dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await fixture.whenStable();
      expect(correct).toHaveBeenCalledTimes(2);
      expect(correct.mock.calls[1]).toEqual([...correct.mock.calls[0].slice(0, 3), false]);
      expect(dialog.open).toBe(false);
      expect(destinations).toHaveBeenCalledTimes(3);
      expect(activity).toHaveBeenCalledTimes(2);
      expect(page.querySelector('app-savings-report > .correctionFeedback')?.textContent).toContain(
        action === 'edit' ? 'Entry updated' : 'Entry deleted',
      );
    },
  );
});
