import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface MapConfig {
  readonly tileUrl: string;
  readonly attribution: string;
  readonly defaultCenter: readonly [number, number];
  readonly defaultZoom: number;
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly minRoadLoadZoom: number;
}

export const OSM_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">les contributeurs d\'OpenStreetMap</a>';

export const DEFAULT_MAP_CONFIG: MapConfig = {
  tileUrl: environment.mapTileUrl,
  attribution: OSM_ATTRIBUTION,
  defaultCenter: [3.8667, 11.5167],
  defaultZoom: 14,
  minZoom: 5,
  maxZoom: 19,
  minRoadLoadZoom: 13,
};

export const MAP_CONFIG = new InjectionToken<MapConfig>('MAP_CONFIG', {
  providedIn: 'root',
  factory: () => DEFAULT_MAP_CONFIG,
});

export interface MapPresetLocation {
  readonly id: string;
  readonly label: string;
  readonly center: readonly [number, number];
  readonly zoom: number;
}

export const CAMEROON_MAP_PRESETS: readonly MapPresetLocation[] = [
  { id: 'yaounde', label: 'Yaoundé', center: [3.8667, 11.5167], zoom: 14 },
  { id: 'douala', label: 'Douala', center: [4.0511, 9.7679], zoom: 14 },
];
