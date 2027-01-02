import { Injectable } from '@angular/core';
import defaultLimitsJson from '../data/mocks/default-limits.mock.json';
import segmentsJson from '../data/mocks/road-segments.mock.json';
import {
  LimitSource,
  RoadType,
  reliabilityForSource,
} from '../../../shared/models/speed-limit-provenance';
import {
  BoundingBox,
  DisableSpeedLimitInput,
  GeoPoint,
  ImportErrorRow,
  ImportSpeedLimitsResult,
  RoadDefaultLimit,
  RoadFilters,
  RoadSegment,
  RoadSegmentPage,
  RoadSpeedOverride,
  SetSpeedLimitInput,
  UpdateDefaultLimitInput,
} from '../models/road.models';
import {
  detectImportFormat,
  parseCsvSpeedLimits,
  parseGeoJsonSpeedLimits,
} from '../utils/import-parser.util';

interface RawMockSegment {
  id: string;
  zoneId: string;
  zoneName: string;
  osmWayId: number;
  name: string | null;
  roadType: RoadType;
  oneWay: boolean;
  geometry: GeoPoint[];
  osmLimitKmh: number | null;
  override: RoadSpeedOverride | null;
  forceUnknown?: boolean;
  fetchedAt: string;
}

/**
 * Stockage simulé en mémoire initialisé à partir des fichiers JSON de fixtures.
 * Respecte strictement les règles de priorité : ADMIN > OSM > DEFAULT > UNKNOWN.
 */
@Injectable({ providedIn: 'root' })
export class MockRoadsStore {
  private readonly defaultLimitsMap = new Map<RoadType, RoadDefaultLimit>();
  private readonly rawSegments = new Map<string, RawMockSegment>();
  private overrideSeq = 100;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.defaultLimitsMap.clear();
    for (const entry of defaultLimitsJson as RoadDefaultLimit[]) {
      this.defaultLimitsMap.set(entry.roadType, { ...entry });
    }

    this.rawSegments.clear();
    for (const seg of segmentsJson as RawMockSegment[]) {
      this.rawSegments.set(seg.id, {
        ...seg,
        geometry: seg.geometry.map((pt) => ({ ...pt })),
        override: seg.override ? { ...seg.override } : null,
      });
    }
  }

  getSegmentsInBbox(bbox: BoundingBox, filters?: Partial<RoadFilters>): RoadSegment[] {
    const roadTypeSet = filters?.roadTypes?.length ? new Set(filters.roadTypes) : null;
    const sourceSet = filters?.sources?.length ? new Set(filters.sources) : null;

    const results: RoadSegment[] = [];
    for (const raw of this.rawSegments.values()) {
      if (!this.intersectsBbox(raw.geometry, bbox)) continue;
      const resolved = this.resolveSegment(raw);
      if (roadTypeSet && !roadTypeSet.has(resolved.roadType)) continue;
      if (sourceSet && !sourceSet.has(resolved.source)) continue;
      results.push(resolved);
    }
    return results;
  }

  getAllSegments(): RoadSegment[] {
    return Array.from(this.rawSegments.values()).map((raw) => this.resolveSegment(raw));
  }

  getSegmentById(id: string): RoadSegment | null {
    const raw = this.rawSegments.get(id);
    return raw ? this.resolveSegment(raw) : null;
  }

  getUnreliableSegments(page: number, size: number): RoadSegmentPage {
    const allUnreliable = this.getAllSegments()
      .filter((s) => s.source === 'DEFAULT' || s.source === 'UNKNOWN')
      .sort((a, b) => {
        if (a.source !== b.source) {
          return a.source === 'UNKNOWN' ? -1 : 1;
        }
        return (a.name ?? '').localeCompare(b.name ?? '', 'fr');
      });

    const totalElements = allUnreliable.length;
    const totalPages = Math.max(1, Math.ceil(totalElements / size));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const start = safePage * size;
    const content = allUnreliable.slice(start, start + size);

    return {
      content,
      page: safePage,
      size,
      totalElements,
      totalPages,
    };
  }

  getDefaultLimits(): RoadDefaultLimit[] {
    return Array.from(this.defaultLimitsMap.values()).map((item) => ({ ...item }));
  }

  setSpeedLimit(input: SetSpeedLimitInput, actorEmail: string): RoadSegment {
    const raw = this.rawSegments.get(input.segmentId);
    if (!raw) {
      throw new Error(`Tronçon introuvable (${input.segmentId}).`);
    }

    const override: RoadSpeedOverride = {
      id: `ovr-${++this.overrideSeq}`,
      segmentId: raw.id,
      limitKmh: Math.round(input.limitKmh),
      active: true,
      reason: input.reason.trim(),
      createdBy: actorEmail,
      createdAt: new Date().toISOString(),
    };

    const updated: RawMockSegment = { ...raw, override };
    this.rawSegments.set(raw.id, updated);
    return this.resolveSegment(updated);
  }

  disableSpeedLimit(input: DisableSpeedLimitInput, actorEmail: string): RoadSegment {
    const raw = this.rawSegments.get(input.segmentId);
    if (!raw) {
      throw new Error(`Tronçon introuvable (${input.segmentId}).`);
    }

    const previous = raw.override;
    const updated: RawMockSegment = {
      ...raw,
      override: previous
        ? {
            ...previous,
            active: false,
            reason: input.reason.trim(),
            createdBy: actorEmail,
            createdAt: new Date().toISOString(),
          }
        : null,
    };

    this.rawSegments.set(raw.id, updated);
    return this.resolveSegment(updated);
  }

  setDefaultLimit(input: UpdateDefaultLimitInput, actorEmail: string): RoadDefaultLimit {
    const updated: RoadDefaultLimit = {
      roadType: input.roadType,
      limitKmh: Math.round(input.limitKmh),
      updatedBy: actorEmail,
      updatedAt: new Date().toISOString(),
    };
    this.defaultLimitsMap.set(input.roadType, updated);
    return { ...updated };
  }

  importFromContent(
    fileName: string,
    content: string,
    actorEmail: string,
  ): ImportSpeedLimitsResult {
    const format = detectImportFormat(fileName);
    if (!format) {
      return {
        fileName,
        format: 'CSV',
        total: 0,
        applied: 0,
        rejected: 1,
        errors: [
          {
            line: 0,
            identifier: fileName,
            message: 'Format non pris en charge. Utilisez un fichier .csv ou .geojson.',
          },
        ],
        processedAt: new Date().toISOString(),
      };
    }

    const parsed =
      format === 'CSV' ? parseCsvSpeedLimits(content) : parseGeoJsonSpeedLimits(content);

    const errors: ImportErrorRow[] = [...parsed.errors];
    let applied = 0;

    for (const rec of parsed.records) {
      const target = this.findBySegmentOrOsmId(rec.segmentId, rec.osmWayId);
      if (!target) {
        errors.push({
          line: rec.line,
          identifier: rec.segmentId ?? String(rec.osmWayId ?? '–'),
          message: 'Aucun tronçon correspondant dans la base de données.',
        });
        continue;
      }

      this.setSpeedLimit(
        {
          segmentId: target.id,
          limitKmh: rec.limitKmh,
          reason: rec.reason,
        },
        actorEmail,
      );
      applied++;
    }

    errors.sort((a, b) => a.line - b.line);

    return {
      fileName,
      format,
      total: parsed.total,
      applied,
      rejected: errors.length,
      errors,
      processedAt: new Date().toISOString(),
    };
  }

  private findBySegmentOrOsmId(segmentId?: string, osmWayId?: number): RawMockSegment | null {
    if (segmentId && this.rawSegments.has(segmentId)) {
      return this.rawSegments.get(segmentId) ?? null;
    }
    if (osmWayId !== undefined) {
      for (const raw of this.rawSegments.values()) {
        if (raw.osmWayId === osmWayId) return raw;
      }
    }
    return null;
  }

  private resolveSegment(raw: RawMockSegment): RoadSegment {
    let source: LimitSource;
    let effectiveLimitKmh: number | null;

    if (raw.override?.active) {
      source = 'ADMIN';
      effectiveLimitKmh = raw.override.limitKmh;
    } else if (raw.osmLimitKmh !== null && raw.osmLimitKmh !== undefined) {
      source = 'OSM';
      effectiveLimitKmh = raw.osmLimitKmh;
    } else if (!raw.forceUnknown && this.defaultLimitsMap.has(raw.roadType)) {
      source = 'DEFAULT';
      effectiveLimitKmh = this.defaultLimitsMap.get(raw.roadType)!.limitKmh;
    } else {
      source = 'UNKNOWN';
      effectiveLimitKmh = null;
    }

    return {
      id: raw.id,
      zoneId: raw.zoneId,
      zoneName: raw.zoneName,
      osmWayId: raw.osmWayId,
      name: raw.name,
      roadType: raw.roadType,
      oneWay: raw.oneWay,
      geometry: raw.geometry,
      osmLimitKmh: raw.osmLimitKmh,
      override: raw.override ? { ...raw.override } : null,
      effectiveLimitKmh,
      source,
      reliability: reliabilityForSource(source),
      fetchedAt: raw.fetchedAt,
    };
  }

  private intersectsBbox(geometry: readonly GeoPoint[], bbox: BoundingBox): boolean {
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;

    for (const pt of geometry) {
      if (pt.latitude < minLat) minLat = pt.latitude;
      if (pt.latitude > maxLat) maxLat = pt.latitude;
      if (pt.longitude < minLng) minLng = pt.longitude;
      if (pt.longitude > maxLng) maxLng = pt.longitude;
    }

    return (
      maxLat >= bbox.minLat &&
      minLat <= bbox.maxLat &&
      maxLng >= bbox.minLng &&
      minLng <= bbox.maxLng
    );
  }
}
