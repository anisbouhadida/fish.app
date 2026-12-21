import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EmergencyFund } from './emergency-fund';
import { EmergencyService } from './emergency-service';
import { blankPlan } from './budget-model';

describe('Emergency fund', () => {
  const load = vi.fn(),
    save = vi.fn();
  const rent = {
    id: 'a',
    category_id: 'r',
    category: 'Rent',
    kind: 'essentials',
    planned: 100000,
    actual: null,
  };
  const plan = {
    ...blankPlan('2026-03-01'),
    version: 1,
    lines: [rent, { ...rent, id: 's', category_id: 'z', kind: 'savings' }],
  };
  const holding = {
    holding_id: 'b',
    name: 'Shared',
    category: 'bank',
    currency: 'EUR',
    balance: 400000,
    valuation_date: '2026-01-01',
    reserved: 250000,
    closed_on: null,
  };
  const fund = {
    version: 1,
    plan_version: 1,
    target_months: 6,
    method: 'plan',
    categories: ['r'],
    holdings: [holding],
    as_of: '2026-03-01',
    history: [
      { ...plan, month: '2026-01-01', lines: [{ ...rent, actual: 80000 }] },
      { ...plan, month: '2026-02-01' },
    ],
  };
  beforeEach(() => {
    load.mockReset().mockResolvedValue(fund);
    save.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: EmergencyService, useValue: { load, save } }],
    });
  });
  async function render() {
    const fixture = TestBed.createComponent(EmergencyFund);
    fixture.componentRef.setInput('plan', plan);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const fill = async (selector: string, value: string) => {
      const input = page.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(
        new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }),
      );
      await fixture.whenStable();
    };
    const submit = async () => {
      page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
      await fixture.whenStable();
    };
    return { fixture, page, fill, submit };
  }
  it('shows the worked example and traces complete prior months when switching to median', async () => {
    const { page, fill } = await render();
    expect(page.textContent).toContain('EUR 6,000.00');
    expect(page.textContent).toContain('2.5');
    expect(page.textContent).toContain('EUR 3,500.00');
    expect(page.querySelectorAll('input[type=checkbox]')).toHaveLength(1);
    await fill('select', 'median');
    expect(page.textContent).toContain('EUR 4,800.00');
    expect(page.textContent).toContain('Missing actual');
    expect(page.textContent).toContain('2026-01');
  });
  it('excludes a stale portion, focuses it and saves a correction with the same ID on retry', async () => {
    load.mockResolvedValue({ ...fund, holdings: [{ ...holding, balance: 50000 }] });
    save.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(2);
    const { page, fill, submit } = await render();
    expect(page.textContent).toContain('Excluded');
    expect(page.querySelector('.gap')?.textContent).toContain('EUR 6,000.00');
    await submit();
    expect(document.activeElement).toBe(page.querySelector('input[inputmode=decimal]'));
    expect(save).not.toHaveBeenCalled();
    await fill('input[inputmode=decimal]', '400');
    await submit();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Could not confirm');
    await submit();
    expect(save.mock.calls[0]).toEqual(save.mock.calls[1]);
    expect(save.mock.calls[0][0]).toMatchObject({
      p_version: 1,
      p_plan_version: 1,
      p_portions: [{ holding_id: 'b', amount: 40000 }],
    });
  });
  it('still flags a stale balance when a selected expense is missing', async () => {
    load.mockResolvedValue({
      ...fund,
      categories: ['r', 'old'],
      holdings: [{ ...holding, balance: 100000 }],
    });
    const { page } = await render();
    expect(page.textContent).toContain('Amount exceeds the balance');
    expect(page.textContent).toContain('EUR 0.00');
    expect(page.querySelector('.gap')).toBeNull();
  });
  it('requests a fresh plan when a lost-response retry confirms a save against an older plan', async () => {
    save.mockRejectedValueOnce(new Error('lost')).mockResolvedValueOnce(2);
    const { fixture, submit, page } = await render();
    const refresh = vi.fn();
    fixture.componentInstance.reloadPlan.subscribe(refresh);
    await submit();
    load.mockResolvedValue({ ...fund, plan_version: 2, version: 2 });
    await submit();
    expect(refresh).toHaveBeenCalledOnce();
    expect(page.querySelector('.gap')).toBeNull();
  });
  it('requires explicit review of missing selected expenses before replacing settings', async () => {
    load.mockResolvedValue({ ...fund, categories: ['r', 'deleted'] });
    const { page, submit } = await render();
    expect(page.textContent).toContain('missing');
    await submit();
    expect(save).not.toHaveBeenCalled();
    expect(page.textContent).not.toContain('EUR 3,500.00');
  });
  it('recovers from a failed read and rejects an invalid target', async () => {
    load.mockRejectedValueOnce(new Error('offline'));
    const { page, fixture, fill, submit } = await render();
    page.querySelector('button')!.click();
    await fixture.whenStable();
    await fill('input[type=number]', '0');
    await submit();
    expect(document.activeElement).toBe(page.querySelector('input[type=number]'));
    expect(save).not.toHaveBeenCalled();
  });
  it('names each portion by holding and returns focus to the confirmation after saving', async () => {
    load.mockResolvedValue({
      ...fund,
      holdings: [holding, { ...holding, name: 'Wallet', holding_id: 'w', reserved: 0 }],
    });
    save.mockResolvedValueOnce(2);
    const { page, submit } = await render();
    const fields = page.querySelectorAll('input[inputmode=decimal]');
    expect(fields[0].getAttribute('aria-label')).toContain('Shared');
    expect(fields[1].getAttribute('aria-label')).toContain('Wallet');
    await submit();
    expect(document.activeElement).toBe(page.querySelector('[role=status]'));
  });
});
