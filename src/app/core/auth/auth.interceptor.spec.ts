import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthServiceSession as AuthSessionService } from './auth-session.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let session: AuthSessionService;
  const api = environment.apiUrl;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    session = TestBed.inject(AuthSessionService);
    session.setTokens({ accessToken: 'ancien', refreshToken: 'r1' });
    session.setUser({ id: 1, email: 'a@b.org', roles: [], permissions: [] });
    spyRouter();
  });

  function spyRouter() {
    const router = TestBed.inject(Router);
    router.navigateByUrl = (() => Promise.resolve(true)) as Router['navigateByUrl'];
  }

  afterEach(() => backend.verify());

  it('ajoute le jeton aux appels de l’API', () => {
    http.get(`${api}/gdu/users`).subscribe();
    expect(backend.expectOne(`${api}/gdu/users`).request.headers.get('Authorization')).toBe('Bearer ancien');
  });

  it('n’ajoute pas de jeton à la connexion', () => {
    http.post(`${api}/auth/web/login`, {}).subscribe();
    expect(backend.expectOne(`${api}/auth/web/login`).request.headers.has('Authorization')).toBe(false);
  });

  it('401 → refresh puis rejoue la requête avec le nouveau jeton', () => {
    let resultat: unknown;
    http.get(`${api}/gdu/users`).subscribe((r) => (resultat = r));
    backend.expectOne(`${api}/gdu/users`).flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne(`${api}/auth/refresh`).flush({ accessToken: 'nouveau', refreshToken: 'r2' });
    const rejouee = backend.expectOne(`${api}/gdu/users`);
    expect(rejouee.request.headers.get('Authorization')).toBe('Bearer nouveau');
    rejouee.flush([1]);
    expect(resultat).toEqual([1]);
    expect(session.refreshToken()).toBe('r2');
  });

  it('un seul refresh pour deux 401 simultanés', () => {
    http.get(`${api}/a`).subscribe();
    http.get(`${api}/b`).subscribe();
    backend.expectOne(`${api}/a`).flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne(`${api}/b`).flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne(`${api}/auth/refresh`).flush({ accessToken: 'nouveau', refreshToken: 'r2' });
    backend.expectOne(`${api}/a`).flush({});
    backend.expectOne(`${api}/b`).flush({});
  });

  it('refresh refusé → session vidée', () => {
    http.get(`${api}/gdu/users`).subscribe({ error: () => {} });
    backend.expectOne(`${api}/gdu/users`).flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne(`${api}/auth/refresh`).flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(session.isAuthenticated()).toBe(false);
  });

  it('une erreur 500 de la requête rejouée ne déconnecte PAS', () => {
    let statut = 0;
    http.get(`${api}/gdu/users`).subscribe({ error: (e) => (statut = e.status) });
    backend.expectOne(`${api}/gdu/users`).flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne(`${api}/auth/refresh`).flush({ accessToken: 'nouveau', refreshToken: 'r2' });
    backend.expectOne(`${api}/gdu/users`).flush(null, { status: 500, statusText: 'Erreur' });
    expect(statut).toBe(500);
    expect(session.isAuthenticated()).toBe(true);
  });
});
