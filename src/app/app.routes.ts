import { Routes } from '@angular/router';
import type { Budget } from './budget/budget';
import type { Review } from './review/review';
import { authGuard, signedOutGuard } from './auth/auth-guard';

export const routes: Routes = [
  {
    path: 'sign-in',
    title: 'Sign in · Fish.app',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./auth/sign-in/sign-in').then((module) => module.SignIn),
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
            title: 'Overview · Fish.app',
            component: (await import('./dashboard/overview/overview')).Overview,
          },
        ],
      },
      {
        path: 'review',
        loadChildren: async (): Promise<Routes> => [
          {
            path: '',
            title: (route) => {
              if (route.queryParamMap.get('saved')) return 'Saved review · Fish.app';
              switch (route.queryParamMap.get('view')) {
                case 'balances':
                  return 'Balances · Fish.app';
                case 'history':
                  return 'History · Fish.app';
                default:
                  return 'Net worth · Fish.app';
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
        loadChildren: async (): Promise<Routes> => [
          {
            path: '',
            title: (route) => {
              switch (route.queryParamMap.get('view')) {
                case 'actuals':
                  return 'Actuals · Fish.app';
                case 'savings':
                  return 'Savings · Fish.app';
                case 'emergency':
                  return 'Emergency fund · Fish.app';
                default:
                  return 'Monthly plan · Fish.app';
              }
            },
            component: (await import('./budget/budget')).Budget,
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            canDeactivate: [
              (component: Budget | null, current, _state, next) => {
                if (!component || next.url === '/sign-in') return true;
                let target = next.root;
                while (target.firstChild) target = target.firstChild;
                return component.canLeave(
                  target.routeConfig === current.routeConfig ? target.queryParamMap : null,
                );
              },
            ],
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
