import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, Injector, inject } from '@angular/core';
import { Observable, catchError, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';


export class GraphQLError extends Error {
  constructor(
    readonly code: string,
    readonly reason?: string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'GraphQLError';
  }
}

interface GraphQLResponse<T> {
  data?: T | null;
  errors?: Array<{ message: string; extensions?: { code?: string; reason?: string } }>;
}

export interface GraphqlOptions {
  /**
   * Opération sans session (login, register, refresh, logout, réinitialisation…) :
   * pas d'en-tête Authorization, et pas de refresh automatique en cas d'erreur.
   */
  anonymous?: boolean;
}

@Injectable({ providedIn: 'root' })
export class GraphqlService {
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly url = environment.graphqlUrl;

  /** Exécute une requête ou une mutation GraphQL. */
  query<T>(
    query: string,
    variables?: Record<string, unknown>,
    options: GraphqlOptions = {},
  ): Observable<T> {
    if (options.anonymous) {
      return this.execute<T>(query, variables, false);
    }

    return this.execute<T>(query, variables, true).pipe(
      catchError((err: unknown) => {
        if (!(err instanceof GraphQLError) || err.code !== 'UNAUTHENTICATED') {
          return throwError(() => err);
        }

        // Résolution à l'exécution : évite la dépendance circulaire à la construction.
        const auth = this.injector.get(AuthService);
        return auth.refresh().pipe(switchMap(() => this.execute<T>(query, variables, true)));
      }),
    );
  }

  private execute<T>(
    query: string,
    variables: Record<string, unknown> | undefined,
    authenticated: boolean,
  ): Observable<T> {
    let headers = new HttpHeaders();
    const token = authenticated ? localStorage.getItem('accessToken') : null;
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }

    return this.http
      .post<GraphQLResponse<T>>(this.url, { query, variables: variables ?? {} }, { headers })
      .pipe(
        map((res) => {
          if (res.errors?.length) {
            const e = res.errors[0];
            throw new GraphQLError(
              e.extensions?.code ?? 'UNKNOWN',
              e.extensions?.reason,
              e.message,
            );
          }
          if (!res.data) {
            throw new GraphQLError('EMPTY_RESPONSE');
          }
          return res.data;
        }),
      );
  }
}
