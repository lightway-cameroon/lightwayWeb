import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideUserCheck, lucideUserMinus, lucideUsers, lucideUserX } from '@ng-icons/lucide';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { AccountStatus, User } from '../../models/user.model';

@Component({
  selector: 'app-dashboard-stats',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon, HlmCardImports],
  providers: [
    provideIcons({
      lucideUsers,
      lucideUserCheck,
      lucideUserMinus,
      lucideUserX,
    }),
  ],
  template: `
    <div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
      @for (stat of stats(); track stat.label) {
        <div hlmCard class="p-5">
          <div class="flex items-center justify-between gap-3">
            <span class="text-sm font-medium text-muted-foreground">{{ stat.label }}</span>
            <ng-icon [name]="stat.icon" class="size-4 shrink-0 text-muted-foreground" />
          </div>
          <div class="mt-2.5 text-2xl font-bold tracking-tight">{{ stat.value }}</div>
          <p class="mt-1.5 text-xs text-muted-foreground">{{ stat.hint }}</p>
        </div>
      }
    </div>
  `
})
export class DashboardStatsComponent {
  readonly users = input.required<User[]>();

  protected readonly stats = computed(() => {
    const list = this.users();
    const total = list.length || 1;
    const count = (s: AccountStatus) => list.filter((u) => u.status === s).length;
    const pct = (n: number) => `${Math.round((n / total) * 100)} % de l'ensemble des utilisateurs`;

    return [
      {
        label: 'Utilisateurs totaux',
        value: list.length,
        hint: 'Tous statuts confondus',
        icon: 'lucideUsers',
      },
      {
        label: 'Comptes actifs',
        value: count('ACTIF'),
        hint: pct(count('ACTIF')),
        icon: 'lucideUserCheck',
      },
      {
        label: 'Comptes suspendus',
        value: count('SUSPENDU'),
        hint: pct(count('SUSPENDU')),
        icon: 'lucideUserMinus',
      },
      {
        label: 'Comptes supprimés',
        value: count('SUPPRIME'),
        hint: pct(count('SUPPRIME')),
        icon: 'lucideUserX',
      },
    ];
  });
}
