import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, shareReplay, switchMap, throwError } from 'rxjs';
import { AuthServiceSession } from './auth-session.service';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
  '/auth/register',
  '/auth/password/forgot',
  '/auth/password/reset',
];

let refreshInFlight$: Observable<string> | null = null;

function withBearerToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

/** URLs protégées : REST classique + gateway GraphQL. */
function isProtectedUrl(url: string): boolean {
  return url.startsWith(environment.apiUrl) || url.startsWith(environment.graphqlUrl);
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(AuthServiceSession);
  const authApi = inject(AuthService);
  const router = inject(Router);

  const protectedUrl = isProtectedUrl(req.url);
  const isPublicAuth = PUBLIC_AUTH_PATHS.some((path) => req.url.includes(path));

  if (!protectedUrl || isPublicAuth) {
    return next(req);
  }

  const accessToken = session.accessToken();
  const authReq =
    accessToken && !req.headers.has('Authorization') ? withBearerToken(req, accessToken) : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      const currentRefreshToken = session.refreshToken();

      if (err.status !== 401 || !currentRefreshToken) {
        if (err.status === 401) {
          session.clearSession();
          void router.navigateByUrl('/login');
        }
        return throwError(() => err);
      }

      const inFlight$ =
        refreshInFlight$ ??
        (refreshInFlight$ = authApi.refresh(currentRefreshToken).pipe(
          map((tokens) => {
            session.setTokens({
              accessToken: tokens.accessToken,
              refreshToken: tokens.refreshToken ?? currentRefreshToken,
              expiresIn: tokens.expiresIn,
            });
            return tokens.accessToken;
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
          finalize(() => {
            refreshInFlight$ = null;
          }),
        ));

      return inFlight$.pipe(
        catchError((refreshErr) => {
          session.clearSession();
          void router.navigateByUrl('/login');
          return throwError(() => refreshErr);
        }),
        switchMap((newAccessToken) => next(withBearerToken(req, newAccessToken))),
      );
    }),
  );
};
