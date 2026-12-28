import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthServiceSession } from './auth-session.service';
import { extractRole } from '../../shared/utils/jwt';

export const authGuard: CanActivateFn = () => {
  const session = inject(AuthServiceSession);
  const router = inject(Router);

  const token = session.accessToken();
  if (!session.isAuthenticated() || !token) {
    return router.createUrlTree(['/login']);
  }

  if (extractRole(token) !== 'ADMINISTRATEUR') {
    session.clearSession();
    return router.createUrlTree(['/login']);
  }

  return true;
};

export const guestGuard: CanActivateFn = () => {
  const session = inject(AuthServiceSession);
  const router = inject(Router);
  return session.isAuthenticated() ? router.createUrlTree(['/dashboard']) : true;
};
