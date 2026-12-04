import { inject, Service, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, finalize, Observable, tap, throwError } from 'rxjs';
import { toast } from '@spartan-ng/brain/sonner';
import { LoginRequest } from '../models/login';
import { TokensResponse } from '../models/auth.token.Response';
import { environment } from '../../../../environments/environment';
import { AuthServiceSession } from './auth-service-session';
import { RegisterPayload } from '../models/registerPayload';

@Service()
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly session = inject(AuthServiceSession);

  private readonly authBaseUrl = `${environment.apiUrl}/auth`;

  private readonly loadingSignal = signal(false);
  private readonly errorMessageSignal = signal<string | null>(null);

  readonly loading = this.loadingSignal.asReadonly();
  readonly errorMessage = this.errorMessageSignal.asReadonly();

  clearError(): void {
    this.errorMessageSignal.set(null);
  }

  login(payload: LoginRequest, remember = true, redirectTo = '/dashboard'): void {
    if (this.loadingSignal()) {
      return;
    }

    this.loadingSignal.set(true);
    this.errorMessageSignal.set(null);

    this.http
      .post<TokensResponse>(`${this.authBaseUrl}/login`, payload)
      .pipe(
        tap((tokens) => {
          this.session.setTokens(tokens, remember, payload.email);
          toast.success('Connexion réussie');
          void this.router.navigateByUrl(redirectTo);
        }),
        finalize(() => this.loadingSignal.set(false)),
      )
      .subscribe({
        error: (err: HttpErrorResponse) => {
          this.errorMessageSignal.set(this.mapAuthError(err));
        },
      });
  }

  register(
    payload: RegisterPayload,
    remember = true,
    redirectTo = '/dashboard',
  ): Observable<TokensResponse> {
    this.loadingSignal.set(true);
    this.errorMessageSignal.set(null);

    return this.http.post<TokensResponse>(`${this.authBaseUrl}/register`, payload).pipe(
      tap((tokens) => {
        this.session.setTokens(tokens, remember, (payload as { email?: string }).email);
        toast.success('Compte créé');
        void this.router.navigateByUrl(redirectTo);
      }),
      catchError((err: HttpErrorResponse) => {
        const message = this.mapAuthError(err);
        this.errorMessageSignal.set(message);
        return throwError(() => new Error(message));
      }),
      finalize(() => this.loadingSignal.set(false)),
    );
  }

  refresh(refreshToken: string): Observable<TokensResponse> {
    return this.http.post<TokensResponse>(`${this.authBaseUrl}/refresh`, { refreshToken });
  }

  logout(redirectTo = '/login'): void {
    this.session.clearSession();
    toast.info('Session fermée');
    void this.router.navigateByUrl(redirectTo);
  }

  private mapAuthError(err: HttpErrorResponse): string {
    if (err.status === 0) {
      return 'Impossible de contacter le serveur d’authentification (vérifiez le port 8084 et CORS).';
    }
    if (err.status === 401 || err.status === 403) {
      return 'Adresse e-mail ou mot de passe incorrect.';
    }
    if (err.status === 409) {
      return 'Un compte existe déjà avec cette adresse e-mail.';
    }
    if (err.status === 400) {
      return err.error?.detail ?? 'Les informations saisies sont invalides.';
    }
    return 'Une erreur est survenue. Réessayez.';
  }
}
