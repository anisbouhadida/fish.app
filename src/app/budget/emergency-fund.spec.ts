import { Component, input, viewChild } from '@angular/core';
import { PageStatus } from '../shared/page-status';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EmergencyFund } from './emergency-fund';
import { EmergencyService } from './emergency-service';
import { blankPlan, type MonthlyPlan } from './budget-model';

@Component({
  imports: [EmergencyFund, PageStatus],
  template: `
    <main>
      <app-emergency-fund #view [plan]="plan()" />
      <app-page-status [read]="view.pageRead()" />
    </main>
  `,
})
class TestPage {
  readonly fund = viewChild.required(EmergencyFund);
  readonly plan = input.required<MonthlyPlan>();
}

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
    const fixture = TestBed.createComponent(TestPage);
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
  it('offers a local retry on load failure and restores the calculator', async () => {
    load.mockRejectedValueOnce(new Error('offline'));
    const { page, fixture } = await render();
    const retry = page.querySelector<HTMLButtonElement>('app-load-error button')!;
    expect(page.querySelector('h1')?.textContent).toContain('your emergency fund');
    expect(page.querySelector('#emergency-heading')).toBeNull();
    retry.focus();
    retry.click();
    await fixture.whenStable();
    expect(page.querySelector('app-silk-state')).toBeNull();
    expect(document.activeElement).toBe(page.querySelector('#emergency-heading'));
    expect(page.querySelector('progress')).toBeTruthy();
  });

  it('shows the worked example and traces complete prior months when switching to median', async () => {
    const { page, fill } = await render();
    expect(page.textContent).toContain('EUR 6,000.00');
    expect(page.textContent).toContain('2.5');
    expect(page.textContent).toContain('EUR 3,500.00');
    const progress = page.querySelector('progress')!;
    expect(progress.value).toBe(250000);
    expect(progress.max).toBe(600000);
    expect(page.querySelectorAll('input[type=checkbox]')).toHaveLength(1);
    await fill('select', 'median');
    expect(page.textContent).toContain('EUR 4,800.00');
    expect(page.textContent).toContain('Missing actual');
    expect(page.textContent).toContain('January 2026');
  });
  it('distinguishes a cent short, exactly funded and surplus coverage on a bounded meter', async () => {
    load.mockResolvedValue({ ...fund, holdings: [{ ...holding, balance: 700000 }] });
    const { page, fill } = await render();
    for (const [amount, label, gap, value] of [
      ['5999.99', 'Just under 6 months covered', 'EUR 0.01 still needed', 599999],
      ['6000', '6 of 6 months covered', 'Target reached', 600000],
      ['6000.01', 'Just over 6 months covered', 'Target reached', 600000],
      ['7000', '7 months covered', 'Target reached', 600000],
    ] as const) {
      await fill('#portion-0', amount);
      expect(page.querySelector('.coverage strong')?.textContent).toContain(label);
      expect(page.querySelector('.gap strong')?.textContent).toContain(gap);
      const meter = page.querySelector('progress')!;
      expect(meter.value).toBe(value);
      expect(meter.getAttribute('aria-valuetext')).toContain(gap);
    }
  });

  it('keeps coverage and gap announcements mounted across baseline changes', async () => {
    load.mockResolvedValue({ ...fund, history: [] });
    const { page, fill } = await render();
    const live = page.querySelector('.summary [aria-live="polite"]')!;
    expect(live.textContent).toContain('2.5 of 6 months covered');
    expect(live.textContent).toContain('EUR 3,500.00 still needed');
    expect(live.querySelector('button')).toBeNull();
    await fill('select', 'median');
    expect(live.isConnected).toBe(true);
    expect(live.textContent).toContain('Coverage and gap are unavailable');
    expect(page.querySelector('progress')).toBeNull();
    await fill('select', 'plan');
    await fill('#portion-0', '3000');
    expect(live.textContent).toContain('3 of 6 months covered');
    expect(live.textContent).toContain('EUR 3,000.00 still needed');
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
    fixture.componentInstance.fund().reloadPlan.subscribe(refresh);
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
    expect(document.activeElement).toBe(page.querySelector('h2'));
    await fill('input[type=number]', '0');
    await submit();
    expect(document.activeElement).toBe(page.querySelector('input[type=number]'));
    expect(save).not.toHaveBeenCalled();
  });
  it('returns lost focus to the save error', async () => {
    save.mockRejectedValueOnce(new Error('offline'));
    const { page, submit } = await render();
    await submit();
    expect(document.activeElement).toBe(page.querySelector('#fund-error'));
  });

  it('respects focus moved during a delayed save', async () => {
    let finish!: (version: number) => void;
    save.mockReturnValueOnce(new Promise<number>((resolve) => (finish = resolve)));
    const { page, fixture } = await render();
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    const heading = page.querySelector('h2')!;
    heading.focus();
    finish(2);
    await fixture.whenStable();
    expect(page.querySelector('#fund-saved')).toBeTruthy();
    expect(document.activeElement).toBe(heading);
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

  it('keeps the invalid target described when another portion changes', async () => {
    const { page, fill, submit } = await render();
    const months = page.querySelector('#months')!;
    let description: string | null = null;
    months.addEventListener('focus', () => (description = months.getAttribute('aria-describedby')));
    await fill('#months', '0');
    await submit();
    await fill('#portion-0', '100');
    expect(months.getAttribute('aria-invalid')).toBe('true');
    expect(description).toBe('fund-error');
    expect(page.querySelector('#fund-error')?.textContent).toContain('positive whole');
    await fill('#months', '6');
    expect(page.querySelector('#fund-error')).toBeNull();
  });
});
