import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('../app/core/auth/pages/login-page/login-page').then((p) => p.LoginPage),
  },

  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/sidebar/sidebar.component').then((c) => c.SidebarComponent),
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
      {
        path: 'roads',
        loadComponent: () =>
          import('./features/roads/pages/roads-page/roads-page.component').then(
            (p) => p.RoadsPageComponent,
          ),
      },

    ],
  },

  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
