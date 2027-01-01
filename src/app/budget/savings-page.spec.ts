import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Auth } from '../auth/auth';
import { Budget } from './budget';
import { BudgetService } from './budget-service';
import { SavingsWindow } from './savings-history';
import { SavingsPage } from './savings-page';
import { SavingsService } from './savings-service';

describe('Savings route', () => {
  const session = signal<object | null>(null);
  const load = vi.fn();
  const activity = vi.fn();
  beforeEach(() => {
    session.set({ user: { id: 'a' } });
    load.mockReset().mockResolvedValue(null);
    activity.mockReset().mockResolvedValue([]);
    const providers = [{ provide: BudgetService, useValue: { load } }];
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        SavingsWindow,
        { provide: Auth, useValue: { session, ready: Promise.resolve(), configured: true } },
        {
          provide: SavingsService,
          useValue: {
            activity,
            allActivity: activity,
            destinations: async () => [
              { holding_id: 'h', name: 'Vault', category: 'cash', currency: 'EUR' },
            ],
          },
        },
      ],
    })
      .overrideComponent(Budget, { set: { providers } })
      .overrideComponent(SavingsPage, { set: { providers } });
  });

  it('keeps Budget and Savings views separate and carries the month between them', async () => {
    const harness = await RouterTestingHarness.create('/budget?month=2026-01');
    await harness.fixture.whenStable();
    const shell = harness.routeNativeElement!;
    const views = () => Array.from(shell.querySelectorAll('.views a'), (a) => a.textContent.trim());
    const active = () => shell.querySelector('nav[aria-label=Main] [aria-current=page]');
    expect(views()).toEqual([]);
    expect(active()?.textContent.trim()).toBe('Budget');
    shell.querySelector<HTMLAnchorElement>('nav[aria-label=Main] a[href^="/savings"]')!.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/savings?month=2026-01');
    expect(active()?.textContent.trim()).toBe('Savings');
    expect(shell.querySelector('h1')?.textContent.trim()).toBe('Savings');
    expect(views()).toEqual(['Activity', 'Emergency fund']);
    expect(activity).toHaveBeenCalledWith();
    expect(shell.querySelector('app-savings input[name=amount]')).toBeTruthy();
    shell.querySelector<HTMLAnchorElement>('.views a:last-child')!.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/savings?month=2026-01&view=emergency');
    expect(shell.querySelector('.views [aria-current=page]')?.textContent.trim()).toBe(
      'Emergency fund',
    );
    expect(shell.querySelector('app-savings')).toBeNull();
    expect(
      shell.querySelector('nav[aria-label=Main] a[href^="/budget"]')?.getAttribute('href'),
    ).toBe('/budget?month=2026-01');
  });

  it.each([
    ['savings', '/savings?month=2026-03'],
    ['emergency', '/savings?month=2026-03&view=emergency'],
  ])('redirects the old %s bookmark before opening the editor', async (view, address) => {
    const harness = await RouterTestingHarness.create('/budget?month=2026-03&view=' + view);
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(address);
    expect(load).toHaveBeenCalledExactlyOnceWith('2026-03-01');
  });

  it('protects the direct link', async () => {
    session.set(null);
    await RouterTestingHarness.create('/savings');
    expect(TestBed.inject(Router).url).toBe('/sign-in');
    expect(load).not.toHaveBeenCalled();
  });

  it('keeps an unsaved entry when a month, view or page change is cancelled', async () => {
    const harness = await RouterTestingHarness.create('/savings?month=2026-01');
    await harness.fixture.whenStable();
    const shell = harness.routeNativeElement!;
    const amount = shell.querySelector<HTMLInputElement>('input[name=amount]')!;
    amount.value = '100';
    amount.dispatchEvent(new Event('input'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      await harness.navigateByUrl('/savings?month=2026-02');
      expect(TestBed.inject(Router).url).toBe('/savings?month=2026-01');
      await harness.navigateByUrl('/savings?month=2026-01&view=emergency');
      await harness.navigateByUrl('/budget');
      expect(confirm).toHaveBeenCalledTimes(3);
      expect(TestBed.inject(Router).url).toBe('/savings?month=2026-01');
      expect(amount.isConnected).toBe(true);
      expect(amount.value).toBe('100');
      expect(load).toHaveBeenCalledOnce();
    } finally {
      confirm.mockRestore();
    }
  });

  it('retries a failed plan read on the selected savings month', async () => {
    load.mockRejectedValueOnce(new Error('offline'));
    const harness = await RouterTestingHarness.create('/savings?month=2026-02');
    await harness.fixture.whenStable();
    const shell = harness.routeNativeElement!;
    expect(shell.querySelector('app-load-error h1')?.textContent).toContain('your savings');
    expect(shell.querySelector('app-savings')).toBeNull();
    shell.querySelector<HTMLButtonElement>('app-load-error button')!.click();
    await harness.fixture.whenStable();
    expect(shell.querySelector('app-load-error')).toBeNull();
    expect(activity).toHaveBeenCalledWith();
  });
});
