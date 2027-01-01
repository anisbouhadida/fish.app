import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { Auth } from './auth/auth';
import type { PageRead } from './shared/page-read';
import { PageHeading } from './shared/page-heading';
import { SignedInLayout } from './auth/signed-in-layout';

@Component({
  imports: [PageHeading],
  template: '@if (!pageRead()) { <h1 appPageHeading>Overview</h1><button>Review</button> }',
})
class TestPage {
  readonly pageRead = firstRead;
}

const firstRead = signal<PageRead | null>(null);

@Component({
  imports: [PageHeading],
  template: '<h1 appPageHeading>Review</h1>',
})
class TestReview {}

@Component({ template: '<h1>Monthly budget</h1>' })
class MonthlyPage {
  readonly pageRead = signal<PageRead | null>({ phase: 'loading', subject: 'your budget' });
}

describe('App shell', () => {
  beforeEach(async () => {
    firstRead.set(null);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([
          {
            path: '',
            component: SignedInLayout,
            children: [
              { path: '', component: TestPage },
              { path: 'review', component: TestReview },
            ],
          },
        ]),
        { provide: Auth, useValue: { session: signal({ user: { id: 'owner' } }) } },
      ],
    }).compileComponents();
  });

  it('announces startup without a skip link until the first route provides its target', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.skip-link')).toBeNull();
    expect(fixture.nativeElement.querySelector('.entry-shell[inert] h1')?.textContent).toBe(
      'Overview',
    );
    expect(fixture.nativeElement.querySelector('main h1, main img, app-silk-state')).toBeNull();
    expect(fixture.nativeElement.querySelector('.entry-shell .waterline')).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('.entry-shell app-read-reservation .answers'),
    ).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[role=status] h1')?.textContent).toContain(
      'Loading your overview',
    );
  });

  it('uses the navigation placeholders for a direct URL through the first read', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const root: HTMLElement = fixture.nativeElement;
    firstRead.set({ phase: 'loading', subject: 'your overview' });
    await fixture.whenStable();
    const expectOverviewLayout = () => {
      const preview = root.querySelector('app-read-reservation')!;
      expect(Array.from(preview.querySelectorAll('h2'), (h) => h.textContent)).toEqual([
        'Net worth',
        'Savings',
        'Monthly budget',
      ]);
      expect(preview.querySelector('.monthly app-month-picker')).toBeTruthy();
      expect(preview.querySelectorAll('.planrow > section')).toHaveLength(3);
      expect(preview.querySelector('input[type=month], .outcomes')).toBeNull();
    };
    expectOverviewLayout();
    await router.navigateByUrl('/');
    await fixture.whenStable();
    expect(root.querySelector('.entry-shell')).toBeNull();
    expect(root.querySelectorAll('.waterline')).toHaveLength(1);
    expectOverviewLayout();
    expect(root.querySelector('[role=status]')?.textContent).toContain('Loading your overview');
    firstRead.set(null);
    await fixture.whenStable();
    expect(root.querySelector('app-read-reservation, .waterline')).toBeNull();
    expect(root.querySelector('main h1')?.textContent).toBe('Overview');
  });

  it('uses the same placeholders from sign-in through the first data read', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const root: HTMLElement = fixture.nativeElement;
    firstRead.set({ phase: 'loading', subject: 'your overview' });
    let activate!: (page: typeof TestPage) => void;
    router.resetConfig([
      { path: 'sign-in', component: TestReview },
      {
        path: '',
        component: SignedInLayout,
        children: [
          {
            path: '',
            loadComponent: () => new Promise<typeof TestPage>((resolve) => (activate = resolve)),
          },
        ],
      },
    ]);
    await router.navigateByUrl('/sign-in');
    await fixture.whenStable();
    expect(root.querySelector('.waterline, app-read-reservation')).toBeNull();

    const opening = router.navigateByUrl('/');
    await vi.waitFor(() => expect(root.querySelector('.entry-shell .answers')).toBeTruthy());
    expect(root.querySelector('.entry-shell h1')?.textContent).toBe('Overview');
    expect(
      root.querySelector('.entry-shell app-data-heading .currency [aria-current]')?.textContent,
    ).toContain('EUR');
    expect(root.querySelectorAll('.waterline')).toHaveLength(1);
    expect(root.querySelector('.entry-title img, .entry-title canvas')).toBeNull();
    expect(root.querySelector('[role=status].sr-status')).toBeTruthy();

    activate(TestPage);
    await opening;
    await fixture.whenStable();
    expect(root.querySelector('main.continuation app-read-reservation .answers')).toBeTruthy();
    expect(root.querySelectorAll('.waterline')).toHaveLength(1);
    expect(root.querySelector('.entry-shell')).toBeNull();
    expect(root.querySelector('[role=status].sr-status')?.textContent).toContain(
      'Loading your overview',
    );
    expect(root.querySelectorAll('main, [role=main]')).toHaveLength(1);

    firstRead.set(null);
    await fixture.whenStable();
    expect(root.querySelector('main h1')?.textContent).toBe('Overview');
    expect(root.querySelector('[role=status], .waterline, app-read-reservation')).toBeNull();
  });

  it('offers retry when the first route fails and clears the notice on recovery', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    router.resetConfig([
      { path: 'unavailable', loadComponent: () => Promise.reject(new Error('offline')) },
      { path: '', component: TestPage },
    ]);
    await expect(router.navigateByUrl('/unavailable')).rejects.toThrow('offline');
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('app-load-error h1')?.textContent).toContain('your workspace');
    expect(page.querySelector('button')?.textContent.trim()).toBe('Try again');
    await router.navigateByUrl('/');
    await fixture.whenStable();
    expect(page.querySelector('app-silk-state')).toBeNull();
    expect(page.querySelector('h1')?.textContent).toBe('Overview');
  });

  it('puts the skip link before navigation and one main landmark, preserving the URL on activation', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/?month=2026-02');
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const skip = page.querySelector<HTMLAnchorElement>('a')!;
    const main = page.querySelector<HTMLElement>('main')!;
    expect(skip.textContent).toContain('Skip to content');
    expect(page.querySelectorAll('main')).toHaveLength(1);
    expect(page.querySelector('nav')?.closest('main')).toBeNull();
    expect(page.querySelector('header')?.textContent).toContain('Fish.app');
    expect(page.querySelector('header img')?.getAttribute('alt')).toBe('');
    expect(page.querySelector('h1')?.textContent).toBe('Overview');
    expect(page.querySelector('nav [aria-current=page]')?.textContent).toBe('Overview');
    skip.click();
    expect(document.activeElement).toBe(main);
    expect(router.url).toBe('/?month=2026-02');
  });

  it('preserves the first keyboard stop on direct load and focuses the heading on route changes', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    expect(document.activeElement).not.toBe(page.querySelector('h1'));
    await router.navigateByUrl('/review');
    await fixture.whenStable();
    expect(document.activeElement).toBe(page.querySelector('h1'));
    expect(page.querySelector('h1')?.textContent).toBe('Review');
    expect(page.querySelector('nav [aria-current=page]')?.textContent).toBe('Net worth');
  });
  it('shows the next heading before its lazy code and clears preview on cancellation', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    let finish!: (component: typeof TestReview) => void;
    router.resetConfig([
      {
        path: '',
        component: SignedInLayout,
        children: [
          { path: '', component: TestPage },
          {
            path: 'review',
            loadComponent: () => new Promise<typeof TestReview>((resolve) => (finish = resolve)),
          },
        ],
      },
    ]);
    await router.navigateByUrl('/');
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const pending = router.navigateByUrl('/review');
    await vi.waitFor(() =>
      expect(page.querySelector('.route-preview h1')?.textContent).toBe('Net worth'),
    );
    expect(page.querySelector('.app-header .active')?.textContent).toBe('Net worth');
    expect(page.querySelector('.route-preview .currency')).toBeTruthy();
    expect(page.querySelector('.trend .actions a')?.textContent).toContain('Manage balances');
    expect(page.querySelector('.trend .actions')?.textContent).not.toContain('View history');
    expect(page.querySelectorAll('.waterline')).toHaveLength(1);
    expect(page.querySelector('.chart')).toBeTruthy();
    expect(page.querySelector('.app-header [aria-current=page]')?.textContent).toBe('Overview');
    expect(page.querySelector<HTMLElement>('.route-content')?.inert).toBe(true);
    expect(page.querySelector('.route-content.covered h1')?.textContent).toBe('Overview');
    expect(page.querySelector('app-page-status [role=status]')?.textContent).toContain(
      'Loading Net worth',
    );

    await router.navigateByUrl('/?month=2026-02');
    finish(TestReview);
    expect(await pending).toBe(false);
    await fixture.whenStable();
    expect(
      page.querySelector('.route-preview, app-page-status [role=status], .route-content.covered'),
    ).toBeNull();
    expect(page.querySelector('.app-header .active')?.textContent).toBe('Overview');
    expect(page.querySelector<HTMLElement>('.route-content')?.inert).toBe(false);
  });

  it.each([
    ['/budget?month=2026-02', 'Monthly budget', '.plan', 'Allocations'],
    ['/budget?view=actuals&month=2026-02', 'Monthly budget', '.actuals', 'February 2026'],
    ['/savings?month=2026-02', 'Savings', '.activity dl', 'Contributions'],
    ['/savings?view=emergency&month=2026-02', 'Savings', '.ledger', 'Accessible portions'],
  ])(
    'retains the same rule and layout from download to data on %s',
    async (url, title, selector, label) => {
      const fixture = TestBed.createComponent(App);
      const router = TestBed.inject(Router);
      const path = url.split('?')[0].slice(1);
      let activate!: (page: typeof MonthlyPage) => void;
      router.resetConfig([
        {
          path: '',
          component: SignedInLayout,
          children: [
            { path: '', component: TestPage },
            {
              path,
              loadComponent: () =>
                new Promise<typeof MonthlyPage>((resolve) => (activate = resolve)),
            },
          ],
        },
      ]);
      await router.navigateByUrl('/');
      await fixture.whenStable();
      const root: HTMLElement = fixture.nativeElement;
      const pending = router.navigateByUrl(url);
      await vi.waitFor(() =>
        expect(root.querySelector('.route-preview h1')?.textContent).toBe(title),
      );
      if (path === 'budget') {
        expect(
          root
            .querySelector('.route-preview .monthBar [aria-pressed=true]')
            ?.getAttribute('aria-label'),
        ).toMatch(/Feb(?:ruary)? 2026/);
        expect(root.querySelector('.route-preview .views')).toBeNull();
        if (url.includes('view=actuals')) {
          expect(root.querySelector('.route-preview .view-links a')?.getAttribute('href')).toBe(
            '/budget?month=2026-02',
          );
        }
      } else {
        expect(
          root.querySelector('.route-preview .saveunits [aria-pressed=true]')?.textContent,
        ).toContain('EUR');
        expect(root.querySelector('.route-preview .monthBar')).toBeNull();
        expect(root.querySelector('.route-preview .views a')?.getAttribute('href')).toContain(
          'month=2026-02',
        );
      }
      const layout = root.querySelector('app-read-reservation ' + selector);
      expect(layout?.textContent).toContain(label);
      const rule = root.querySelector('.waterline');
      expect(rule).toBeTruthy();
      activate(MonthlyPage);
      await pending;
      await fixture.whenStable();
      expect(root.querySelector('.route-preview')).toBeNull();
      expect(root.querySelector('.waterline')).toBe(rule);
      expect(root.querySelector('app-read-reservation ' + selector)).toBe(layout);
      expect(root.querySelector('main.continuation')).toBeTruthy();
      await router.navigateByUrl('/');
      await fixture.whenStable();
      expect(root.querySelector('app-page-status [role=status], app-read-reservation')).toBeNull();
    },
  );
});
