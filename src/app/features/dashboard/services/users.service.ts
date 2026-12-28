import { inject, Service, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap, throwError } from 'rxjs';
import { AccountStatus, EMPTY_USER_PAGE, User, UserPage } from '../models/user.model';
import { environment } from '../../../../environments/environment';
import {RegisterInput, TokensResponse} from "../../../core/auth/auth.models";

/** Variables de la query `users`. */
export interface UsersQueryVars {
  page: number;
  size: number;
  email?: string | null;
  status?: AccountStatus | null;
}

export type CreateUserPayload = Pick<User, 'name' | 'email' | 'phone' | 'role'>;

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string; extensions?: Record<string, unknown> }[];
}

const USER_FIELDS = `
  id
  email
  name
  phone
  role
  status
  suspensionReason
  createdAt
  updatedAt
  deletedAt
`;

const USER_PAGE_FIELDS = `
  content { ${USER_FIELDS} }
  page
  size
  totalElements
  totalPages
`;
@Service()
export class UsersService {
  private readonly graphqlUrl = environment.graphqlUrl;
  private readonly http = inject(HttpClient);

  private readonly _users = signal<User[]>([]);
  readonly users = this._users.asReadonly();

  private readonly _page = signal<UserPage>(EMPTY_USER_PAGE);
  readonly page = this._page.asReadonly();

  getUsersPage(vars: UsersQueryVars): Observable<UserPage> {
    const query = `
      query Users($page: Int!, $size: Int!, $email: String, $status: AccountStatus) {
        users(page: $page, size: $size, email: $email, status: $status) {
          ${USER_PAGE_FIELDS}
        }
      }
    `;
    return this.post<{ users: UserPage }>(query, {
      page: vars.page,
      size: vars.size,
      email: vars.email ?? null,
      status: vars.status ?? null,
    }).pipe(
      map((data) => data.users),
      tap((page) => {
        this._page.set(page);
        this._users.set(page.content);
      }),
    );
  }




  getUser(id: string): Observable<User> {
    const query = `
      query User($id: ID!) {
        user(id: $id) { ${USER_FIELDS} }
      }
    `;
    return this.post<{ user: User }>(query, { id }).pipe(map((d) => d.user));
  }

  me(): Observable<User> {
    const query = `query Me { me { ${USER_FIELDS} } }`;
    return this.post<{ me: User }>(query, {}).pipe(map((d) => d.me));
  }

  /** Suspension (mutation `suspendUser`). */
  suspend(id: string, reason: string): Observable<User> {
    const mutation = `
      mutation SuspendUser($id: ID!, $reason: String!) {
        suspendUser(id: $id, reason: $reason) { ${USER_FIELDS} }
      }
    `;
    return this.post<{ suspendUser: User }>(mutation, { id, reason }).pipe(
      map((d) => d.suspendUser),
      tap((u) => this.upsertLocal(u)),
    );
  }
// Register user
  register(input: RegisterInput): Observable<TokensResponse> {
    const mutation = `
    mutation Register($input: RegisterInput!) {
      register(input: $input) {
        accessToken
        refreshToken
      }
    }
  `;

    return this.post<{ register: TokensResponse }>(
        mutation,
        { input }
    ).pipe(
        map((data) => data.register)
    );
  }

  /** Réactivation (mutation `reactivateUser`). */
  reactivate(id: string): Observable<User> {
    const mutation = `
      mutation ReactivateUser($id: ID!) {
        reactivateUser(id: $id) { ${USER_FIELDS} }
      }
    `;
    return this.post<{ reactivateUser: User }>(mutation, { id }).pipe(
      map((d) => d.reactivateUser),
      tap((u) => this.upsertLocal(u)),
    );
  }

  deleteUser(id: string): Observable<User> {
    const mutation = `
      mutation DeleteUser($id: ID!) {
        deleteUser(id: $id) { ${USER_FIELDS} }
      }
    `;
    return this.post<{ deleteUser: User }>(mutation, { id }).pipe(
      map((d) => d.deleteUser),
      tap((u) => this.upsertLocal(u)),
    );
  }

  updateMyProfile(input: { name?: string; phone?: string | null }): Observable<User> {
    const mutation = `
      mutation UpdateMyProfile($input: UpdateProfileInput!) {
        updateMyProfile(input: $input) { ${USER_FIELDS} }
      }
    `;
    return this.post<{ updateMyProfile: User }>(mutation, { input }).pipe(
      map((d) => d.updateMyProfile),
      tap((u) => this.upsertLocal(u)),
    );
  }

  create(_payload: CreateUserPayload): Observable<User> {
    return throwError(
      () => new Error("La création d'utilisateur n'est pas encore exposée par le backend GraphQL."),
    );
  }

  private post<TData>(query: string, variables: Record<string, unknown>): Observable<TData> {
    return this.http.post<GraphQLResponse<TData>>(this.graphqlUrl, { query, variables }).pipe(
      map((res) => {
        if (res.errors?.length) {
          const msg = res.errors.map((e) => e.message).join(' | ');
          throw new Error(msg);
        }
        if (!res.data) {
          throw new Error('Réponse GraphQL vide');

        }
        return res.data;
      }),
    );
  }

  private upsertLocal(user: User): void {
    const merge = (list: User[]): User[] => {
      const idx = list.findIndex((u) => u.id === user.id);
      if (idx === -1) return list;
      const copy = [...list];
      copy[idx] = { ...copy[idx], ...user };
      return copy;
    };

    this._users.update(merge);
    this._page.update((p) => ({ ...p, content: merge(p.content) }));
  }
}
