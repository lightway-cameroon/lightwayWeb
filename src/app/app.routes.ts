import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './layout/auth/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./layout/auth/pages/login-page/login-page').then((p) => p.LoginPage),
  },

  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/sidebare-component/sidebare-component').then((c) => c.SidebareComponent),
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard-page/dashboard-page').then((p) => p.DashboardPage),
      },

    ],
  },

  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
