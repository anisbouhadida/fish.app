import { onTestFinished } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouteConfigLoadStart, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { Auth } from './auth/auth';
import { Budget } from './budget/budget';
import { BudgetService } from './budget/budget-service';
import { Review } from './review/review';
import { ReviewService } from './review/review-service';

describe('Navigation between editors', () => {
  it.each([
    ['/review?view=balances', '/budget', 'input[name=amount]'],
    ['/budget', '/review', '#expected'],
  ])('protects edits made in %s while %s downloads', async (from, to, selector) => {
    const account = {
      category: 'cash',
      amount: 100,
      currency: 'EUR',
      name: 'Wallet',
      entry_id: 'e',
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: Auth,
          useValue: { session: signal({ user: { id: 'a' } }), ready: Promise.resolve() },
        },
      ],
    })
      .overrideComponent(Review, {
        set: { providers: [{ provide: ReviewService, useValue: { load: async () => [account] } }] },
      })
      .overrideComponent(Budget, {
        set: { providers: [{ provide: BudgetService, useValue: { load: async () => null } }] },
      });
    const harness = await RouterTestingHarness.create(from);
    await harness.fixture.whenStable();
    if (from === '/review?view=balances') {
      harness.routeNativeElement!.querySelector<HTMLButtonElement>('.update')!.click();
      await harness.fixture.whenStable();
    } else {
      if (!HTMLDialogElement.prototype.showModal) {
        HTMLDialogElement.prototype.showModal = function () {
          this.open = true;
        };
        onTestFinished(() => {
          Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
        });
      }
      harness.routeNativeElement!.querySelector<HTMLButtonElement>('.create-plan')!.click();
      await harness.fixture.whenStable();
    }
    const input = harness.routeNativeElement!.querySelector<HTMLInputElement>(selector)!;
    const router = TestBed.inject(Router);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const sub = router.events.subscribe((event) => {
      if (event instanceof RouteConfigLoadStart && event.route.path === to.slice(1)) {
        input.value = '125';
        input.dispatchEvent(new Event('input'));
      }
    });
    try {
      await harness.navigateByUrl(to);
      expect(confirm).toHaveBeenCalledOnce();
      expect(router.url).toBe(from);
      expect(input.isConnected).toBe(true);
      expect(input.value).toBe('125');
      confirm.mockReturnValue(true);
      await harness.navigateByUrl(to);
      expect(router.url).toBe(to);
    } finally {
      sub.unsubscribe();
      confirm.mockRestore();
    }
  });
});
