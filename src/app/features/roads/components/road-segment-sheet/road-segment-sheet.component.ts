import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideArrowRight,
  lucideArrowRightLeft,
  lucideBan,
  lucideInfo,
  lucideSave,
  lucideX,
} from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ProvenanceBadgeComponent } from '../../../../shared/components/provenance-badge/provenance-badge.component';
import {
  RELIABILITY_LABELS,
  ROAD_TYPE_LABELS,
  formatLocalDateTime,
  formatSpeedLimit,
} from '../../../../shared/models/speed-limit-provenance';
import {
  DisableSpeedLimitInput,
  RoadSegment,
  SetSpeedLimitInput,
} from '../../models/road.models';
import { MAX_SPEED_LIMIT_KMH, MIN_SPEED_LIMIT_KMH } from '../../utils/import-parser.util';

type PendingAction = 'save' | 'disable' | null;

@Component({
  selector: 'app-road-segment-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgIcon,
    HlmButton,
    HlmInput,
    ProvenanceBadgeComponent,
    ConfirmDialogComponent,
  ],
  providers: [
    provideIcons({
      lucideArrowRight,
      lucideArrowRightLeft,
      lucideBan,
      lucideInfo,
      lucideSave,
      lucideX,
    }),
  ],
  template: `
    @if (segment(); as seg) {
      <aside
        class="flex flex-col rounded-xl border bg-card text-card-foreground shadow-sm"
        aria-label="Fiche détaillée du tronçon"
      >
        <!-- En-tête -->
        <div class="flex items-start justify-between gap-3 border-b p-4">
          <div class="min-w-0 space-y-1.5">
            <h2 class="truncate text-base font-semibold leading-tight">
              {{ seg.name || 'Tronçon sans nom' }}
            </h2>
            <div class="flex flex-wrap items-center gap-2">
              <app-provenance-badge [source]="seg.source" [showReliability]="true" />
              <span class="text-xs text-muted-foreground">{{ seg.zoneName }}</span>
            </div>
          </div>
          <button
            hlmBtn
            type="button"
            variant="ghost"
            size="icon"
            class="size-8 shrink-0"
            aria-label="Fermer la fiche"
            (click)="closed.emit()"
          >
            <ng-icon name="lucideX" class="size-4" />
          </button>
        </div>

        <!-- Limite retenue mise en avant -->
        <div class="border-b bg-muted/30 px-4 py-3.5">
          <p class="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Limite retenue
          </p>
          <p class="mt-0.5 text-3xl font-bold tracking-tight">
            {{ formatLimit(seg.effectiveLimitKmh) }}
          </p>
        </div>

        <!-- Caractéristiques OSM (lecture seule) -->
        <div class="space-y-3 border-b p-4 text-sm">
          <dl class="grid grid-cols-2 gap-x-3 gap-y-2.5">
            <div>
              <dt class="text-xs text-muted-foreground">Type de route</dt>
              <dd class="font-medium">{{ roadTypeLabels[seg.roadType] }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Sens de circulation</dt>
              <dd class="inline-flex items-center gap-1 font-medium">
                <ng-icon
                  [name]="seg.oneWay ? 'lucideArrowRight' : 'lucideArrowRightLeft'"
                  class="size-3.5 text-muted-foreground"
                />
                <span>{{ seg.oneWay ? 'Sens unique' : 'Double sens' }}</span>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Identifiant OSM</dt>
              <dd class="font-mono text-xs">{{ seg.osmWayId }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Limite OSM</dt>
              <dd class="font-medium">{{ formatLimit(seg.osmLimitKmh) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Fiabilité</dt>
              <dd class="font-medium">{{ reliabilityLabels[seg.reliability] }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Date de chargement</dt>
              <dd class="text-xs font-medium">{{ formatDate(seg.fetchedAt) }}</dd>
            </div>
          </dl>

          @if (seg.override; as ovr) {
            <div class="rounded-lg border bg-muted/40 p-3 text-xs">
              <div class="flex items-center justify-between gap-2">
                <span class="font-semibold">
                  Ajustement admin {{ ovr.active ? '(actif)' : '(désactivé)' }}
                </span>
                <span class="font-semibold">{{ formatLimit(ovr.limitKmh) }}</span>
              </div>
              <p class="mt-1 text-muted-foreground">Motif : {{ ovr.reason }}</p>
              <p class="mt-1 text-[11px] text-muted-foreground">
                Par {{ ovr.createdBy }} · {{ formatDate(ovr.createdAt) }}
              </p>
            </div>
          } @else {
            <p class="text-xs text-muted-foreground">
              Ajustement admin : <span class="font-medium text-foreground">Aucun</span>
            </p>
          }

          <div
            class="flex items-start gap-2 rounded-lg border border-dashed bg-muted/20 p-2.5 text-xs text-muted-foreground"
          >
            <ng-icon name="lucideInfo" class="mt-0.5 size-3.5 shrink-0" />
            <span>
              La géométrie, le nom et le type de route proviennent d’OpenStreetMap et ne sont pas
              modifiables.
            </span>
          </div>
        </div>

        <!-- Formulaire AD-4 : modification manuelle -->
        <div class="space-y-3 p-4">
          <h3 class="text-sm font-semibold">
            {{ seg.override?.active ? 'Modifier l’ajustement admin' : 'Définir une limite admin' }}
          </h3>

          <div class="space-y-1.5">
            <label for="override-limit" class="block text-xs font-medium">
              Limite (km/h)
            </label>
            <input
              id="override-limit"
              hlmInput
              type="number"
              class="w-full"
              [min]="minLimit"
              [max]="maxLimit"
              step="1"
              placeholder="Ex. 50"
              [value]="limitInput()"
              (input)="limitInput.set($any($event.target).value)"
            />
          </div>

          <div class="space-y-1.5">
            <label for="override-reason" class="block text-xs font-medium">
              Motif (obligatoire)
            </label>
            <textarea
              id="override-reason"
              rows="3"
              class="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="Ex. Travaux, école à proximité, panneau vérifié terrain…"
              [value]="reasonInput()"
              (input)="reasonInput.set($any($event.target).value)"
            ></textarea>
          </div>

          @if (formError()) {
            <p class="text-xs font-medium text-destructive" role="alert">{{ formError() }}</p>
          }

          <div class="flex flex-col gap-2 pt-1">
            <button
              hlmBtn
              type="button"
              class="w-full gap-2"
              [disabled]="saving()"
              (click)="requestSave()"
            >
              <ng-icon name="lucideSave" class="size-4" />
              <span>{{ seg.override?.active ? 'Mettre à jour la limite' : 'Enregistrer la limite' }}</span>
            </button>

            @if (seg.override?.active) {
              <button
                hlmBtn
                type="button"
                variant="outline"
                class="w-full gap-2 border-destructive/40 text-destructive hover:bg-destructive/10"
                [disabled]="saving()"
                (click)="requestDisable()"
              >
                <ng-icon name="lucideBan" class="size-4" />
                <span>Désactiver la limite admin</span>
              </button>
            }
          </div>
        </div>
      </aside>

      <!-- Confirmation avant envoi -->
      <app-confirm-dialog
        [open]="pendingAction() !== null"
        [title]="confirmTitle()"
        [description]="confirmDescription()"
        [confirmLabel]="pendingAction() === 'disable' ? 'Désactiver' : 'Confirmer et enregistrer'"
        [destructive]="pendingAction() === 'disable'"
        [busy]="saving()"
        (confirmed)="executeConfirmedAction()"
        (cancelled)="pendingAction.set(null)"
      />
    } @else {
      <div
        class="flex h-full min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20 p-6 text-center"
      >
        <p class="text-sm font-medium text-foreground">Aucun tronçon sélectionné</p>
        <p class="mt-1 max-w-xs text-xs text-muted-foreground">
          Cliquez sur un tronçon routier sur la carte ou depuis la liste des tronçons sans limite
          fiable pour consulter sa fiche et corriger sa limite.
        </p>
      </div>
    }
  `,
})
export class RoadSegmentSheetComponent {
  readonly segment = input<RoadSegment | null>(null);
  readonly saving = input(false);

  readonly closed = output<void>();
  readonly saveOverride = output<SetSpeedLimitInput>();
  readonly disableOverride = output<DisableSpeedLimitInput>();

  protected readonly roadTypeLabels = ROAD_TYPE_LABELS;
  protected readonly reliabilityLabels = RELIABILITY_LABELS;
  protected readonly minLimit = MIN_SPEED_LIMIT_KMH;
  protected readonly maxLimit = MAX_SPEED_LIMIT_KMH;

  protected readonly limitInput = signal('');
  protected readonly reasonInput = signal('');
  protected readonly formError = signal<string | null>(null);
  protected readonly pendingAction = signal<PendingAction>(null);

  protected readonly confirmTitle = computed(() =>
    this.pendingAction() === 'disable'
      ? 'Désactiver la limite administrateur ?'
      : 'Enregistrer la limite de vitesse ?',
  );

  protected readonly confirmDescription = computed(() => {
    const seg = this.segment();
    if (!seg) return '';
    const name = seg.name ?? `tronçon OSM ${seg.osmWayId}`;
    if (this.pendingAction() === 'disable') {
      return `La limite manuelle sur « ${name} » sera désactivée (motif : « ${this.reasonInput().trim()} »). La limite OSM ou par défaut s'appliquera de nouveau.`;
    }
    return `La limite sur « ${name} » passera à ${this.limitInput()} km/h (provenance ADMIN, fiabilité élevée) avec le motif : « ${this.reasonInput().trim()} ».`;
  });

  constructor() {
    effect(() => {
      const seg = this.segment();
      this.formError.set(null);
      this.pendingAction.set(null);
      if (!seg) {
        this.limitInput.set('');
        this.reasonInput.set('');
        return;
      }
      const initialLimit = seg.override?.active
        ? seg.override.limitKmh
        : (seg.effectiveLimitKmh ?? '');
      this.limitInput.set(initialLimit === '' ? '' : String(initialLimit));
      this.reasonInput.set(seg.override?.active ? seg.override.reason : '');
    });
  }

  protected formatLimit(value: number | null | undefined): string {
    return formatSpeedLimit(value);
  }

  protected formatDate(isoUtc: string | null | undefined): string {
    return formatLocalDateTime(isoUtc);
  }

  protected requestSave(): void {
    const rawLimit = Number(this.limitInput());
    if (
      !this.limitInput().trim() ||
      !Number.isInteger(rawLimit) ||
      rawLimit < MIN_SPEED_LIMIT_KMH ||
      rawLimit > MAX_SPEED_LIMIT_KMH
    ) {
      this.formError.set(
        `Saisissez un entier compris entre ${MIN_SPEED_LIMIT_KMH} et ${MAX_SPEED_LIMIT_KMH} km/h.`,
      );
      return;
    }

    const reason = this.reasonInput().trim();
    if (reason.length < 3) {
      this.formError.set('Le motif est obligatoire (3 caractères minimum).');
      return;
    }

    this.formError.set(null);
    this.pendingAction.set('save');
  }

  protected requestDisable(): void {
    const reason = this.reasonInput().trim();
    if (reason.length < 3) {
      this.formError.set('Indiquez le motif de la désactivation (3 caractères minimum).');
      return;
    }
    this.formError.set(null);
    this.pendingAction.set('disable');
  }

  protected executeConfirmedAction(): void {
    const seg = this.segment();
    const action = this.pendingAction();
    if (!seg || !action) return;

    if (action === 'save') {
      this.saveOverride.emit({
        segmentId: seg.id,
        limitKmh: Number(this.limitInput()),
        reason: this.reasonInput().trim(),
      });
    } else {
      this.disableOverride.emit({
        segmentId: seg.id,
        reason: this.reasonInput().trim(),
      });
    }
    this.pendingAction.set(null);
  }
}
