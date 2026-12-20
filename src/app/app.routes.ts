import { Routes } from '@angular/router';
import type { Budget } from './budget/budget';
import { authGuard, signedOutGuard } from './auth/auth-guard';

export const routes: Routes = [
  {
    path: 'sign-in',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./auth/sign-in/sign-in').then((module) => module.SignIn),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./auth/signed-in-layout').then((m) => m.SignedInLayout),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./dashboard/overview/overview').then((m) => m.Overview),
      },
      { path: 'review', loadComponent: () => import('./review/review').then((m) => m.Review) },
      {
        path: 'budget',
        canDeactivate: [
          (component: Budget | null, _route, _state, next) =>
            next.url === '/sign-in' || !component || component.canLeave(),
        ],
        loadComponent: () => import('./budget/budget').then((m) => m.Budget),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
