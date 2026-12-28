import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, throwError } from 'rxjs';
import { catchError, finalize, map, share, switchMap, tap } from 'rxjs/operators';
import { GraphqlService } from '../graphql/graphql.service';
import { UserService } from '../user/user.service';
import { User } from '../user/user.models';
import { userErrorMessage } from '../errors/user-error-message';
import { AuthServiceSession } from './auth-session.service';
import { AuthPayload, LoginInput, RegisterInput } from './auth.models';

const AUTH_FIELDS = `accessToken refreshToken expiresIn`;
/** Marge avant expiration à partir de laquelle on renouvelle le token. */
const REFRESH_MARGIN_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly gql = inject(GraphqlService);
  private readonly userSvc = inject(UserService);
  private readonly session = inject(AuthServiceSession);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly currentUser = signal<User | null>(null);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  readonly isAdmin = computed(() => this.currentUser()?.role === 'ADMINISTRATEUR');
  readonly isDriver = computed(() => this.currentUser()?.role === 'CONDUCTEUR');

  /** État de l'écran de connexion, lu directement par LoginPage. */
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  private refreshing$: Observable<AuthPayload> | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;

  // ===== Mutations =====

  register(input: RegisterInput): Observable<AuthPayload> {
    return this.gql
      .query<{ register: AuthPayload }>(
        `mutation($input: RegisterInput!) {
          register(input: $input) { ${AUTH_FIELDS} }
        }`,
        { input },
        { anonymous: true },
      )
      .pipe(switchMap((d) => this.startSession(d.register)));
  }

  /**
   * Connexion complète : appel serveur, stockage de session, redirection.
   * Met à jour `loading` et `errorMessage` pour l'écran de login.
   */
  login(input: LoginInput, remember: boolean): void {
    if (this.loading()) return;

    this.loading.set(true);
    this.errorMessage.set(null);

    this.gql
      .query<{ login: AuthPayload }>(
        `mutation($input: LoginInput!) {
          login(input: $input) { ${AUTH_FIELDS} }
        }`,
        { input },
        { anonymous: true },
      )
      .pipe(
        switchMap((d) => this.startSession(d.login)),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (payload) => {
          // Les guards lisent AuthServiceSession : on y enregistre aussi les tokens
          this.session.setTokens(payload, remember, input.email);
          void this.router.navigateByUrl('/dashboard');
        },
        error: (err: unknown) => {
          // Diagnostic : la vraie erreur, masquée par le message générique
          console.error('[AuthService.login]', err);
          this.errorMessage.set(userErrorMessage(err));
        },
      });
  }

  /**
   * Renouvelle la session. Une seule requête à la fois : les appels concurrents
   * reçoivent le même résultat (la plupart des backends révoquent l'ancien
   * refresh token, un second appel séparé déconnecterait l'utilisateur).
   */
  refresh(currentRefreshToken?: string): Observable<AuthPayload> {
    if (this.refreshing$) {
      return this.refreshing$;
    }

    const refreshToken = currentRefreshToken ?? localStorage.getItem('refreshToken');
    if (!refreshToken) {
      return throwError(() => new Error('NO_REFRESH_TOKEN'));
    }

    this.refreshing$ = this.gql
      .query<{ refreshToken: AuthPayload }>(
        `mutation($refreshToken: String!) {
          refreshToken(refreshToken: $refreshToken) { ${AUTH_FIELDS} }
        }`,
        { refreshToken },
        { anonymous: true },
      )
      .pipe(
        map((d) => d.refreshToken),
        tap((p) => this.storeTokens(p)),
        catchError((err: unknown) => {
          this.clear();
          return throwError(() => err);
        }),
        finalize(() => {
          this.refreshing$ = null;
        }),
        share(),
      );

    return this.refreshing$;
  }

  /**
   * Déconnexion : efface la session locale, redirige immédiatement vers
   * `redirectTo`, puis révoque le refresh token côté serveur en arrière-plan.
   * Un échec de l'appel serveur n'empêche pas la déconnexion côté client.
   */
  logout(redirectTo = '/login'): void {
    const refreshToken = localStorage.getItem('refreshToken');
    this.clear();
    void this.router.navigateByUrl(redirectTo);

    if (!refreshToken) return;

    this.gql
      .query<{ logout: boolean }>(
        `mutation($refreshToken: String!) {
          logout(refreshToken: $refreshToken)
        }`,
        { refreshToken },
        { anonymous: true },
      )
      .subscribe({
        error: (err: unknown) =>
          console.warn('[AuthService.logout] révocation serveur échouée', err),
      });
  }

  requestPasswordReset(email: string): Observable<boolean> {
    return this.gql
      .query<{ requestPasswordReset: boolean }>(
        `mutation($input: RequestPasswordResetInput!) {
          requestPasswordReset(input: $input)
        }`,
        { input: { email } },
        { anonymous: true },
      )
      .pipe(map((d) => d.requestPasswordReset));
  }

  resetPassword(token: string, newPassword: string): Observable<boolean> {
    return this.gql
      .query<{ resetPassword: boolean }>(
        `mutation($input: ResetPasswordInput!) {
          resetPassword(input: $input)
        }`,
        { input: { token, newPassword } },
        { anonymous: true },
      )
      .pipe(map((d) => d.resetPassword));
  }

  // ===== Profil =====

  loadMe(): Observable<User> {
    return this.userSvc.me().pipe(tap((u) => this.currentUser.set(u)));
  }

  // ===== Session =====

  /** À appeler au démarrage de l'application si un token existe déjà. */
  bootstrap(): void {
    const token = localStorage.getItem('accessToken');
    const expiresAt = Number(localStorage.getItem('expiresAt') ?? 0);
    if (!token || !expiresAt) return;

    const needsRefresh = expiresAt <= Date.now() + REFRESH_MARGIN_MS;
    if (!needsRefresh) {
      this.scheduleRefresh(expiresAt);
    }

    const session$ = needsRefresh
      ? this.refresh().pipe(switchMap(() => this.loadMe()))
      : this.loadMe();

    session$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: () => this.clear(),
    });
  }

  clear(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }
    this.refreshTimer = null;
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('expiresAt');
    this.currentUser.set(null);
    // Vide aussi la session lue par les guards
    this.session.clearSession();
  }

  get accessToken(): string | null {
    return localStorage.getItem('accessToken');
  }

  // ===== Helpers =====

  /** Stocke la session puis charge le profil. En cas d'échec, la session est effacée. */
  private startSession(payload: AuthPayload): Observable<AuthPayload> {
    this.storeTokens(payload);
    return this.loadMe().pipe(
      map(() => payload),
      catchError((err: unknown) => {
        console.error('[AuthService.startSession] échec de la query me', err);
        this.clear();
        return throwError(() => err);
      }),
    );
  }

  private storeTokens(p: AuthPayload): void {
    const expiresAt = Date.now() + (p.expiresIn ?? 900) * 1000;
    localStorage.setItem('accessToken', p.accessToken);
    localStorage.setItem('refreshToken', p.refreshToken);
    localStorage.setItem('expiresAt', String(expiresAt));
    this.scheduleRefresh(expiresAt);
  }

  private scheduleRefresh(expiresAt: number): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }
    const delay = Math.max(0, expiresAt - Date.now() - REFRESH_MARGIN_MS);
    this.refreshTimer = setTimeout(() => {
      this.refresh()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => undefined });
    }, delay);
  }
}
