import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideCheck, lucidePencil, lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import {
  ROAD_TYPE_LABELS,
  RoadType,
  formatLocalDateTime,
} from '../../../../shared/models/speed-limit-provenance';
import { RoadDefaultLimit, UpdateDefaultLimitInput } from '../../models/road.models';
import { MAX_SPEED_LIMIT_KMH, MIN_SPEED_LIMIT_KMH } from '../../utils/import-parser.util';

@Component({
  selector: 'app-default-limits-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon, HlmButton, HlmInput, HlmTableImports, ConfirmDialogComponent],
  providers: [provideIcons({ lucideCheck, lucidePencil, lucideX })],
  template: `
    <div class="space-y-4">
      <div>
        <h2 class="text-base font-semibold">Limites de vitesse par défaut</h2>
        <p class="text-xs text-muted-foreground">
          Valeurs appliquées lorsqu’aucune limite administrateur ni OpenStreetMap n’est disponible
          (provenance Défaut, fiabilité faible). Modifier une valeur met immédiatement à jour les
          tronçons concernés sur la carte.
        </p>
      </div>

      <div class="overflow-hidden rounded-xl border bg-card">
        <div hlmTableContainer>
          <table hlmTable>
            <thead hlmTHead>
              <tr hlmTr>
                <th hlmTh>Type de route</th>
                <th hlmTh>Limite par défaut</th>
                <th hlmTh>Modifiée par</th>
                <th hlmTh>Dernière mise à jour</th>
                <th hlmTh class="text-right">Action</th>
              </tr>
            </thead>
            <tbody hlmTBody>
              @for (item of limits(); track item.roadType) {
                <tr hlmTr>
                  <td hlmTd class="font-medium">{{ roadTypeLabels[item.roadType] }}</td>
                  <td hlmTd>
                    @if (editingType() === item.roadType) {
                      <div class="flex items-center gap-2">
                        <input
                          hlmInput
                          type="number"
                          class="h-8 w-24"
                          [min]="minLimit"
                          [max]="maxLimit"
                          step="1"
                          [value]="draftLimit()"
                          (input)="draftLimit.set($any($event.target).value)"
                          [attr.aria-label]="'Limite par défaut pour ' + roadTypeLabels[item.roadType]"
                        />
                        <span class="text-xs text-muted-foreground">km/h</span>
                      </div>
                      @if (validationError()) {
                        <p class="mt-1 text-xs text-destructive" role="alert">
                          {{ validationError() }}
                        </p>
                      }
                    } @else {
                      <span class="font-semibold">{{ item.limitKmh }} km/h</span>
                    }
                  </td>
                  <td hlmTd class="text-muted-foreground">{{ item.updatedBy }}</td>
                  <td hlmTd class="text-xs text-muted-foreground">
                    {{ formatDate(item.updatedAt) }}
                  </td>
                  <td hlmTd class="text-right">
                    @if (editingType() === item.roadType) {
                      <div class="inline-flex items-center gap-1.5">
                        <button
                          hlmBtn
                          type="button"
                          size="sm"
                          class="h-8 gap-1 px-2.5 text-xs"
                          [disabled]="saving()"
                          (click)="requestSave(item.roadType)"
                        >
                          <ng-icon name="lucideCheck" class="size-3.5" />
                          <span>Valider</span>
                        </button>
                        <button
                          hlmBtn
                          type="button"
                          variant="ghost"
                          size="icon"
                          class="size-8"
                          aria-label="Annuler la modification"
                          [disabled]="saving()"
                          (click)="cancelEdit()"
                        >
                          <ng-icon name="lucideX" class="size-4" />
                        </button>
                      </div>
                    } @else {
                      <button
                        hlmBtn
                        type="button"
                        variant="outline"
                        size="sm"
                        class="h-8 gap-1.5 text-xs"
                        (click)="startEdit(item)"
                      >
                        <ng-icon name="lucidePencil" class="size-3.5" />
                        <span>Modifier</span>
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <app-confirm-dialog
        [open]="pendingUpdate() !== null"
        title="Modifier la limite par défaut ?"
        [description]="confirmDescription()"
        confirmLabel="Confirmer"
        [busy]="saving()"
        (confirmed)="confirmSave()"
        (cancelled)="pendingUpdate.set(null)"
      />
    </div>
  `,
})
export class DefaultLimitsTableComponent {
  readonly limits = input<readonly RoadDefaultLimit[]>([]);
  readonly saving = input(false);

  readonly updateDefault = output<UpdateDefaultLimitInput>();

  protected readonly roadTypeLabels = ROAD_TYPE_LABELS;
  protected readonly minLimit = MIN_SPEED_LIMIT_KMH;
  protected readonly maxLimit = MAX_SPEED_LIMIT_KMH;

  protected readonly editingType = signal<RoadType | null>(null);
  protected readonly draftLimit = signal('');
  protected readonly validationError = signal<string | null>(null);
  protected readonly pendingUpdate = signal<UpdateDefaultLimitInput | null>(null);

  protected readonly confirmDescription = computed(() => {
    const pending = this.pendingUpdate();
    if (!pending) return '';
    return `La limite par défaut pour « ${ROAD_TYPE_LABELS[pending.roadType]} » passera à ${pending.limitKmh} km/h. Tous les tronçons de ce type sans limite admin ni OSM utiliseront cette nouvelle valeur.`;
  });

  protected formatDate(isoUtc: string): string {
    return formatLocalDateTime(isoUtc);
  }

  protected startEdit(item: RoadDefaultLimit): void {
    this.editingType.set(item.roadType);
    this.draftLimit.set(String(item.limitKmh));
    this.validationError.set(null);
  }

  protected cancelEdit(): void {
    this.editingType.set(null);
    this.draftLimit.set('');
    this.validationError.set(null);
  }

  protected requestSave(roadType: RoadType): void {
    const parsed = Number(this.draftLimit());
    if (
      !this.draftLimit().trim() ||
      !Number.isInteger(parsed) ||
      parsed < MIN_SPEED_LIMIT_KMH ||
      parsed > MAX_SPEED_LIMIT_KMH
    ) {
      this.validationError.set(
        `Entier requis entre ${MIN_SPEED_LIMIT_KMH} et ${MAX_SPEED_LIMIT_KMH} km/h.`,
      );
      return;
    }

    this.validationError.set(null);
    this.pendingUpdate.set({ roadType, limitKmh: parsed });
  }

  protected confirmSave(): void {
    const pending = this.pendingUpdate();
    if (!pending) return;
    this.updateDefault.emit(pending);
    this.pendingUpdate.set(null);
    this.cancelEdit();
  }
}
