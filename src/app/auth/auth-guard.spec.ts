import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, provideRouter } from '@angular/router';
import { Auth } from './auth';
import { authGuard, signedOutGuard } from './auth-guard';

const route = {} as ActivatedRouteSnapshot;
const state = {} as RouterStateSnapshot;

describe('authentication routing', () => {
  const session = signal<object | null>(null);

  beforeEach(() => {
    session.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { ready: Promise.resolve(), session } },
      ],
    });
  });

  it('redirects unauthenticated visitors to sign-in', async () => {
    const result = await TestBed.runInInjectionContext(() => authGuard(route, state));
    expect(result.toString()).toBe('/sign-in');
  });

  it('allows authenticated visitors into the overview', async () => {
    session.set({});
    const result = await TestBed.runInInjectionContext(() => authGuard(route, state));
    expect(result).toBe(true);
  });

  it('redirects authenticated visitors away from sign-in', async () => {
    session.set({});
    const result = await TestBed.runInInjectionContext(() => signedOutGuard(route, state));
    expect(result.toString()).toBe('/');
  });
});
