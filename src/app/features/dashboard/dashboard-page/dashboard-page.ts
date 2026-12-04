import { ChangeDetectionStrategy, Component, inject, signal, viewChild } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideUserPlus } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';
import { type Column } from '@tanstack/angular-table';
import { DashboardComponents } from '../dashboard-component/dashboard-component';

import { type FilterOption } from '../components/faceted-filter.component';
import { Role, User } from '../models/user.model';
import { UsersService } from '../services/users.service';
import { DashboardStatsComponent } from '../components/dashboard-stats-component/dashboard-stats-component';
import { DashboardToolbarComponent } from '../components/dashboard-toolbar-component/dashboard-toolbar-component';

const NAME_PATTERN = /^\p{L}[\p{L}\p{M} .'-]*$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9][0-9 .()-]{5,19}$/;

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgIcon,
    HlmButtonImports,
    HlmInputImports,
    HlmToasterImports,
    DashboardStatsComponent,
    DashboardToolbarComponent,
    DashboardComponents,
  ],
  providers: [provideIcons({ lucideUserPlus })],
  templateUrl: './dashboard-page.html',
})
export class DashboardPage {
  private readonly service = inject(UsersService);
  private readonly tableCmp = viewChild(DashboardComponents);

  protected readonly users = this.service.users;
  protected readonly saving = signal(false);

  protected readonly statusOptions: FilterOption[] = [
    { value: 'ACTIF', label: 'Actif', icon: 'lucideCircleCheck', iconClass: 'text-green-600' },
    {
      value: 'SUSPENDU',
      label: 'Suspendu',
      icon: 'lucideCirclePause',
      iconClass: 'text-amber-500',
    },
    { value: 'SUPPRIME', label: 'Supprimé', icon: 'lucideCircleX', iconClass: 'text-red-500' },
  ];

  protected readonly roleOptions: FilterOption[] = [
    {
      value: 'ADMINISTRATEUR',
      label: 'Administrateur',
      icon: 'lucideShield',
      iconClass: 'text-violet-600',
    },
    {
      value: 'CONDUCTEUR',
      label: 'Conducteur',
      icon: 'lucideCar',
      iconClass: 'text-sky-600',
    },
  ];

  protected onSearch(value: string): void {
    this.tableCmp()?.setSearch(value);
  }

  protected filterValue(columnId: string): string[] {
    return this.tableCmp()?.filterValues(columnId) ?? [];
  }

  protected setFilter(columnId: string, values: string[]): void {
    this.tableCmp()?.setFilter(columnId, values);
  }

  protected hideableColumns(): Column<User, unknown>[] {
    return this.tableCmp()?.hideableColumns() ?? [];
  }

  protected refresh(): void {
    this.tableCmp()?.reset();
    toast.info('Liste actualisée');
  }

  protected readonly creating = signal(false);
  protected readonly createError = signal('');

  protected openCreate(): void {
    this.createError.set('');
    this.creating.set(true);
  }

  protected closeCreate(): void {
    this.creating.set(false);
    this.createError.set('');
  }

  protected saveCreate(rawName: string, rawEmail: string, rawPhone: string, rawRole: string): void {
    const name = rawName.trim().replace(/\s+/g, ' ');
    if (!name) return this.createError.set('Le nom est obligatoire');
    if (name.length > 120 || !NAME_PATTERN.test(name)) {
      return this.createError.set('Le nom est invalide');
    }

    const email = rawEmail.trim().toLowerCase();
    if (!email || !EMAIL_PATTERN.test(email)) {
      return this.createError.set("L'adresse e-mail est invalide");
    }
    if (this.users().some((u) => u.email.toLowerCase() === email)) {
      return this.createError.set('Un utilisateur avec cet e-mail existe déjà');
    }

    const phone = rawPhone.trim();
    if (phone && !PHONE_PATTERN.test(phone)) {
      return this.createError.set('Le numéro de téléphone est invalide');
    }

    const role: Role = rawRole === 'ADMINISTRATEUR' ? 'ADMINISTRATEUR' : 'CONDUCTEUR';

    this.service.create({ name, email, phone: phone || null, role });
    this.tableCmp()?.resetPage();
    this.closeCreate();
    toast.success('Utilisateur créé', {
      description: `${name} (${email}) a été ajouté.`,
    });
  }

  protected readonly editing = signal<User | null>(null);
  protected readonly editError = signal('');

  protected openEdit(user: User): void {
    this.editError.set('');
    this.editing.set(user);
  }

  protected closeEdit(): void {
    this.editing.set(null);
    this.editError.set('');
  }

  protected saveEdit(rawName: string, rawPhone: string): void {
    const user = this.editing();
    if (!user) return;

    const name = rawName.trim().replace(/\s+/g, ' ');
    if (!name) return this.editError.set('Le nom est obligatoire');
    if (name.length > 120 || !NAME_PATTERN.test(name)) {
      return this.editError.set('Le nom est invalide');
    }

    const phone = rawPhone.trim();
    if (phone && !PHONE_PATTERN.test(phone)) {
      return this.editError.set('Le numéro de téléphone est invalide');
    }

    this.service.updateProfile(user.id, name, phone || null);
    this.closeEdit();
    toast.success('Profil mis à jour', {
      description: `Les informations de ${name} ont été enregistrées.`,
    });
  }

  protected suspend(user: User): void {
    this.service.suspend(user.id, 'Suspendu par un administrateur');
    toast.warning('Utilisateur suspendu', {
      description: `${user.name} a été suspendu.`,
    });
  }

  protected reactivate(user: User): void {
    this.service.reactivate(user.id);
    toast.success('Compte réactivé', {
      description: `${user.name} est de nouveau actif.`,
    });
  }

  protected deleteUser(user: User): void {
    this.service.anonymize(user.id);
    toast.success('Utilisateur supprimé', {
      description: `Le compte de ${user.name} a été anonymisé.`,
    });
  }
}
