import { Injectable, Service, signal } from '@angular/core';
import { User } from '../models/user.model';

@Service()
export class UsersService {
  readonly users = signal<User[]>([
    {
      id: '1',
      email: 'paul@mail.cm',
      name: 'Paul Essomba',
      phone: '+237 677 00 00 01',
      role: 'CONDUCTEUR',
      status: 'ACTIF',
      suspensionReason: null,
      createdAt: '2026-10-02T10:00:00Z',
      updatedAt: '2026-10-02T10:00:00Z',
      deletedAt: null,
    },
    {
      id: '2',
      email: 'aline@mail.cm',
      name: 'Aline Mballa',
      phone: null,
      role: 'ADMINISTRATEUR',
      status: 'ACTIF',
      suspensionReason: null,
      createdAt: '2026-09-15T08:30:00Z',
      updatedAt: '2026-09-15T08:30:00Z',
      deletedAt: null,
    },
    {
      id: '3',
      email: 'jean@mail.cm',
      name: 'Jean Fotso',
      phone: '+237 699 00 00 03',
      role: 'CONDUCTEUR',
      status: 'SUSPENDU',
      suspensionReason: 'Documents non conformes',
      createdAt: '2026-08-20T14:00:00Z',
      updatedAt: '2026-11-10T09:00:00Z',
      deletedAt: null,
    },
    {
      id: '4',
      email: 'deleted+4@anonymized.invalid',
      name: 'Anonymise',
      phone: null,
      role: 'CONDUCTEUR',
      status: 'SUPPRIME',
      suspensionReason: null,
      createdAt: '2026-07-01T12:00:00Z',
      updatedAt: '2026-11-01T12:00:00Z',
      deletedAt: '2026-11-01T12:00:00Z',
    },
  ]);

  // TODO: remplacer chaque méthode par un appel HttpClient

  create(payload: { name: string; email: string; phone: string | null; role: User['role'] }) {
    const now = new Date().toISOString();
    const id = crypto.randomUUID?.() ?? Date.now().toString();
    const newUser: User = {
      id,
      email: payload.email,
      name: payload.name,
      phone: payload.phone,
      role: payload.role,
      status: 'ACTIF',
      suspensionReason: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    this.users.update((list) => [newUser, ...list]);
  }

  updateProfile(id: string, name: string, phone: string | null) {
    this.patch(id, () => ({ name, phone }));
  }

  suspend(id: string, reason: string) {
    this.patch(id, () => ({ status: 'SUSPENDU', suspensionReason: reason }));
  }

  reactivate(id: string) {
    this.patch(id, () => ({ status: 'ACTIF', suspensionReason: null }));
  }

  anonymize(id: string) {
    const now = new Date().toISOString();
    this.patch(id, () => ({
      email: `deleted+${id}@anonymized.invalid`,
      name: 'Anonymise',
      phone: null,
      suspensionReason: null,
      status: 'SUPPRIME',
      deletedAt: now,
    }));
  }

  private patch(id: string, changes: () => Partial<User>) {
    const updatedAt = new Date().toISOString();
    this.users.update((list) =>
      list.map((u) => (u.id === id ? { ...u, ...changes(), updatedAt } : u)),
    );
  }
}
