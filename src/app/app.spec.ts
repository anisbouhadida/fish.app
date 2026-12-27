import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { Auth } from './auth/auth';
import { PageHeading } from './shared/page-heading';
import { SignedInLayout } from './auth/signed-in-layout';

@Component({
  imports: [PageHeading],
  template: '<h1 appPageHeading>Overview</h1><button>Review</button>',
})
class TestPage {}

@Component({
  imports: [PageHeading],
  template: '<h1 appPageHeading>Review</h1>',
})
class TestReview {}

describe('App shell', () => {
  beforeEach(async () => {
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
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.querySelector('main h1')?.textContent).toBe('Fish.app');
    expect(fixture.nativeElement.querySelector('[role=status]')?.textContent).toContain('Loading');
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
});
