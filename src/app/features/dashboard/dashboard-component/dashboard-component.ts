import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  type Column,
  type ColumnDef,
  type PaginationState,
  type Row,
  type SortingState,
  type VisibilityState,
  createAngularTable,
  FlexRenderDirective,
  getCoreRowModel,
  getSortedRowModel,
} from '@tanstack/angular-table';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowUpDown,
  lucideCar,
  lucideChevronLeft,
  lucideChevronRight,
  lucideChevronsLeft,
  lucideChevronsRight,
  lucideCircleCheck,
  lucideCirclePause,
  lucideCircleX,
  lucideEllipsisVertical,
  lucidePencil,
  lucideShield,
  lucideTrash2,
  lucideUserCheck,
  lucideUserMinus,
} from '@ng-icons/lucide';
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { AccountStatus, Role, User, UserPage } from '../models/user.model';

type PendingAction = { type: 'suspend' | 'delete'; user: User };

interface RowMenu {
  user: User;
  top: number | null;
  bottom: number | null;
  right: number;
}

@Component({
  selector: 'app-dashboard-component',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-full' },
  imports: [
    DatePipe,
    FlexRenderDirective,
    NgIcon,
    HlmAlertDialogImports,
    HlmButtonImports,
    HlmTableImports,
  ],
  providers: [
    provideIcons({
      lucideArrowUpDown,
      lucideCar,
      lucideChevronLeft,
      lucideChevronRight,
      lucideChevronsLeft,
      lucideChevronsRight,
      lucideCircleCheck,
      lucideCirclePause,
      lucideCircleX,
      lucideEllipsisVertical,
      lucidePencil,
      lucideShield,
      lucideTrash2,
      lucideUserCheck,
      lucideUserMinus,
    }),
  ],
  templateUrl: './dashboard-component.html',
  styleUrl: './dashboard-component.css',
})
export class DashboardComponents {
  /** Page courante renvoyée par GraphQL (mode serveur). */
  readonly page = input<UserPage | null>(null);
  readonly saving = input<boolean>(false);
  readonly loading = input<boolean>(false);

  /** Événements vers le parent (DashboardPage). */
  readonly editUser = output<User>();
  readonly suspendUser = output<User>();
  readonly reactivateUser = output<User>();
  readonly deleteUser = output<User>();
  readonly createUser=output<User>()

  /** Pagination remontée au parent → déclenche la requête GraphQL. */
  readonly paginationChange = output<{ pageIndex: number; pageSize: number }>();

  readonly pageSizes = [5, 10, 20, 50];
  readonly menu = signal<RowMenu | null>(null);
  readonly pending = signal<PendingAction | null>(null);

  private readonly _sorting = signal<SortingState>([]);
  private readonly _columnVisibility = signal<VisibilityState>({});
  private readonly _pagination = signal<PaginationState>({ pageIndex: 0, pageSize: 10 });

  constructor() {
    if (typeof window !== 'undefined') {
      const close = () => this.closeMenu();
      window.addEventListener('scroll', close, true);
      window.addEventListener('resize', close);
      inject(DestroyRef).onDestroy(() => {
        window.removeEventListener('scroll', close, true);
        window.removeEventListener('resize', close);
      });
    }

    // Remonte les changements de pagination au parent (une seule requête par clic)
    effect(() => {
      const p = this._pagination();
      untracked(() => this.paginationChange.emit({ pageIndex: p.pageIndex, pageSize: p.pageSize }));
    });
  }

  readonly columns: ColumnDef<User>[] = [
    { id: 'name', accessorKey: 'name', header: 'Nom', enableHiding: false },
    { id: 'email', accessorKey: 'email', header: 'E-mail' },
    {
      id: 'phone',
      accessorKey: 'phone',
      header: 'Téléphone',
      enableSorting: false,
      cell: (info) => info.getValue<string | null>() ?? '—',
    },
    { id: 'createdAt', accessorKey: 'createdAt', header: 'Date de création' },
    { id: 'role', accessorKey: 'role', header: 'Rôle' },
    { id: 'status', accessorKey: 'status', header: 'Statut' },
    { id: 'actions', header: '', enableSorting: false, enableHiding: false },
  ];

  /**
   * TanStack en mode serveur :
   * - manualPagination : la pagination est déléguée au parent → GraphQL
   * - manualFiltering  : les filtres sont délégués au parent → GraphQL
   * - getSortedRowModel : tri LOCAL sur la page courante (le backend ne trie pas)
   */
  readonly table = createAngularTable<User>(() => ({
    data: this.page()?.content ?? [],
    columns: this.columns,
    getRowId: (row) => row.id,
    manualPagination: true,
    manualFiltering: true,
    rowCount: this.page()?.totalElements ?? 0,
    state: {
      sorting: this._sorting(),
      columnVisibility: this._columnVisibility(),
      pagination: this._pagination(),
    },
    onSortingChange: (u) => this._sorting.set(typeof u === 'function' ? u(this._sorting()) : u),
    onColumnVisibilityChange: (u) =>
      this._columnVisibility.set(typeof u === 'function' ? u(this._columnVisibility()) : u),
    onPaginationChange: (u) =>
      this._pagination.set(typeof u === 'function' ? u(this._pagination()) : u),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  }));

  // ---------- API impérative pour DashboardPage ----------

  hideableColumns(): Column<User, unknown>[] {
    return this.table.getAllLeafColumns().filter((c) => c.getCanHide());
  }

  /** Reset complet : page 0 + tri + colonnes. */
  reset(): void {
    this.table.resetSorting();
    this.table.setPageIndex(0);
  }

  resetPage(): void {
    this.table.setPageIndex(0);
  }

  setPageSize(value: string): void {
    this.table.setPageSize(Number(value));
  }

  // ---------- Menu ⋮ ----------

  openMenu(event: MouseEvent, user: User): void {
    event.stopPropagation();
    if (this.menu()?.user.id === user.id) {
      this.closeMenu();
      return;
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const estimatedMenuHeight = 190;
    const openUp = rect.bottom + estimatedMenuHeight > window.innerHeight;
    this.menu.set({
      user,
      top: openUp ? null : rect.bottom + 6,
      bottom: openUp ? window.innerHeight - rect.top + 6 : null,
      right: Math.max(8, window.innerWidth - rect.right),
    });
  }

  closeMenu(): void {
    if (this.menu()) this.menu.set(null);
  }

  canEdit(u: User): boolean {
    return u.status !== 'SUPPRIME';
  }
  canSuspend(u: User): boolean {
    return u.status === 'ACTIF';
  }
  canReactivate(u: User): boolean {
    return u.status === 'SUSPENDU';
  }
  canDelete(u: User): boolean {
    return u.status !== 'SUPPRIME';
  }

  onEdit(user: User): void {
    this.closeMenu();
    this.editUser.emit(user);
  }
  onReactivate(user: User): void {
    this.closeMenu();
    this.reactivateUser.emit(user);
  }

  prepareAction(type: PendingAction['type'], user: User): void {
    this.pending.set({ type, user });
    queueMicrotask(() => this.closeMenu());
  }

  cancelConfirm(ctx: { close: () => void }): void {
    ctx.close();
  }

  confirm(ctx: { close: () => void }): void {
    const action = this.pending();
    if (!action) return;
    ctx.close();
    if (action.type === 'delete') this.deleteUser.emit(action.user);
    else this.suspendUser.emit(action.user);
  }

  // ---------- Affichage ----------

  initials(name: string): string {
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('');
  }
  roleLabel(r: Role): string {
    return r === 'CONDUCTEUR' ? 'Conducteur' : 'Administrateur';
  }
  statusLabel(s: AccountStatus): string {
    return { ACTIF: 'Actif', SUSPENDU: 'Suspendu', SUPPRIME: 'Supprimé' }[s];
  }
  statusIcon(s: AccountStatus): string {
    return { ACTIF: 'lucideCircleCheck', SUSPENDU: 'lucideCirclePause', SUPPRIME: 'lucideCircleX' }[
      s
    ];
  }
  statusIconClass(s: AccountStatus): string {
    return { ACTIF: 'text-green-600', SUSPENDU: 'text-amber-500', SUPPRIME: 'text-red-500' }[s];
  }
}
