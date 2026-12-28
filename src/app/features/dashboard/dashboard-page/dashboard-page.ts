import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  finalize,
  map,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideRefreshCw, lucideUserPlus } from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';
import { DashboardComponents } from '../dashboard-component/dashboard-component';
import { DashboardStatsComponent } from '../dashboard-stats-component/dashboard-stats-component';
import { DashboardToolbarComponent } from '../dashboard-toolbar-component/dashboard-toolbar-component';
import { FilterOption } from '../../../shared/ui/faceted-filter/faceted-filter.component';
import { AccountStatus, User } from '../models/user.model';
import { UsersService } from '../services/users.service';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmButton } from '@spartan-ng/helm/button';
import { RegisterInput } from '../../../core/auth/auth.models';

const NAME_PATTERN = /^\p{L}[\p{L}\p{M} .'-]*$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9][0-9 .()-]{5,19}$/;
const PASSWORD_MIN_LENGTH = 8;

type QuerySource = 'auto' | 'refresh' | 'reload';

@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgIcon,
    HlmToasterImports,
    DashboardStatsComponent,
    DashboardToolbarComponent,
    DashboardComponents,
    HlmInput,
    HlmButton,
  ],
  providers: [provideIcons({ lucideUserPlus, lucideRefreshCw })],
  templateUrl: './dashboard-page.html',
})
export class DashboardPage {
  private readonly service = inject(UsersService);
  private readonly tableCmp = viewChild(DashboardComponents);

  // ---------- État serveur ----------
  // Source unique : la page vit dans UsersService, mise à jour après chaque mutation
  protected readonly page = this.service.page;
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  /** false tant que la 1re réponse (succès ou erreur) n'est pas arrivée. */
  protected readonly loaded = signal(false);

  // ---------- État des filtres (pilotent la requête) ----------
  protected readonly search = signal('');
  protected readonly statusFilter = signal<string[]>([]);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(10);

  // ---------- Options des faceted filters ----------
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

  // ---------- Pipeline réactif unique ----------

  /** Recherche debouncée. Remet la page à 0 uniquement quand la valeur change. */
  private readonly debouncedSearch = toSignal(
    toObservable(this.search).pipe(
      debounceTime(400),
      map((v) => v.trim().toLowerCase()),
      startWith(''), // évite une requête superflue pour la valeur initiale
      distinctUntilChanged(),
      tap(() => this.pageIndex.set(0)),
    ),
    { initialValue: '' },
  );

  /** Incrémenté pour forcer un rechargement avec les mêmes paramètres. */
  private readonly refreshTick = signal(0);
  private lastSource: QuerySource = 'auto';

  /** Tous les paramètres de la requête : un seul changement => une seule requête. */
  private readonly queryParams = computed(() => ({
    page: this.pageIndex(),
    size: this.pageSize(),
    email: this.debouncedSearch() || null,
    status: (this.statusFilter()[0] as AccountStatus | undefined) ?? null,
    tick: this.refreshTick(),
  }));

  constructor() {
    toObservable(this.queryParams)
      .pipe(
        switchMap(({ tick: _tick, ...params }) => {
          const source = this.lastSource;
          this.lastSource = 'auto';
          this.loading.set(true);

          return this.service.getUsersPage(params).pipe(
            tap(() => {
              this.loaded.set(true);
              if (source === 'refresh') {
                toast.info('Liste actualisée');
              }
            }),
            catchError(() => {
              this.loaded.set(true);
              toast.error(
                source === 'refresh'
                  ? 'Erreur lors de l’actualisation'
                  : 'Erreur lors du chargement des utilisateurs',
              );
              // On ne touche pas à la page déjà affichée
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  // ---------- Câblage Toolbar ----------
  protected onSearch(value: string): void {
    this.search.set(value);
  }

  protected onStatusFilter(values: string[]): void {
    this.statusFilter.set(values);
    this.pageIndex.set(0);
  }

  protected refresh(): void {
    this.lastSource = 'refresh';
    this.pageIndex.set(0);
    this.refreshTick.update((n) => n + 1);
  }

  /**
   * Recharge silencieusement la page courante (sans toast, sans revenir à la page 1).
   * Appelé après une mutation pour que filtres, compteurs et pagination restent exacts.
   */
  private reload(): void {
    this.lastSource = 'reload';
    this.refreshTick.update((n) => n + 1);
  }

  protected hideableColumns() {
    return this.tableCmp()?.hideableColumns() ?? [];
  }

  // ---------- Câblage table ----------
  protected onPaginationChange(evt: { pageIndex: number; pageSize: number }): void {
    // Garde : ignore les événements redondants émis par la table
    if (evt.pageIndex === this.pageIndex() && evt.pageSize === this.pageSize()) return;
    this.pageIndex.set(evt.pageIndex);
    this.pageSize.set(evt.pageSize);
  }

  // ---------- Actions métier ----------
  protected suspend(user: User): void {
    this.saving.set(true);
    this.service.suspend(user.id, 'Suspendu par un administrateur').subscribe({
      next: () => {
        this.saving.set(false);
        this.reload();
        toast.warning('Utilisateur suspendu', { description: `${user.name} a été suspendu.` });
      },
      error: (err) => {
        this.saving.set(false);
        toast.error('Erreur lors de la suspension', { description: String(err?.message ?? err) });
      },
    });
  }

  protected reactivate(user: User): void {
    this.saving.set(true);
    this.service.reactivate(user.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.reload();
        toast.success('Compte réactivé', { description: `${user.name} est de nouveau actif.` });
      },
      error: (err) => {
        this.saving.set(false);
        toast.error('Erreur lors de la réactivation', { description: String(err?.message ?? err) });
      },
    });
  }

  protected deleteUser(user: User): void {
    this.saving.set(true);
    this.service.deleteUser(user.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.reload();
        toast.success('Utilisateur supprimé', {
          description: `Le compte de ${user.name} a été anonymisé.`,
        });
      },
      error: (err) => {
        this.saving.set(false);
        toast.error('Erreur lors de la suppression', { description: String(err?.message ?? err) });
      },
    });
  }

  // ---------- Création (TODO backend) ----------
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

  protected saveCreate(
    rawName: string,
    rawEmail: string,
    rawPhone: string,
    rawPassword: string,
  ): void {
    const name = rawName.trim().replace(/\s+/g, ' ');
    if (!name) return this.createError.set('Le nom est obligatoire');
    if (name.length > 120 || !NAME_PATTERN.test(name))
      return this.createError.set('Le nom est invalide');

    const email = rawEmail.trim().toLowerCase();
    if (!email || !EMAIL_PATTERN.test(email))
      return this.createError.set("L'adresse e-mail est invalide");

    const phone = rawPhone.trim();
    if (phone && !PHONE_PATTERN.test(phone))
      return this.createError.set('Le numéro de téléphone est invalide');

    if (rawPassword.length < PASSWORD_MIN_LENGTH)
      return this.createError.set(
        `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères`,
      );

    const input: RegisterInput = {
      name,
      email,
      password: rawPassword,
      ...(phone ? { phone } : {}),
    };

    this.saving.set(true);
    this.service.register(input).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeCreate();
        this.refresh();
        toast.success('Utilisateur créé', { description: `${name} a été ajouté.` });
      },
      error: (err) => {
        this.saving.set(false);
        const message = String(err?.message ?? err);
        this.createError.set(message);
        toast.error('Création impossible', { description: message });
      },
    });
  }

  // ---------- Édition (TODO backend) ----------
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
    if (name.length > 120 || !NAME_PATTERN.test(name))
      return this.editError.set('Le nom est invalide');

    const phone = rawPhone.trim();
    if (phone && !PHONE_PATTERN.test(phone))
      return this.editError.set('Le numéro de téléphone est invalide');

    this.saving.set(true);
    // ⚠️ updateMyProfile ne modifie QUE le profil connecté.
    // TODO backend : ajouter updateUser(id, input) pour l'admin.
    this.service.updateMyProfile({ name, phone: phone || null }).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeEdit();
        this.refresh();
        toast.success('Profil mis à jour');
      },
      error: (err) => {
        this.saving.set(false);
        this.editError.set(String(err?.message ?? err));
        toast.error('Mise à jour impossible', {
          description: 'La mutation updateUser(id) n’existe pas encore côté backend.',
        });
      },
    });
  }
}
