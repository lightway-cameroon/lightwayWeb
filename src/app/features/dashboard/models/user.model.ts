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
  updatedAt: string;
  deletedAt: string | null;
}
