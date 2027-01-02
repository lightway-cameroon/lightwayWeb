import {
  LimitSource,
  Reliability,
  RoadType,
} from '../../../shared/models/speed-limit-provenance';

/** Point géographique en WGS 84 (EPSG:4326). */
export interface GeoPoint {
  readonly latitude: number;
  readonly longitude: number;
}

/** Emprise rectangulaire visible : [minLat, minLng, maxLat, maxLng]. */
export interface BoundingBox {
  readonly minLat: number;
  readonly minLng: number;
  readonly maxLat: number;
  readonly maxLng: number;
}

export interface RoadSpeedOverride {
  readonly id: string;
  readonly segmentId: string;
  readonly limitKmh: number;
  readonly active: boolean;
  readonly reason: string;
  readonly createdBy: string;
  readonly createdAt: string;
}

export interface RoadSegment {
  readonly id: string;
  readonly zoneId: string;
  readonly zoneName: string;
  readonly osmWayId: number;
  readonly name: string | null;
  readonly roadType: RoadType;
  readonly oneWay: boolean;
  readonly geometry: readonly GeoPoint[];
  readonly osmLimitKmh: number | null;
  readonly override: RoadSpeedOverride | null;
  readonly effectiveLimitKmh: number | null;
  readonly source: LimitSource;
  readonly reliability: Reliability;
  readonly fetchedAt: string;
}

export interface RoadDefaultLimit {
  readonly roadType: RoadType;
  readonly limitKmh: number;
  readonly updatedBy: string;
  readonly updatedAt: string;
}

export interface RoadSegmentPage {
  readonly content: readonly RoadSegment[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface RoadFilters {
  readonly roadTypes: readonly RoadType[];
  readonly sources: readonly LimitSource[];
}

export interface SetSpeedLimitInput {
  readonly segmentId: string;
  readonly limitKmh: number;
  readonly reason: string;
}

export interface DisableSpeedLimitInput {
  readonly segmentId: string;
  readonly reason: string;
}

export interface UpdateDefaultLimitInput {
  readonly roadType: RoadType;
  readonly limitKmh: number;
}

export type ImportFileFormat = 'CSV' | 'GEOJSON';

export interface ImportErrorRow {
  readonly line: number;
  readonly identifier: string;
  readonly message: string;
}

export interface ImportSpeedLimitsResult {
  readonly fileName: string;
  readonly format: ImportFileFormat;
  readonly total: number;
  readonly applied: number;
  readonly rejected: number;
  readonly errors: readonly ImportErrorRow[];
  readonly processedAt: string;
}

export interface ParsedImportRecord {
  readonly line: number;
  readonly segmentId?: string;
  readonly osmWayId?: number;
  readonly limitKmh: number;
  readonly reason: string;
}
