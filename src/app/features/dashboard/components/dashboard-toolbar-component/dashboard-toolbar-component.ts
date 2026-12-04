import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { type Column } from '@tanstack/angular-table';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideChevronDown,
  lucideRefreshCw,
  lucideSearch,
  lucideSlidersHorizontal,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmInputImports } from '@spartan-ng/helm/input';
import { FacetedFilterComponent, FilterOption } from '../faceted-filter.component';
import { User } from '../../models/user.model';

@Component({
  selector: 'app-dashboard-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block w-full' },
  imports: [NgIcon, HlmButtonImports, HlmInputImports, FacetedFilterComponent],
  providers: [
    provideIcons({
      lucideChevronDown,
      lucideRefreshCw,
      lucideSearch,
      lucideSlidersHorizontal,
    }),
  ],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-1 flex-wrap items-center gap-2.5">
        <div class="relative min-w-60 flex-1 sm:max-w-sm">
          <ng-icon
            name="lucideSearch"
            class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            #searchInput
            hlmInput
            type="search"
            placeholder="Rechercher nom, e-mail, téléphone..."
            class="h-9 w-full pr-3 pl-9"
            (input)="searchChange.emit(searchInput.value)"
          />
        </div>

        <app-faceted-filter
          title="Statut"
          [options]="statusOptions()"
          [selected]="selectedStatuses()"
          (selectedChange)="statusChange.emit($event)"
        />

        <app-faceted-filter
          title="Rôle"
          [options]="roleOptions()"
          [selected]="selectedRoles()"
          (selectedChange)="roleChange.emit($event)"
        />
      </div>

      <div class="relative flex items-center gap-2.5">
        <button
          hlmBtn
          variant="outline"
          size="sm"
          type="button"
          class="h-9 gap-1.5 px-3"
          (click)="columnsMenuOpen.update((open) => !open)"
        >
          <ng-icon name="lucideSlidersHorizontal" class="size-4 text-blue-600" />
          <span>Colonnes</span>
          <ng-icon name="lucideChevronDown" class="size-4 text-muted-foreground" />
        </button>

        @if (columnsMenuOpen()) {
          <button
            type="button"
            class="fixed inset-0 z-20 cursor-default"
            aria-label="Fermer le menu colonnes"
            (click)="columnsMenuOpen.set(false)"
          ></button>
          <div
            class="bg-popover text-popover-foreground absolute top-full right-0 z-30 mt-1.5 w-48 space-y-0.5 rounded-md border p-2 shadow-md"
          >
            @for (col of hideableColumns(); track col.id) {
              <label
                class="hover:bg-accent flex cursor-pointer items-center gap-2.5 rounded px-2.5 py-1.5 text-sm"
              >
                <input
                  type="checkbox"
                  class="size-4 accent-primary"
                  [checked]="col.getIsVisible()"
                  (change)="col.toggleVisibility()"
                />
                <span>{{ columnLabel(col) }}</span>
              </label>
            }
          </div>
        }

        <button
          hlmBtn
          variant="outline"
          size="sm"
          type="button"
          class="h-9 gap-1.5 px-3"
          [disabled]="loading()"
          (click)="onRefresh()"
        >
          <ng-icon name="lucideRefreshCw" class="size-4 text-emerald-600" />
          <span>Actualiser</span>
        </button>
      </div>
    </div>
  `,
})
export class DashboardToolbarComponent {
  readonly statusOptions = input.required<FilterOption[]>();
  readonly roleOptions = input.required<FilterOption[]>();
  readonly selectedStatuses = input.required<string[]>();
  readonly selectedRoles = input.required<string[]>();
  readonly hideableColumns = input.required<Column<User, unknown>[]>();
  readonly loading = input<boolean>(false);

  readonly searchChange = output<string>();
  readonly statusChange = output<string[]>();
  readonly roleChange = output<string[]>();
  readonly refresh = output<void>();

  protected readonly columnsMenuOpen = signal(false);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected columnLabel(col: Column<User, unknown>): string {
    return String(col.columnDef.header ?? col.id);
  }

  protected onRefresh(): void {
    const inputEl = this.searchInput()?.nativeElement;
    if (inputEl) {
      inputEl.value = '';
    }
    this.columnsMenuOpen.set(false);
    this.refresh.emit();
  }
}
