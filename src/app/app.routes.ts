import { Routes } from '@angular/router';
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
    ],
  },
  { path: '**', redirectTo: '' },
];
