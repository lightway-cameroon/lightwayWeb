import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideUserCheck, lucideUserMinus, lucideUsers, lucideUserX } from '@ng-icons/lucide';
import { HlmCardImports } from '@spartan-ng/helm/card';
import { AccountStatus, User } from '../models/user.model';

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

          @if (loading()) {
            <div class="mt-2.5 h-8 w-16 animate-pulse rounded bg-muted"></div>
            <div class="mt-2 h-3 w-28 animate-pulse rounded bg-muted"></div>
          } @else {
            <div class="mt-2.5 text-2xl font-bold tracking-tight">{{ stat.value }}</div>
            <p class="mt-1.5 text-xs text-muted-foreground">{{ stat.hint }}</p>
          }
        </div>
      }
    </div>
  `,
})
export class DashboardStatsComponent {
  readonly totalElements = input.required<number>();
  readonly pageUsers = input.required<User[]>();
  /** true tant que les premières données ne sont pas arrivées. */
  readonly loading = input(false);

  protected readonly stats = computed(() => {
    const page = this.pageUsers();
    const total = this.totalElements();

    const countInPage = (s: AccountStatus) => page.filter((u) => u.status === s).length;
    const pageSize = page.length || 1;
    const pctPage = (n: number) => `${Math.round((n / pageSize) * 100)} % de la page`;

    const actifs = countInPage('ACTIF');
    const suspendus = countInPage('SUSPENDU');
    const supprimes = countInPage('SUPPRIME');

    return [
      {
        label: 'Utilisateurs totaux',
        value: total,
        hint: 'Tous statuts confondus',
        icon: 'lucideUsers',
      },
      {
        label: 'Actifs (cette page)',
        value: actifs,
        hint: pctPage(actifs),
        icon: 'lucideUserCheck',
      },
      {
        label: 'Suspendus (cette page)',
        value: suspendus,
        hint: pctPage(suspendus),
        icon: 'lucideUserMinus',
      },
      {
        label: 'Supprimés (cette page)',
        value: supprimes,
        hint: pctPage(supprimes),
        icon: 'lucideUserX',
      },
    ];
  });
}
