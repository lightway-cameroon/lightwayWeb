export type Role = 'CONDUCTEUR' | 'ADMINISTRATEUR';
export type AccountStatus = 'ACTIF' | 'SUSPENDU' | 'SUPPRIME';
export type ConsentPurpose =
  'LOCALISATION_ARRIERE_PLAN' | 'STATISTIQUES_ANONYMES' | 'PARTAGE_SCORE_ENTREPRISE';

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: Role;
  status: AccountStatus;
  suspensionReason: string | null;
  createdAt: string;
  updatedAt: string | null;
  deletedAt: string | null;
}

export interface Consent {
  purpose: ConsentPurpose;
  accepted: boolean | null;
  textVersion: string | null;
  decidedAt: string | null;
}

export interface AuditLog {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: string | null;
  ipAddress: string | null;
  occurredAt: string;
}

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface UpdateProfileInput {
  name?: string;
  phone?: string;
}

export interface ListUsersParams {
  page?: number;
  size?: number;
  email?: string;
  status?: AccountStatus;
}

export interface ListAuditLogsParams {
  page?: number;
  size?: number;
  action?: string;
  targetType?: string;
  from?: string;
  to?: string;
}
