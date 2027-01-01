import { loadSignIn } from './auth/load-sign-in';
import { inject } from '@angular/core';
import { CanDeactivateFn, CanMatchFn, Router, Routes } from '@angular/router';
import type { Account } from './auth/account/account';
import type { Budget } from './budget/budget';
import type { SavingsPage } from './budget/savings-page';
import type { Overview } from './dashboard/overview/overview';
import type { Review } from './review/review';
import { authGuard, signedOutGuard } from './auth/auth-guard';

const redirectSavingsBookmarks: CanMatchFn = (_route, _segments, { queryParamMap }) => {
  const view = queryParamMap.get('view');
  if (view !== 'savings' && view !== 'emergency') return true;
  return inject(Router).createUrlTree(['/savings'], {
    queryParams: { month: queryParamMap.get('month'), view: view === 'emergency' ? view : null },
  });
};

const canLeaveMonth: CanDeactivateFn<Budget | SavingsPage | Overview | null> = (
  component,
  current,
  _state,
  next,
) => {
  if (!component || next.url === '/sign-in') return true;
  let target = next.root;
  while (target.firstChild) target = target.firstChild;
  return component.canLeave(
    target.routeConfig === current.routeConfig ? target.queryParamMap : null,
  );
};

export const routes: Routes = [
  {
    path: 'sign-in',
    title: $localize`Sign in · Fish.app`,
    canActivate: [signedOutGuard],
    loadComponent: loadSignIn,
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./auth/signed-in-layout').then((m) => m.SignedInLayout),
    // Resolve each feature during route matching. With loadComponent, the outgoing
    // draft guard runs before the download and misses edits made while it is pending.
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadChildren: async (): Promise<Routes> => [
          {
            path: '',
            title: $localize`Overview · Fish.app`,
            component: (await import('./dashboard/overview/overview')).Overview,
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            canDeactivate: [canLeaveMonth],
          },
        ],
      },
      {
        path: 'profile',
        loadChildren: async (): Promise<Routes> => [
          {
            path: '',
            title: $localize`Profile · Fish.app`,
            component: (await import('./auth/account/account')).Account,
            data: { view: 'profile' },
          },
        ],
      },
      {
        path: 'settings',
        loadChildren: async (): Promise<Routes> => [
          {
            path: '',
            title: $localize`Settings · Fish.app`,
            component: (await import('./auth/account/account')).Account,
            data: { view: 'settings' },
            canDeactivate: [
              (component: Account | null, _route, _state, next) =>
                next.url === '/sign-in' || !component || component.canLeave(),
            ],
          },
        ],
      },
      {
        path: 'review',
        loadChildren: async (): Promise<Routes> => [
          {
            path: '',
            title: (route) => {
              if (route.queryParamMap.get('saved')) return $localize`Saved review · Fish.app`;
              switch (route.queryParamMap.get('view')) {
                case 'balances':
                  return $localize`Balances · Fish.app`;
                case 'history':
                  return $localize`History · Fish.app`;
                default:
                  return $localize`Net worth · Fish.app`;
              }
            },
            component: (await import('./review/review')).Review,
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            canDeactivate: [
              (component: Review | null, _route, _state, next) =>
                next.url === '/sign-in' || !component || component.canLeave(),
            ],
          },
        ],
      },
      {
        path: 'budget',
        canMatch: [redirectSavingsBookmarks],
        loadChildren: async (): Promise<Routes> => [
          {
            path: '',
            title: (route) =>
              route.queryParamMap.get('view') === 'actuals'
                ? $localize`Actuals · Fish.app`
                : $localize`Monthly plan · Fish.app`,
            component: (await import('./budget/budget')).Budget,
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            canDeactivate: [canLeaveMonth],
          },
        ],
      },
      {
        path: 'savings',
        loadChildren: async (): Promise<Routes> => [
          {
            path: '',
            title: (route) =>
              route.queryParamMap.get('view') === 'emergency'
                ? $localize`Emergency fund · Fish.app`
                : $localize`Savings · Fish.app`,
            component: (await import('./budget/savings-page')).SavingsPage,
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            canDeactivate: [canLeaveMonth],
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
