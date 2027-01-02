import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import * as L from 'leaflet';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideFilterX,
  lucideMapPin,
  lucideZoomIn,
} from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import {
  LeafletMapComponent,
  MapBoundsEvent,
  MapFocusTarget,
} from '../../../../shared/components/leaflet-map/leaflet-map.component';
import {
  CAMEROON_MAP_PRESETS,
  MAP_CONFIG,
  MapPresetLocation,
} from '../../../../shared/config/map.config';
import {
  ALL_LIMIT_SOURCES,
  ALL_ROAD_TYPES,
  LimitSource,
  PROVENANCE_STYLES,
  ROAD_TYPE_LABELS,
  RoadType,
  formatSpeedLimit,
} from '../../../../shared/models/speed-limit-provenance';
import { BoundingBox, RoadFilters, RoadSegment } from '../../models/road.models';

@Component({
  selector: 'app-roads-map-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LeafletMapComponent, NgIcon, HlmButton],
  providers: [provideIcons({ lucideFilterX, lucideMapPin, lucideZoomIn })],
  template: `
    <div class="flex flex-col gap-3">
      <!-- Barre de filtres et raccourcis villes -->
      <div class="flex flex-col gap-3 rounded-xl border bg-card p-3.5 shadow-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="mr-1 text-xs font-medium text-muted-foreground">Provenance :</span>
            @for (src of allSources; track src) {
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors"
                [class]="isSourceActive(src) ? provenanceStyles[src].badgeBgClass + ' ' + provenanceStyles[src].badgeTextClass + ' ' + provenanceStyles[src].borderClass : 'border-border bg-background text-muted-foreground opacity-60 hover:opacity-100'"
                [attr.aria-pressed]="isSourceActive(src)"
                (click)="toggleSource(src)"
              >
                @if (provenanceStyles[src].dashArray) {
                  <span
                    class="inline-block h-0 w-3 border-t-2 border-dashed"
                    [style.border-color]="provenanceStyles[src].color"
                    aria-hidden="true"
                  ></span>
                } @else {
                  <span
                    class="inline-block size-2 rounded-full"
                    [style.background-color]="provenanceStyles[src].color"
                    aria-hidden="true"
                  ></span>
                }
                <span>{{ provenanceStyles[src].label }}</span>
              </button>
            }
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-xs font-medium text-muted-foreground">Accès rapide :</span>
            @for (preset of presets; track preset.id) {
              <button
                hlmBtn
                type="button"
                variant="outline"
                size="sm"
                class="h-7 gap-1 px-2.5 text-xs"
                (click)="jumpToPreset(preset)"
              >
                <ng-icon name="lucideMapPin" class="size-3.5" />
                <span>{{ preset.label }}</span>
              </button>
            }
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <label for="road-type-filter" class="text-xs font-medium text-muted-foreground">
              Type de route :
            </label>
            <select
              id="road-type-filter"
              class="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
              [value]="selectedRoadType()"
              (change)="onRoadTypeSelect($event)"
            >
              <option value="">Tous les types</option>
              @for (type of allRoadTypes; track type) {
                <option [value]="type">{{ roadTypeLabels[type] }}</option>
              }
            </select>

            @if (hasActiveFilters()) {
              <button
                hlmBtn
                type="button"
                variant="ghost"
                size="sm"
                class="h-8 gap-1 px-2 text-xs text-muted-foreground"
                (click)="resetFilters()"
              >
                <ng-icon name="lucideFilterX" class="size-3.5" />
                <span>Réinitialiser</span>
              </button>
            }
          </div>

          <div class="flex items-center gap-3 text-xs text-muted-foreground">
            <span>Zoom : <strong class="text-foreground">{{ currentZoom() }}</strong></span>
            <span class="h-3.5 w-px bg-border"></span>
            @if (belowMinZoom()) {
              <span class="font-medium text-amber-600 dark:text-amber-400">
                Zoom minimal : {{ minRoadLoadZoom }}
              </span>
            } @else {
              <span>
                <strong class="text-foreground">{{ segments().length }}</strong>
                tronçon{{ segments().length > 1 ? 's' : '' }} affiché{{ segments().length > 1 ? 's' : '' }}
              </span>
            }
          </div>
        </div>
      </div>

      <!-- Carte Leaflet + bandeau zoom + légende -->
      <div class="relative">
        <app-leaflet-map
          [center]="defaultCenter"
          [zoom]="defaultZoom"
          [focusTarget]="focusTarget()"
          heightClass="h-[580px]"
          ariaLabel="Carte des routes enregistrées et limites de vitesse"
          (mapReady)="onMapReady($event)"
          (boundsChange)="onBoundsChange($event)"
          (zoomChange)="onZoomChange($event)"
        />

        @if (belowMinZoom()) {
          <div
            class="absolute inset-x-4 top-4 z-[400] flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-background/95 px-4 py-3 text-sm shadow-lg backdrop-blur-sm"
            role="status"
          >
            <div class="flex items-center gap-2.5 text-foreground">
              <ng-icon name="lucideZoomIn" class="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Zoomez au niveau <strong>{{ minRoadLoadZoom }}</strong> ou plus pour charger les
                tronçons routiers de la zone visible.
              </span>
            </div>
            <button hlmBtn type="button" size="sm" class="h-8 text-xs" (click)="zoomToMinimum()">
              Zoomer à {{ minRoadLoadZoom }}
            </button>
          </div>
        }

        <!-- Légende visuelle des provenances -->
        <div
          class="absolute bottom-4 left-4 z-[400] rounded-xl border bg-background/92 px-3 py-2.5 text-xs shadow-md backdrop-blur-sm"
          aria-label="Légende des provenances de limites de vitesse"
        >
          <p class="mb-1.5 font-semibold text-foreground">Provenance des limites</p>
          <ul class="space-y-1">
            @for (src of allSources; track src) {
              <li class="flex items-center gap-2 text-muted-foreground">
                @if (provenanceStyles[src].dashArray) {
                  <span
                    class="inline-block h-0 w-5 border-t-[3px] border-dashed"
                    [style.border-color]="provenanceStyles[src].color"
                    aria-hidden="true"
                  ></span>
                } @else {
                  <span
                    class="inline-block h-[3px] w-5 rounded-full"
                    [style.background-color]="provenanceStyles[src].color"
                    aria-hidden="true"
                  ></span>
                }
                <span class="font-medium text-foreground">{{ provenanceStyles[src].label }}</span>
                @if (src === 'UNKNOWN') {
                  <span>(« – »)</span>
                }
              </li>
            }
          </ul>
        </div>
      </div>
    </div>
  `,
})
export class RoadsMapPanelComponent implements OnDestroy {
  private readonly mapConfig = inject(MAP_CONFIG);

  readonly segments = input<readonly RoadSegment[]>([]);
  readonly selectedSegmentId = input<string | null>(null);
  readonly filters = input.required<RoadFilters>();
  readonly externalFocus = input<MapFocusTarget | null>(null);

  readonly viewportChange = output<{ bbox: BoundingBox; zoom: number }>();
  readonly filtersChange = output<RoadFilters>();
  readonly segmentSelected = output<RoadSegment>();

  protected readonly allSources = ALL_LIMIT_SOURCES;
  protected readonly allRoadTypes = ALL_ROAD_TYPES;
  protected readonly provenanceStyles = PROVENANCE_STYLES;
  protected readonly roadTypeLabels = ROAD_TYPE_LABELS;
  protected readonly presets = CAMEROON_MAP_PRESETS;
  protected readonly defaultCenter = this.mapConfig.defaultCenter;
  protected readonly defaultZoom = this.mapConfig.defaultZoom;
  protected readonly minRoadLoadZoom = this.mapConfig.minRoadLoadZoom;

  protected readonly currentZoom = signal<number>(this.mapConfig.defaultZoom);
  protected readonly focusTarget = signal<MapFocusTarget | null>(null);
  protected readonly belowMinZoom = computed(() => this.currentZoom() < this.minRoadLoadZoom);

  protected readonly selectedRoadType = computed(() =>
    this.filters().roadTypes.length === 1 ? this.filters().roadTypes[0] : '',
  );
  protected readonly hasActiveFilters = computed(
    () =>
      this.filters().roadTypes.length > 0 ||
      this.filters().sources.length > 0,
  );

  private map: L.Map | null = null;
  private segmentsLayer: L.LayerGroup | null = null;
  private canvasRenderer: L.Canvas | null = null;
  private localFocusNonce = 0;

  constructor() {
    effect(() => {
      const target = this.externalFocus();
      if (target) {
        this.focusTarget.set(target);
      }
    });

    effect(() => {
      const segs = this.segments();
      const selectedId = this.selectedSegmentId();
      const hide = this.belowMinZoom();
      this.renderSegments(hide ? [] : segs, selectedId);
    });
  }

  ngOnDestroy(): void {
    this.segmentsLayer?.clearLayers();
    this.segmentsLayer = null;
    this.canvasRenderer = null;
    this.map = null;
  }

  protected onMapReady(map: L.Map): void {
    this.map = map;
    this.canvasRenderer = L.canvas({ padding: 0.4 });
    this.segmentsLayer = L.layerGroup().addTo(map);
    this.renderSegments(this.belowMinZoom() ? [] : this.segments(), this.selectedSegmentId());
  }

  protected onBoundsChange(event: MapBoundsEvent): void {
    this.currentZoom.set(event.zoom);
    this.viewportChange.emit({ bbox: event.bbox, zoom: event.zoom });
  }

  protected onZoomChange(zoom: number): void {
    this.currentZoom.set(zoom);
  }

  protected isSourceActive(source: LimitSource): boolean {
    const active = this.filters().sources;
    return active.length === 0 || active.includes(source);
  }

  protected toggleSource(source: LimitSource): void {
    const current = this.filters().sources;
    let next: LimitSource[];
    if (current.length === 0) {
      next = ALL_LIMIT_SOURCES.filter((s) => s !== source);
    } else if (current.includes(source)) {
      next = current.filter((s) => s !== source);
      if (next.length === 0) {
        next = [...ALL_LIMIT_SOURCES];
      }
    } else {
      next = [...current, source];
      if (next.length === ALL_LIMIT_SOURCES.length) {
        next = [];
      }
    }
    this.filtersChange.emit({ ...this.filters(), sources: next });
  }

  protected onRoadTypeSelect(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as RoadType | '';
    this.filtersChange.emit({
      ...this.filters(),
      roadTypes: value ? [value] : [],
    });
  }

  protected resetFilters(): void {
    this.filtersChange.emit({ roadTypes: [], sources: [] });
  }

  protected jumpToPreset(preset: MapPresetLocation): void {
    this.focusTarget.set({
      center: preset.center,
      zoom: preset.zoom,
      nonce: ++this.localFocusNonce,
    });
  }

  protected zoomToMinimum(): void {
    if (!this.map) return;
    const center = this.map.getCenter();
    this.focusTarget.set({
      center: [center.lat, center.lng],
      zoom: this.minRoadLoadZoom,
      nonce: ++this.localFocusNonce,
    });
  }

  private renderSegments(segments: readonly RoadSegment[], selectedId: string | null): void {
    if (!this.segmentsLayer || !this.canvasRenderer) return;
    this.segmentsLayer.clearLayers();

    for (const seg of segments) {
      const style = PROVENANCE_STYLES[seg.source];
      const latLngs: L.LatLngExpression[] = seg.geometry.map((p) => [p.latitude, p.longitude]);
      const isSelected = seg.id === selectedId;

      if (isSelected) {
        L.polyline(latLngs, {
          renderer: this.canvasRenderer,
          color: '#111827',
          weight: 10,
          opacity: 0.35,
          interactive: false,
        }).addTo(this.segmentsLayer);
      }

      const line = L.polyline(latLngs, {
        renderer: this.canvasRenderer,
        color: style.color,
        weight: isSelected ? 7 : 5,
        opacity: isSelected ? 1 : 0.88,
        dashArray: style.dashArray,
        lineCap: 'round',
        lineJoin: 'round',
      });

      const title = this.escapeHtml(seg.name ?? 'Tronçon sans nom');
      const limitLabel = formatSpeedLimit(seg.effectiveLimitKmh);
      const roadLabel = this.escapeHtml(ROAD_TYPE_LABELS[seg.roadType]);

      line.bindTooltip(
        `<div class="space-y-0.5">
          <div class="font-semibold">${title}</div>
          <div class="text-xs opacity-80">${roadLabel} · ${style.label}</div>
          <div class="font-medium">Limite : ${limitLabel}</div>
        </div>`,
        {
          sticky: true,
          direction: 'top',
          offset: [0, -8],
          className: 'road-segment-tooltip',
        },
      );

      line.on('click', () => {
        this.segmentSelected.emit(seg);
      });

      line.addTo(this.segmentsLayer);
    }
  }

  private escapeHtml(value: string): string {
    return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }
}
