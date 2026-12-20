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
    pathMatch: 'full',
    canActivate: [authGuard],
    loadComponent: () => import('./dashboard/overview/overview').then((module) => module.Overview),
  },
  { path: '**', redirectTo: '' },
];
