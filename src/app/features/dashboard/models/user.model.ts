export type Role = 'CONDUCTEUR' | 'ADMINISTRATEUR';
export type AccountStatus = 'ACTIF' | 'SUSPENDU' | 'SUPPRIME';

export interface User {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: Role;
  status: AccountStatus;
  suspensionReason: string | null;
  createdAt: string;
  /** Absent dans les listes (cf. schéma GraphQL) */
  updatedAt: string | null;
  deletedAt: string | null;
}

export interface UserPage {
  content: User[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export const EMPTY_USER_PAGE: UserPage = {
  content: [],
  page: 0,
  size: 10,
  totalElements: 0,
  totalPages: 0,
};
