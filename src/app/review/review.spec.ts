import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Auth } from '../auth/auth';
import { Review } from './review';
import { ReviewService } from './review-service';

describe('Review route', () => {
  const session = signal<object | null>(null);
  const load = vi.fn();
  beforeEach(() => {
    session.set(null);
    load.mockReset().mockResolvedValue([]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: Auth, useValue: { session, ready: Promise.resolve(), configured: true } },
      ],
    }).overrideComponent(Review, {
      set: { providers: [{ provide: ReviewService, useValue: { load } }] },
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
});
