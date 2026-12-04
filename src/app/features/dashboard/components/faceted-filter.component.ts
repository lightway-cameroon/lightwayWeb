import { Component, computed, input, model } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCar,
  lucideCheck,
  lucideCircleCheck,
  lucideCirclePause,
  lucideCircleX,
  lucideListFilter,
  lucideShield,
} from '@ng-icons/lucide';
import { HlmButtonImports } from '@spartan-ng/helm/button';
import { HlmCommandImports } from '@spartan-ng/helm/command';
import { HlmPopoverImports } from '@spartan-ng/helm/popover';

export interface FilterOption {
  value: string;
  label: string;
  icon?: string;
  iconClass?: string;
}

@Component({
  selector: 'app-faceted-filter',
  imports: [HlmPopoverImports, HlmCommandImports, HlmButtonImports, NgIcon],
  providers: [
    provideIcons({
      lucideCar,
      lucideCheck,
      lucideCircleCheck,
      lucideCirclePause,
      lucideCircleX,
      lucideListFilter,
      lucideShield,
    }),
  ],
  template: `
    <hlm-popover sideOffset="5" align="start">
      <button
        hlmPopoverTrigger
        hlmBtn
        variant="outline"
        size="sm"
        class="h-9 gap-2 rounded-lg px-3 shadow-2xs"
      >
        <ng-icon name="lucideListFilter" class="size-4 text-muted-foreground" />
        <span>{{ title() }}</span>

        @if (selectedOptions().length) {
          <span class="mx-1 h-4 w-px bg-border"></span>

          @if (selectedOptions().length > 3) {
            <span
              class="inline-flex items-center rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground"
            >
              {{ selectedOptions().length }} sélectionnés
            </span>
          } @else {
            <div class="flex items-center gap-1">
              @for (o of selectedOptions(); track o.value) {
                <span
                  class="inline-flex items-center rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground"
                >
                  {{ o.label }}
                </span>
              }
            </div>
          }
        }
      </button>

      <hlm-popover-content class="w-60 rounded-lg p-0 shadow-lg" *hlmPopoverPortal="let ctx">
        <hlm-command>
          <hlm-command-input [placeholder]="title()" />
          <hlm-command-list>
            <div *hlmCommandEmptyState hlmCommandEmpty>Aucun résultat.</div>

            <hlm-command-group>
              @for (o of options(); track o.value) {
                <button hlm-command-item [value]="o.label" (selected)="toggle(o.value)">
                  <span
                    class="flex size-4 shrink-0 items-center justify-center rounded-sm border"
                    [class]="
                      isSelected(o.value)
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-input'
                    "
                  >
                    @if (isSelected(o.value)) {
                      <ng-icon name="lucideCheck" class="size-3" />
                    }
                  </span>
                  @if (o.icon) {
                    <ng-icon
                      [name]="o.icon"
                      class="size-4 shrink-0"
                      [class]="o.iconClass ?? 'text-muted-foreground'"
                    />
                  }
                  <span>{{ o.label }}</span>
                </button>
              }
            </hlm-command-group>

            @if (selected().length) {
              <hlm-command-separator />
              <hlm-command-group>
                <button
                  hlm-command-item
                  value="Effacer le filtre"
                  class="justify-center font-medium"
                  (selected)="clear()"
                >
                  Effacer le filtre
                </button>
              </hlm-command-group>
            }
          </hlm-command-list>
        </hlm-command>
      </hlm-popover-content>
    </hlm-popover>
  `,
})
export class FacetedFilterComponent {
  readonly title = input.required<string>();
  readonly options = input.required<FilterOption[]>();
  readonly selected = model<string[]>([]);

  protected readonly selectedOptions = computed(() =>
    this.options().filter((o) => this.selected().includes(o.value)),
  );

  protected isSelected(value: string) {
    return this.selected().includes(value);
  }

  protected toggle(value: string) {
    const current = this.selected();
    this.selected.set(
      current.includes(value) ? current.filter((v) => v !== value) : [...current, value],
    );
  }

  protected clear() {
    this.selected.set([]);
  }
}
