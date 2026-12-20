import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Auth } from '../auth/auth';
import { HistoryService } from '../dashboard/history-service';
import { Review } from './review';
import { ReviewService } from './review-service';

describe('Review route', () => {
  const session = signal<object | null>(null);
  const load = vi.fn();
  const save = vi.fn();
  beforeEach(() => {
    session.set(null);
    load.mockReset().mockResolvedValue([]);
    save.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: Auth, useValue: { session, ready: Promise.resolve(), configured: true } },
      ],
    }).overrideComponent(Review, {
      set: { providers: [{ provide: ReviewService, useValue: { load, save } }] },
    });
  });
  it('protects a deep link', async () => {
    await RouterTestingHarness.create('/review');
    expect(TestBed.inject(Router).url).toBe('/sign-in');
    expect(load).not.toHaveBeenCalled();
  });

  it('announces errors for an untouched row on submit', async () => {
    session.set({ user: { email: 'demo@example.test' } });
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    page.querySelector<HTMLButtonElement>('#asset button')!.click();
    await harness.fixture.whenStable();
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await harness.fixture.whenStable();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Enter a name');
    expect(document.activeElement).toBe(page.querySelector('app-holding-row fieldset'));
  });

  it('ignores a slow response for the previous review date', async () => {
    session.set({ user: { email: 'demo@example.test' } });
    let finishPrevious!: (rows: unknown[]) => void;
    load.mockReturnValueOnce(new Promise<unknown[]>((resolve) => (finishPrevious = resolve)));
    const harness = await RouterTestingHarness.create('/review');
    const page = harness.routeNativeElement!;
    const date = page.querySelector<HTMLInputElement>('input[type=date]')!;
    date.value = '2025-01-01';
    date.dispatchEvent(new Event('input'));
    date.dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
    finishPrevious([{ name: 'Later account', amount: 100, category: 'cash' }]);
    await harness.fixture.whenStable();
    expect(load).toHaveBeenLastCalledWith('2025-01-01', undefined);
    expect(page.textContent).not.toContain('Later account');
  });
  it('clears the checklist on session loss', async () => {
    session.set({ user: { email: 'demo@example.test' } });
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.textContent).toContain('Add asset');
    session.set(null);
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.textContent).not.toContain('Add asset');
    expect(TestBed.inject(Router).url).toBe('/sign-in');
  });

  it('discards the old draft when another tab switches owners', async () => {
    session.set({ user: { id: 'a' } });
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('#asset button')!.click();
    await harness.fixture.whenStable();
    session.set({ user: { id: 'b' } });
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.querySelector('app-holding-row')).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('ignores a save that finishes after leaving the editor', async () => {
    const history = vi.spyOn(TestBed.inject(HistoryService), 'load').mockResolvedValue([]);
    session.set({ user: { id: 'a' } });
    load.mockResolvedValue([
      { category: 'cash', amount: 100, currency: 'EUR', name: 'Wallet', entry_id: 'e' },
    ]);
    let finish!: (id: string) => void;
    save.mockReturnValueOnce(new Promise<string>((resolve) => (finish = resolve)));
    const harness = await RouterTestingHarness.create('/review');
    await harness.fixture.whenStable();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith(expect.any(String), expect.any(Array), ['e']);
    await harness.navigateByUrl('/');
    await harness.fixture.whenStable();
    expect(history).toHaveBeenCalledOnce();
    finish('saved');
    await Promise.resolve();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/');
    expect(history).toHaveBeenCalledTimes(2);
  });
});
