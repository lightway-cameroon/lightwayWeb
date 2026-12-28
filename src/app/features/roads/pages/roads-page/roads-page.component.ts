import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { finalize } from 'rxjs';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideAlertTriangle,
  lucideGauge,
  lucideMap,
  lucideUpload,
} from '@ng-icons/lucide';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmToasterImports } from '@spartan-ng/helm/sonner';
import { userErrorMessage } from '../../../../core/errors/user-error-message';
import { MapFocusTarget } from '../../../../shared/components/leaflet-map/leaflet-map.component';
import { MAP_CONFIG } from '../../../../shared/config/map.config';
import { DefaultLimitsTableComponent } from '../../components/default-limits-table/default-limits-table.component';
import { RoadSegmentSheetComponent } from '../../components/road-segment-sheet/road-segment-sheet.component';
import { RoadsMapPanelComponent } from '../../components/roads-map-panel/roads-map-panel.component';
import { SpeedLimitImportComponent } from '../../components/speed-limit-import/speed-limit-import.component';
import { UnreliableSegmentsTableComponent } from '../../components/unreliable-segments-table/unreliable-segments-table.component';
import {
  BoundingBox,
  DisableSpeedLimitInput,
  ImportSpeedLimitsResult,
  RoadDefaultLimit,
  RoadFilters,
  RoadSegment,
  RoadSegmentPage,
  SetSpeedLimitInput,
  UpdateDefaultLimitInput,
} from '../../models/road.models';
import { RoadsApiService } from '../../services/roads-api.service';

type RoadsTab = 'map' | 'unreliable' | 'defaults' | 'import';

const UNRELIABLE_PAGE_SIZE = 8;

@Component({
  selector: 'app-roads-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgIcon,
    HlmToasterImports,
    RoadsMapPanelComponent,
    RoadSegmentSheetComponent,
    UnreliableSegmentsTableComponent,
    DefaultLimitsTableComponent,
    SpeedLimitImportComponent,
  ],
  providers: [provideIcons({ lucideMap, lucideAlertTriangle, lucideGauge, lucideUpload })],
  template: `
    <div class="flex flex-col gap-5 p-2 sm:p-4">
      <hlm-toaster />

      <!-- En-tête -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="text-2xl font-bold tracking-tight">Routes et limites de vitesse</h1>
            @if (api.isMockMode) {
              <span
                class="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300"
              >
                Données simulées
              </span>
            }
          </div>
          <p class="text-sm text-muted-foreground">
            Consultez les tronçons enregistrés, corrigez les limites de vitesse, ajustez les
            valeurs par défaut et importez des fichiers GeoJSON ou CSV.
          </p>
        </div>
      </div>

      <!-- Indicateurs synthèse -->
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="rounded-xl border bg-card p-3.5">
          <p class="text-xs text-muted-foreground">Tronçons visibles</p>
          <p class="mt-1 text-2xl font-bold">{{ visibleSegments().length }}</p>
        </div>
        <div class="rounded-xl border bg-card p-3.5">
          <p class="text-xs text-blue-700 dark:text-blue-300">Limites Admin</p>
          <p class="mt-1 text-2xl font-bold">{{ visibleCounts().admin }}</p>
        </div>
        <div class="rounded-xl border bg-card p-3.5">
          <p class="text-xs text-green-700 dark:text-green-300">Limites OSM</p>
          <p class="mt-1 text-2xl font-bold">{{ visibleCounts().osm }}</p>
        </div>
        <div class="rounded-xl border bg-card p-3.5">
          <p class="text-xs text-orange-700 dark:text-orange-300">Sans limite fiable (total)</p>
          <p class="mt-1 text-2xl font-bold">{{ unreliablePage().totalElements }}</p>
        </div>
      </div>

      <!-- Navigation par onglets -->
      <div
        class="flex flex-wrap gap-1 rounded-xl border bg-muted/40 p-1"
        role="tablist"
        aria-label="Sections routes et limites de vitesse"
      >
        <button
          type="button"
          role="tab"
          class="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors"
          [class]="activeTab() === 'map' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'"
          [attr.aria-selected]="activeTab() === 'map'"
          (click)="switchTab('map')"
        >
          <ng-icon name="lucideMap" class="size-4" />
          <span>Carte des routes</span>
        </button>

        <button
          type="button"
          role="tab"
          class="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors"
          [class]="activeTab() === 'unreliable' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'"
          [attr.aria-selected]="activeTab() === 'unreliable'"
          (click)="switchTab('unreliable')"
        >
          <ng-icon name="lucideAlertTriangle" class="size-4" />
          <span>Sans limite fiable</span>
          <span
            class="rounded-full bg-orange-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-orange-700 dark:text-orange-300"
          >
            {{ unreliablePage().totalElements }}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          class="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors"
          [class]="activeTab() === 'defaults' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'"
          [attr.aria-selected]="activeTab() === 'defaults'"
          (click)="switchTab('defaults')"
        >
          <ng-icon name="lucideGauge" class="size-4" />
          <span>Limites par défaut</span>
        </button>

        <button
          type="button"
          role="tab"
          class="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors"
          [class]="activeTab() === 'import' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'"
          [attr.aria-selected]="activeTab() === 'import'"
          (click)="switchTab('import')"
        >
          <ng-icon name="lucideUpload" class="size-4" />
          <span>Import</span>
        </button>
      </div>

      <!-- Contenu selon l'onglet actif -->
      @switch (activeTab()) {
        @case ('map') {
          <div class="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
            <app-roads-map-panel
              [segments]="visibleSegments()"
              [selectedSegmentId]="selectedSegment()?.id ?? null"
              [filters]="filters()"
              [externalFocus]="mapFocus()"
              (viewportChange)="onViewportChange($event)"
              (filtersChange)="onFiltersChange($event)"
              (segmentSelected)="selectSegment($event)"
            />

            <app-road-segment-sheet
              [segment]="selectedSegment()"
              [saving]="savingOverride()"
              (closed)="selectedSegment.set(null)"
              (saveOverride)="onSaveOverride($event)"
              (disableOverride)="onDisableOverride($event)"
            />
          </div>
        }

        @case ('unreliable') {
          <app-unreliable-segments-table
            [page]="unreliablePage()"
            [loading]="loadingUnreliable()"
            (pageChange)="loadUnreliable($event)"
            (segmentSelected)="focusSegmentOnMap($event)"
          />
        }

        @case ('defaults') {
          <app-default-limits-table
            [limits]="defaultLimits()"
            [saving]="savingDefault()"
            (updateDefault)="onUpdateDefault($event)"
          />
        }

        @case ('import') {
          <app-speed-limit-import
            [uploading]="importing()"
            [progress]="importProgress()"
            [result]="importResult()"
            (importRequested)="onImportFile($event)"
          />
        }
      }
    </div>
  `,
})
export class RoadsPageComponent implements OnInit {
  protected readonly api = inject(RoadsApiService);
  private readonly mapConfig = inject(MAP_CONFIG);

  protected readonly activeTab = signal<RoadsTab>('map');
  protected readonly filters = signal<RoadFilters>({ roadTypes: [], sources: [] });
  protected readonly visibleSegments = signal<readonly RoadSegment[]>([]);
  protected readonly selectedSegment = signal<RoadSegment | null>(null);
  protected readonly mapFocus = signal<MapFocusTarget | null>(null);

  protected readonly unreliablePage = signal<RoadSegmentPage>({
    content: [],
    page: 0,
    size: UNRELIABLE_PAGE_SIZE,
    totalElements: 0,
    totalPages: 1,
  });
  protected readonly defaultLimits = signal<readonly RoadDefaultLimit[]>([]);

  protected readonly loadingUnreliable = signal(false);
  protected readonly savingOverride = signal(false);
  protected readonly savingDefault = signal(false);
  protected readonly importing = signal(false);
  protected readonly importProgress = signal(0);
  protected readonly importResult = signal<ImportSpeedLimitsResult | null>(null);

  protected readonly visibleCounts = computed(() => {
    let admin = 0;
    let osm = 0;
    for (const seg of this.visibleSegments()) {
      if (seg.source === 'ADMIN') admin++;
      if (seg.source === 'OSM') osm++;
    }
    return { admin, osm };
  });

  private currentBbox: BoundingBox | null = null;
  private currentZoom = this.mapConfig.defaultZoom;
  private focusNonce = 0;

  ngOnInit(): void {
    this.loadUnreliable(0);
    this.loadDefaults();
  }

  protected switchTab(tab: RoadsTab): void {
    this.activeTab.set(tab);
    if (tab === 'unreliable') {
      this.loadUnreliable(this.unreliablePage().page);
    } else if (tab === 'defaults') {
      this.loadDefaults();
    }
  }

  protected onViewportChange(event: { bbox: BoundingBox; zoom: number }): void {
    this.currentBbox = event.bbox;
    this.currentZoom = event.zoom;
    this.reloadVisibleSegments();
  }

  protected onFiltersChange(filters: RoadFilters): void {
    this.filters.set(filters);
    this.reloadVisibleSegments();
  }

  protected selectSegment(seg: RoadSegment): void {
    this.selectedSegment.set(seg);
    this.api.getSegmentById(seg.id).subscribe({
      next: (fresh) => {
        if (fresh) {
          this.selectedSegment.set(fresh);
        }
      },
      error: (err: unknown) => {
        toast.error(userErrorMessage(err));
      },
    });
  }

  protected focusSegmentOnMap(seg: RoadSegment): void {
    this.selectedSegment.set(seg);
    this.activeTab.set('map');

    const lats = seg.geometry.map((p) => p.latitude);
    const lngs = seg.geometry.map((p) => p.longitude);
    const bounds: readonly [readonly [number, number], readonly [number, number]] = [
      [Math.min(...lats), Math.min(...lngs)],
      [Math.max(...lats), Math.max(...lngs)],
    ];

    this.mapFocus.set({
      bounds,
      zoom: Math.max(this.mapConfig.minRoadLoadZoom + 2, 16),
      nonce: ++this.focusNonce,
    });
  }

  protected onSaveOverride(input: SetSpeedLimitInput): void {
    this.savingOverride.set(true);
    this.api
      .setSpeedLimit(input)
      .pipe(finalize(() => this.savingOverride.set(false)))
      .subscribe({
        next: (updated) => {
          this.selectedSegment.set(updated);
          this.reloadVisibleSegments();
          this.loadUnreliable(this.unreliablePage().page);
          toast.success(`Limite enregistrée à ${updated.effectiveLimitKmh} km/h (ADMIN).`);
        },
        error: (err: unknown) => {
          toast.error(userErrorMessage(err));
        },
      });
  }

  protected onDisableOverride(input: DisableSpeedLimitInput): void {
    this.savingOverride.set(true);
    this.api
      .disableSpeedLimit(input)
      .pipe(finalize(() => this.savingOverride.set(false)))
      .subscribe({
        next: (updated) => {
          this.selectedSegment.set(updated);
          this.reloadVisibleSegments();
          this.loadUnreliable(this.unreliablePage().page);
          toast.success('Limite administrateur désactivée.');
        },
        error: (err: unknown) => {
          toast.error(userErrorMessage(err));
        },
      });
  }

  protected onUpdateDefault(input: UpdateDefaultLimitInput): void {
    this.savingDefault.set(true);
    this.api
      .setDefaultLimit(input)
      .pipe(finalize(() => this.savingDefault.set(false)))
      .subscribe({
        next: () => {
          this.loadDefaults();
          this.reloadVisibleSegments();
          this.loadUnreliable(this.unreliablePage().page);
          const selected = this.selectedSegment();
          if (selected) {
            this.selectSegment(selected);
          }
          toast.success(`Limite par défaut mise à jour (${input.limitKmh} km/h).`);
        },
        error: (err: unknown) => {
          toast.error(userErrorMessage(err));
        },
      });
  }

  protected onImportFile(file: File): void {
    this.importing.set(true);
    this.importProgress.set(0);
    this.importResult.set(null);

    this.api
      .importSpeedLimits(file, (percent) => this.importProgress.set(percent))
      .pipe(finalize(() => this.importing.set(false)))
      .subscribe({
        next: (report) => {
          this.importResult.set(report);
          this.reloadVisibleSegments();
          this.loadUnreliable(0);
          const selected = this.selectedSegment();
          if (selected) {
            this.selectSegment(selected);
          }
          if (report.rejected === 0) {
            toast.success(`${report.applied} limite(s) importée(s) avec succès.`);
          } else {
            toast.warning(
              `Import terminé : ${report.applied} appliquée(s), ${report.rejected} rejetée(s).`,
            );
          }
        },
        error: (err: unknown) => {
          toast.error(userErrorMessage(err));
        },
      });
  }

  protected loadUnreliable(page: number): void {
    this.loadingUnreliable.set(true);
    this.api
      .getUnreliableSegments(page, UNRELIABLE_PAGE_SIZE)
      .pipe(finalize(() => this.loadingUnreliable.set(false)))
      .subscribe({
        next: (res) => this.unreliablePage.set(res),
        error: (err: unknown) => toast.error(userErrorMessage(err)),
      });
  }

  private loadDefaults(): void {
    this.api.getDefaultLimits().subscribe({
      next: (list) => this.defaultLimits.set(list),
      error: (err: unknown) => toast.error(userErrorMessage(err)),
    });
  }

  private reloadVisibleSegments(): void {
    if (!this.currentBbox || this.currentZoom < this.mapConfig.minRoadLoadZoom) {
      this.visibleSegments.set([]);
      return;
    }

    this.api.getSegmentsInBbox(this.currentBbox, this.filters()).subscribe({
      next: (list) => this.visibleSegments.set(list),
      error: (err: unknown) => toast.error(userErrorMessage(err)),
    });
  }
}
