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
  it('links to Review if there is no eligible destination', async () => {
    destinations.mockResolvedValue([]);
    const { page } = await render();
    expect(page.querySelector('p + p a[href="/review"]')?.textContent).toContain('Add a bank');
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
    expect(page.textContent).toContain('Planned savings EUR 300.00');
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
    expect(page.querySelector('h4')?.textContent).toContain('Net savings −50.00');
    expect(page.textContent).toContain('Planned savings EUR 200.00');
    expect(page.querySelectorAll('article')).toHaveLength(1);
  });
});
