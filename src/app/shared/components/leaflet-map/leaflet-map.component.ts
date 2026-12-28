import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import * as L from 'leaflet';
import { MAP_CONFIG } from '../../config/map.config';
import { BoundingBox } from '../../../features/roads/models/road.models';

export interface MapBoundsEvent {
  readonly bbox: BoundingBox;
  readonly zoom: number;
  readonly center: readonly [number, number];
}

export interface MapFocusTarget {
  readonly center?: readonly [number, number];
  readonly bounds?: readonly [readonly [number, number], readonly [number, number]];
  readonly zoom?: number;
  readonly nonce: number;
}

/**
 * Composant carte Leaflet 1.9 partagé (AD-1).
 * Utilisable pour les routes/limites de vitesse (Adrien) ainsi que pour les zones
 * et la supervision (Junior).
 *
 * - Rendu canvas (`preferCanvas: true`) pour les performances.
 * - Configuration centralisée des tuiles via `MAP_CONFIG`.
 * - Mention « © les contributeurs d'OpenStreetMap » toujours visible.
 * - Redimensionnement automatique (`ResizeObserver`) lors du repli de la barre latérale.
 * - Aucun appel direct à Overpass.
 */
@Component({
  selector: 'app-leaflet-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './leaflet-map.component.css',
  template: `
    <div
      #mapContainer
      class="leaflet-host relative w-full overflow-hidden rounded-xl border border-border bg-muted/40"
      [class]="heightClass()"
      [attr.aria-label]="ariaLabel()"
    ></div>
  `,
})
export class LeafletMapComponent implements AfterViewInit, OnDestroy {
  private readonly config = inject(MAP_CONFIG);
  private readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');

  readonly center = input<readonly [number, number]>(this.config.defaultCenter);
  readonly zoom = input<number>(this.config.defaultZoom);
  readonly minZoom = input<number>(this.config.minZoom);
  readonly maxZoom = input<number>(this.config.maxZoom);
  readonly tileUrl = input<string>(this.config.tileUrl);
  readonly attribution = input<string>(this.config.attribution);
  readonly heightClass = input<string>('h-[560px]');
  readonly ariaLabel = input<string>('Carte interactive OpenStreetMap');
  readonly focusTarget = input<MapFocusTarget | null>(null);

  readonly mapReady = output<L.Map>();
  readonly boundsChange = output<MapBoundsEvent>();
  readonly zoomChange = output<number>();

  private map: L.Map | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastFocusNonce = -1;

  constructor() {
    effect(() => {
      const target = this.focusTarget();
      if (!target || !this.map || target.nonce === this.lastFocusNonce) {
        return;
      }
      this.lastFocusNonce = target.nonce;

      if (target.bounds) {
        const leafletBounds = L.latLngBounds(
          L.latLng(target.bounds[0][0], target.bounds[0][1]),
          L.latLng(target.bounds[1][0], target.bounds[1][1]),
        );
        this.map.fitBounds(leafletBounds, {
          padding: [48, 48],
          maxZoom: target.zoom ?? Math.max(this.config.minRoadLoadZoom + 2, 16),
          animate: true,
        });
      } else if (target.center) {
        this.map.setView([target.center[0], target.center[1]], target.zoom ?? this.map.getZoom(), {
          animate: true,
        });
      }
    });
  }

  ngAfterViewInit(): void {
    const container = this.mapContainer().nativeElement;

    const map = L.map(container, {
      center: [this.center()[0], this.center()[1]],
      zoom: this.zoom(),
      minZoom: this.minZoom(),
      maxZoom: this.maxZoom(),
      preferCanvas: true,
      zoomControl: true,
      attributionControl: true,
    });

    map.attributionControl.setPrefix(false);

    L.tileLayer(this.tileUrl(), {
      attribution: this.attribution(),
      minZoom: this.minZoom(),
      maxZoom: this.maxZoom(),
    }).addTo(map);

    map.on('moveend', () => this.emitBounds());
    map.on('zoomend', () => {
      if (this.map) {
        this.zoomChange.emit(this.map.getZoom());
      }
    });

    this.map = map;
    this.mapReady.emit(map);
    this.emitBounds();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.map?.invalidateSize({ animate: false });
      });
      this.resizeObserver.observe(container);
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }

  getMapInstance(): L.Map | null {
    return this.map;
  }

  private emitBounds(): void {
    if (!this.map) return;
    const bounds = this.map.getBounds();
    const center = this.map.getCenter();
    this.boundsChange.emit({
      bbox: {
        minLat: bounds.getSouth(),
        minLng: bounds.getWest(),
        maxLat: bounds.getNorth(),
        maxLng: bounds.getEast(),
      },
      zoom: this.map.getZoom(),
      center: [center.lat, center.lng],
    });
  }
}
