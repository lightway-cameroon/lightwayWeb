import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronLeft, lucideChevronRight, lucideCrosshair } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { ProvenanceBadgeComponent } from '../../../../shared/components/provenance-badge/provenance-badge.component';
import {
  ROAD_TYPE_LABELS,
  formatSpeedLimit,
} from '../../../../shared/models/speed-limit-provenance';
import { RoadSegment, RoadSegmentPage } from '../../models/road.models';

@Component({
  selector: 'app-unreliable-segments-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon, HlmButton, HlmTableImports, ProvenanceBadgeComponent],
  providers: [provideIcons({ lucideChevronLeft, lucideChevronRight, lucideCrosshair })],
  template: `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold">Tronçons sans limite fiable</h2>
          <p class="text-xs text-muted-foreground">
            Tronçons de provenance Défaut (LOW) ou Inconnue (NONE). Cliquez sur une ligne pour
            centrer la carte et ouvrir la fiche de correction.
          </p>
        </div>
        <span class="rounded-full bg-muted px-3 py-1 text-xs font-medium">
          {{ page().totalElements }} tronçon{{ page().totalElements > 1 ? 's' : '' }} à vérifier
        </span>
      </div>

      <div class="overflow-hidden rounded-xl border bg-card">
        <div hlmTableContainer>
          <table hlmTable>
            <thead hlmTHead>
              <tr hlmTr>
                <th hlmTh>Tronçon</th>
                <th hlmTh>Zone</th>
                <th hlmTh>Type</th>
                <th hlmTh>ID OSM</th>
                <th hlmTh>Limite actuelle</th>
                <th hlmTh>Provenance</th>
                <th hlmTh class="text-right">Action</th>
              </tr>
            </thead>
            <tbody hlmTBody>
              @if (loading()) {
                <tr hlmTr>
                  <td hlmTd colspan="7" class="py-10 text-center text-sm text-muted-foreground">
                    Chargement des tronçons…
                  </td>
                </tr>
              } @else if (page().content.length === 0) {
                <tr hlmTr>
                  <td hlmTd colspan="7" class="py-10 text-center text-sm text-muted-foreground">
                    Tous les tronçons enregistrés disposent d’une limite fiable (Admin ou OSM).
                  </td>
                </tr>
              } @else {
                @for (seg of page().content; track seg.id) {
                  <tr
                    hlmTr
                    class="cursor-pointer transition-colors hover:bg-muted/50"
                    (click)="segmentSelected.emit(seg)"
                  >
                    <td hlmTd class="font-medium">{{ seg.name || 'Tronçon sans nom' }}</td>
                    <td hlmTd class="text-muted-foreground">{{ seg.zoneName }}</td>
                    <td hlmTd>{{ roadTypeLabels[seg.roadType] }}</td>
                    <td hlmTd class="font-mono text-xs text-muted-foreground">{{ seg.osmWayId }}</td>
                    <td hlmTd class="font-medium">{{ formatLimit(seg.effectiveLimitKmh) }}</td>
                    <td hlmTd>
                      <app-provenance-badge [source]="seg.source" [showReliability]="true" />
                    </td>
                    <td hlmTd class="text-right">
                      <button
                        hlmBtn
                        type="button"
                        variant="outline"
                        size="sm"
                        class="h-8 gap-1.5 text-xs"
                        (click)="$event.stopPropagation(); segmentSelected.emit(seg)"
                      >
                        <ng-icon name="lucideCrosshair" class="size-3.5" />
                        <span>Corriger</span>
                      </button>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Pagination -->
      <div class="flex items-center justify-between gap-3 text-sm">
        <span class="text-xs text-muted-foreground">
          Page {{ page().page + 1 }} sur {{ page().totalPages }}
        </span>
        <div class="flex items-center gap-2">
          <button
            hlmBtn
            type="button"
            variant="outline"
            size="sm"
            class="gap-1"
            [disabled]="page().page <= 0 || loading()"
            (click)="pageChange.emit(page().page - 1)"
          >
            <ng-icon name="lucideChevronLeft" class="size-4" />
            <span>Précédent</span>
          </button>
          <button
            hlmBtn
            type="button"
            variant="outline"
            size="sm"
            class="gap-1"
            [disabled]="page().page >= page().totalPages - 1 || loading()"
            (click)="pageChange.emit(page().page + 1)"
          >
            <span>Suivant</span>
            <ng-icon name="lucideChevronRight" class="size-4" />
          </button>
        </div>
      </div>
    </div>
  `,
})
export class UnreliableSegmentsTableComponent {
  readonly page = input.required<RoadSegmentPage>();
  readonly loading = input(false);

  readonly pageChange = output<number>();
  readonly segmentSelected = output<RoadSegment>();

  protected readonly roadTypeLabels = ROAD_TYPE_LABELS;

  protected formatLimit(value: number | null | undefined): string {
    return formatSpeedLimit(value);
  }
}
