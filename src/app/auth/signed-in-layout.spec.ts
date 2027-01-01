import { By } from '@angular/platform-browser';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Auth } from './auth';
import type { PageRead } from '../shared/page-read';
import { SignedInLayout } from './signed-in-layout';

@Component({ template: '<h1>Budget</h1><button>Try again</button>' })
class BudgetPage {}

@Component({ template: '<h1>Sign in</h1>' })
class SignInPage {}

@Component({ template: '@if (!pageRead()) { <h1>Available</h1> }' })
class ReadPage {
  readonly pageRead = signal<PageRead | null>({ subject: 'your budget', phase: 'loading' });
}

describe('Unavailable pages', () => {
  it('keeps one dive from a failure through a lazy navigation and retries only the destination', async () => {
    let open!: (component: typeof ReadPage) => void;
    TestBed.configureTestingModule({
      providers: [
        { provide: Auth, useValue: { session: signal({ user: { id: 'owner' } }) } },
        provideRouter([
          {
            path: '',
            component: SignedInLayout,
            children: [
              { path: '', pathMatch: 'full', component: ReadPage },
              { path: 'budget', loadComponent: () => new Promise((resolve) => (open = resolve)) },
            ],
          },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create('/');
    const shell = harness.routeNativeElement!;
    const first = harness.fixture.debugElement.query(By.directive(ReadPage))
      .componentInstance as ReadPage;
    const retry = vi.fn();
    first.pageRead.set({ subject: 'your overview', phase: 'error', retry });
    await harness.fixture.whenStable();
    const canvas = shell.querySelector('canvas');
    expect(canvas).toBeTruthy();
    const button = shell.querySelector<HTMLButtonElement>('app-load-error button')!;
    const navigation = harness.navigateByUrl('/budget');
    await vi.waitFor(() =>
      expect(shell.querySelector('app-load-error h1')?.textContent).toContain('Monthly budget'),
    );
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();
    expect(retry).not.toHaveBeenCalled();
    expect(shell.querySelector('.route-preview, app-read-reservation')).toBeNull();
    open(ReadPage);
    await navigation;
    await harness.fixture.whenStable();
    const second = harness.fixture.debugElement.query(By.directive(ReadPage))
      .componentInstance as ReadPage;
    expect(shell.querySelector('canvas')).toBe(canvas);
    expect(shell.querySelector('app-load-error h1')?.textContent).not.toContain('couldn’t');
    const nextRetry = vi.fn();
    second.pageRead.set({ subject: 'your budget', phase: 'error', retry: nextRetry });
    await harness.fixture.whenStable();
    expect(shell.querySelector('canvas')).toBe(canvas);
    expect(shell.querySelector('app-load-error button')).toBe(button);
    expect(shell.querySelector('app-load-error h1')?.textContent).toContain(
      'We couldn’t load your budget',
    );
    button.click();
    expect(nextRetry).toHaveBeenCalledOnce();
    expect(retry).not.toHaveBeenCalled();
    second.pageRead.set(null);
    await harness.fixture.whenStable();
    expect(shell.querySelector('app-load-error')).toBeNull();
    expect(shell.querySelector('.route-content')?.hasAttribute('inert')).toBe(false);
    second.pageRead.set({ subject: 'your actuals', phase: 'loading' });
    await harness.fixture.whenStable();
    expect(shell.querySelector('canvas')).toBeNull();
    expect(shell.querySelector('app-read-reservation')).toBeTruthy();
  });
});

describe('Header sign out', () => {
  const session = signal<{ user: { id: string } } | null>(null);
  const signOut = vi.fn<() => Promise<void>>();

  beforeEach(() => {
    session.set({ user: { id: 'owner' } });
    signOut.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: Auth, useValue: { session, signOut } },
        provideRouter([
          { path: 'sign-in', component: SignInPage },
          {
            path: '',
            component: SignedInLayout,
            children: [
              { path: 'budget', component: BudgetPage },
              { path: 'review', component: BudgetPage },
            ],
          },
        ]),
      ],
    });
  });

  it('carries the selected visible currency across reports and keeps the budget independent', async () => {
    const harness = await RouterTestingHarness.create('/review?currency=DZD&month=2026-02');
    const links = () =>
      Array.from(harness.routeNativeElement!.querySelectorAll('nav a'), (a) =>
        a.getAttribute('href'),
      );
    expect(links()).toEqual([
      '/?currency=DZD',
      '/review?currency=DZD',
      '/budget?month=2026-02',
      '/savings?month=2026-02&currency=DZD',
    ]);
    await harness.navigateByUrl('/review?currency=USD');
    expect(links()).toEqual(['/', '/review', '/budget', '/savings']);
  });

  it('keeps the failure and focused retry in the header through repeated attempts', async () => {
    signOut.mockRejectedValue(new Error('offline'));
    const harness = await RouterTestingHarness.create('/budget');
    const shell = harness.routeNativeElement!;
    shell.querySelector<HTMLButtonElement>('header .trigger')!.click();
    await harness.fixture.whenStable();
    const button = shell.querySelector<HTMLButtonElement>('header .logout')!;
    const pageRetry = shell.querySelector('main button');
    expect(button.textContent.trim()).toBe('Sign out');
    button.focus();
    button.click();
    await harness.fixture.whenStable();
    const alert = shell.querySelector('header [role=alert]');
    expect(alert?.textContent.trim()).toBe('Error signing out.');
    expect(button.getAttribute('aria-describedby')).toBe(alert?.id);
    expect(button.textContent.trim()).toBe('Retry sign out');
    expect(shell.querySelector('main [role=alert]')).toBeNull();
    expect(shell.querySelector('main button')).toBe(pageRetry);
    expect(document.activeElement).toBe(button);

    let rejectAttempt!: (error: Error) => void;
    signOut.mockReturnValueOnce(new Promise<void>((_, reject) => (rejectAttempt = reject)));
    button.click();
    await harness.fixture.whenStable();
    expect(button.textContent.trim()).toBe('Signing out…');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.click();
    expect(signOut).toHaveBeenCalledTimes(2);
    rejectAttempt(new Error('still offline'));
    await harness.fixture.whenStable();
    expect(document.activeElement).toBe(button);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(shell.querySelectorAll('[role=alert]')).toHaveLength(1);
    expect(button.textContent.trim()).toBe('Retry sign out');

    await harness.navigateByUrl('/review');
    expect(shell.querySelector('header [role=alert]')?.textContent.trim()).toBe(
      'Error signing out.',
    );
    signOut.mockImplementationOnce(async () => session.set(null));
    button.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/sign-in');
    expect(harness.routeNativeElement?.querySelector('header')).toBeNull();
  });

  it('clears private controls while the public sign-in route is still loading', async () => {
    const router = TestBed.inject(Router);
    let open!: (component: typeof SignInPage) => void;
    router.resetConfig([
      { path: 'sign-in', loadComponent: () => new Promise((resolve) => (open = resolve)) },
      {
        path: '',
        component: SignedInLayout,
        children: [{ path: 'review', component: BudgetPage }],
      },
    ]);
    const harness = await RouterTestingHarness.create('/review');
    const shell = harness.routeNativeElement!;
    signOut.mockImplementationOnce(async () => session.set(null));
    shell.querySelector<HTMLButtonElement>('header .logout')!.click();
    await vi.waitFor(() => expect(open).toBeTypeOf('function'));
    expect(shell.querySelector('nav, main button')).toBeNull();
    expect(shell.querySelector('main [role=status]')?.textContent).toContain('Opening sign in');
    open(SignInPage);
    await harness.fixture.whenStable();
    expect(router.url).toBe('/sign-in');
  });

  it('does not carry a sign-out failure over to another account', async () => {
    signOut.mockRejectedValue(new Error('offline'));
    const harness = await RouterTestingHarness.create('/budget');
    const shell = harness.routeNativeElement!;
    shell.querySelector<HTMLButtonElement>('header .logout')!.click();
    await harness.fixture.whenStable();
    session.set({ user: { id: 'another' } });
    await harness.fixture.whenStable();
    expect(shell.querySelector('[role=alert]')).toBeNull();
    expect(shell.querySelector('header .logout')?.textContent.trim()).toBe('Sign out');
  });

  it('ignores a late failure if the account changed during sign out', async () => {
    let rejectAttempt!: (error: Error) => void;
    signOut.mockReturnValueOnce(new Promise<void>((_, reject) => (rejectAttempt = reject)));
    const harness = await RouterTestingHarness.create('/budget');
    const shell = harness.routeNativeElement!;
    shell.querySelector<HTMLButtonElement>('header .logout')!.click();
    session.set({ user: { id: 'another' } });
    rejectAttempt(new Error('offline'));
    await harness.fixture.whenStable();
    expect(shell.querySelector('[role=alert]')).toBeNull();
    expect(shell.querySelector('header .logout')?.textContent.trim()).toBe('Sign out');
  });
});
