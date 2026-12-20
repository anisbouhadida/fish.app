import { inject, Injector } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

export const authGuard: CanActivateFn = async () => {
  const injector = inject(Injector);
  const router = inject(Router);
  const { Auth } = await import('./auth');
  const auth = injector.get(Auth);
  await auth.ready;
  return auth.session() ? true : router.createUrlTree(['/sign-in']);
};

export const signedOutGuard: CanActivateFn = async () => {
  const injector = inject(Injector);
  const router = inject(Router);
  const { Auth } = await import('./auth');
  const auth = injector.get(Auth);
  await auth.ready;
  return auth.session() ? router.createUrlTree(['/']) : true;
};
