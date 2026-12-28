import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { GraphqlService } from '../graphql/graphql.service';
import {
  AuditLog,
  Consent,
  ConsentPurpose,
  ListAuditLogsParams,
  ListUsersParams,
  Page,
  UpdateProfileInput,
  User,
} from './user.models';


const USER_FIELDS = `
  id email name phone role status suspensionReason
  createdAt updatedAt deletedAt
`;
const PAGE_FIELDS = `page size totalElements totalPages`;
const CONSENT_FIELDS = `purpose accepted textVersion decidedAt`;
const AUDIT_FIELDS = `
  id actorId actorRole action targetType targetId details ipAddress occurredAt
`;

@Injectable({ providedIn: 'root' })
export class UserService {
  private gql = inject(GraphqlService);

  // ===== Utilisateur connecté =====

  me(): Observable<User> {
    return this.gql.query<{ me: User }>(`query { me { ${USER_FIELDS} } }`).pipe(map((d) => d.me));
  }

  updateMyProfile(input: UpdateProfileInput): Observable<User> {
    return this.gql
      .query<{ updateMyProfile: User }>(
        `mutation($input: UpdateProfileInput!) {
          updateMyProfile(input: $input) { ${USER_FIELDS} }
        }`,
        { input },
      )
      .pipe(map((d) => d.updateMyProfile));
  }

  // ===== Consentements (rôle CONDUCTEUR) =====

  myConsents(): Observable<Consent[]> {
    return this.gql
      .query<{ myConsents: Consent[] }>(`query { myConsents { ${CONSENT_FIELDS} } }`)
      .pipe(map((d) => d.myConsents));
  }

  setConsent(purpose: ConsentPurpose, accepted: boolean, textVersion: string): Observable<Consent> {
    return this.gql
      .query<{ setConsent: Consent }>(
        `mutation($purpose: ConsentPurpose!, $accepted: Boolean!, $textVersion: String!) {
          setConsent(purpose: $purpose, accepted: $accepted, textVersion: $textVersion) {
            ${CONSENT_FIELDS}
          }
        }`,
        { purpose, accepted, textVersion },
      )
      .pipe(map((d) => d.setConsent));
  }

  // ===== Administration (rôle ADMINISTRATEUR) =====

  listUsers(params: ListUsersParams = {}): Observable<Page<User>> {
    const { page = 0, size = 20, email, status } = params;
    return this.gql
      .query<{ users: Page<User> }>(
        `query($page: Int, $size: Int, $email: String, $status: AccountStatus) {
          users(page: $page, size: $size, email: $email, status: $status) {
            content { ${USER_FIELDS} }
            ${PAGE_FIELDS}
          }
        }`,
        {
          page,
          size,
          email: email?.trim() || null,
          status: status ?? null,
        },
      )
      .pipe(map((d) => d.users));
  }

  getUser(id: string): Observable<User> {
    return this.gql
      .query<{ user: User }>(`query($id: ID!) { user(id: $id) { ${USER_FIELDS} } }`, { id })
      .pipe(map((d) => d.user));
  }

  suspendUser(id: string, reason: string): Observable<User> {
    return this.gql
      .query<{ suspendUser: User }>(
        `mutation($id: ID!, $reason: String!) {
          suspendUser(id: $id, reason: $reason) { ${USER_FIELDS} }
        }`,
        { id, reason },
      )
      .pipe(map((d) => d.suspendUser));
  }

  reactivateUser(id: string): Observable<User> {
    return this.gql
      .query<{ reactivateUser: User }>(
        `mutation($id: ID!) { reactivateUser(id: $id) { ${USER_FIELDS} } }`,
        { id },
      )
      .pipe(map((d) => d.reactivateUser));
  }

  deleteUser(id: string): Observable<User> {
    return this.gql
      .query<{ deleteUser: User }>(
        `mutation($id: ID!) { deleteUser(id: $id) { ${USER_FIELDS} } }`,
        { id },
      )
      .pipe(map((d) => d.deleteUser));
  }

  // ===== Audit =====

  listAuditLogs(params: ListAuditLogsParams = {}): Observable<Page<AuditLog>> {
    const { page = 0, size = 20, action, targetType, from, to } = params;
    return this.gql
      .query<{ auditLogs: Page<AuditLog> }>(
        `query($page: Int, $size: Int, $action: String, $targetType: String, $from: String, $to: String) {
          auditLogs(page: $page, size: $size, action: $action, targetType: $targetType, from: $from, to: $to) {
            content { ${AUDIT_FIELDS} }
            ${PAGE_FIELDS}
          }
        }`,
        {
          page,
          size,
          action: action || null,
          targetType: targetType || null,
          from: from || null,
          to: to || null,
        },
      )
      .pipe(map((d) => d.auditLogs));
  }
}
