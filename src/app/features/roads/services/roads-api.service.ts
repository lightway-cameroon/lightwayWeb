import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, from, map, of, switchMap, throwError, timer } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthServiceSession } from '../../../core/auth/auth-session.service';
import { GraphqlService } from '../../../core/graphql/graphql.service';
import {
  LimitSource,
  RoadType,
  reliabilityForSource,
} from '../../../shared/models/speed-limit-provenance';
import {
  BoundingBox,
  DisableSpeedLimitInput,
  GeoPoint,
  ImportFileFormat,
  ImportSpeedLimitsResult,
  RoadDefaultLimit,
  RoadFilters,
  RoadSegment,
  RoadSegmentPage,
  RoadSpeedOverride,
  SetSpeedLimitInput,
  UpdateDefaultLimitInput,
} from '../models/road.models';
import { detectImportFormat } from '../utils/import-parser.util';
import { MockRoadsStore } from './mock-roads.store';

interface GatewaySegmentSummary {
  id: string;
  osmWayId: number;
  name: string | null;
  roadType: RoadType;
  oneWay: boolean;
  osmLimitKmh: number | null;
  activeOverrideKmh: number | null;
  geometry: GeoPoint[];
  distanceM?: number | null;
}

interface GatewaySearchSegmentsResult {
  segments: GatewaySegmentSummary[];
  totalElements: number;
  page: number;
  size: number;
  available: boolean;
}

interface GatewayUnreliableSegment {
  id: string;
  osmWayId: number;
  roadType: RoadType;
  name: string | null;
  oneWay: boolean;
  fetchedAt: string;
  geometry: GeoPoint[];
}

interface GatewayUnreliableSegmentsResult {
  segments: GatewayUnreliableSegment[];
  totalElements: number;
  roadType: RoadType | null;
  page: number;
  size: number;
}

interface GatewaySpeedLimitOverride {
  id: string;
  segmentId: string;
  limitKmh: number;
  active: boolean;
  reason: string | null;
  createdBy: string;
  createdAt: string;
}

interface GatewaySpeedLimitOverridePage {
  overrides: GatewaySpeedLimitOverride[];
  totalElements: number;
  page: number;
  size: number;
}

interface GatewayImportResponse {
  imported: number;
  rejected: number;
  errors: Array<{ ligne: number; motif: string }>;
}

/**
 * Couche API unique pour le lot AD (routes et limites de vitesse).
 *
 * - GraphQL via la gateway (`environment.graphqlUrl`) pour les lectures/écritures admin.
 * - REST multipart (`POST ${environment.navigationRestUrl}/speed-limits/import`) pour l'import CSV / GeoJSON.
 * - Données simulées activables uniquement par `environment.useMockRoads` (mode hors ligne).
 * - N'appelle jamais Overpass directement.
 */
@Injectable({ providedIn: 'root' })
export class RoadsApiService {
  private readonly gql = inject(GraphqlService);
  private readonly http = inject(HttpClient);
  private readonly session = inject(AuthServiceSession);
  private readonly mockStore = inject(MockRoadsStore);

  readonly isMockMode = environment.useMockRoads;

  private readonly segmentsCache = new Map<string, RoadSegment>();
  private readonly activeOverridesBySegment = new Map<string, RoadSpeedOverride>();
  private readonly defaultLimitsCache = new Map<RoadType, RoadDefaultLimit>();

  getSegmentsInBbox(bbox: BoundingBox, filters?: Partial<RoadFilters>): Observable<RoadSegment[]> {
    if (this.isMockMode) {
      return of(this.mockStore.getSegmentsInBbox(bbox, filters));
    }

    const lat = (bbox.minLat + bbox.maxLat) / 2;
    const lon = (bbox.minLng + bbox.maxLng) / 2;
    const singleRoadType =
      filters?.roadTypes?.length === 1 ? filters.roadTypes[0] : null;

    return forkJoin({
      search: this.gql.query<{ adminRoadSegments: GatewaySearchSegmentsResult }>(
        `query AdminRoadSegments($lat: Float, $lon: Float, $roadType: RoadType, $page: Int, $size: Int) {
          adminRoadSegments(lat: $lat, lon: $lon, roadType: $roadType, page: $page, size: $size) {
            segments {
              id
              osmWayId
              name
              roadType
              oneWay
              osmLimitKmh
              activeOverrideKmh
              geometry { latitude longitude }
              distanceM
            }
            totalElements
            page
            size
            available
          }
        }`,
        { lat, lon, roadType: singleRoadType, page: 0, size: 100 },
      ),
      overrides: this.fetchActiveOverrides(),
      defaults: this.getDefaultLimits(),
    }).pipe(
      map(({ search }) => {
        const roadTypeSet = filters?.roadTypes?.length ? new Set(filters.roadTypes) : null;
        const sourceSet = filters?.sources?.length ? new Set(filters.sources) : null;

        const mapped = search.adminRoadSegments.segments.map((raw) =>
          this.mapSegmentSummary(raw),
        );

        for (const seg of mapped) {
          this.segmentsCache.set(seg.id, seg);
        }

        return mapped.filter((seg) => {
          if (roadTypeSet && !roadTypeSet.has(seg.roadType)) return false;
          if (sourceSet && !sourceSet.has(seg.source)) return false;
          return true;
        });
      }),
    );
  }

  getSegmentById(id: string): Observable<RoadSegment | null> {
    if (this.isMockMode) {
      return of(this.mockStore.getSegmentById(id));
    }

    const cached = this.segmentsCache.get(id);
    if (!cached) {
      return of(null);
    }

    return forkJoin({
      overrides: this.fetchActiveOverrides(),
      defaults: this.getDefaultLimits(),
    }).pipe(
      map(() => {
        const override = this.activeOverridesBySegment.get(id) ?? null;
        const resolved = this.resolveSegment(
          cached.id,
          cached.osmWayId,
          cached.name,
          cached.roadType,
          cached.oneWay,
          cached.geometry,
          cached.osmLimitKmh,
          override,
          cached.fetchedAt,
        );
        this.segmentsCache.set(id, resolved);
        return resolved;
      }),
    );
  }

  setSpeedLimit(input: SetSpeedLimitInput): Observable<RoadSegment> {
    if (this.isMockMode) {
      return timer(180).pipe(map(() => this.mockStore.setSpeedLimit(input, this.actorLabel())));
    }

    const existingOverride = this.activeOverridesBySegment.get(input.segmentId);
    const mutation$ = existingOverride
      ? this.gql
          .query<{ updateSpeedLimitOverride: GatewaySpeedLimitOverride }>(
            `mutation UpdateSpeedLimitOverride($id: ID!, $input: UpdateSpeedLimitOverrideInput!) {
              updateSpeedLimitOverride(id: $id, input: $input) {
                id
                segmentId
                limitKmh
                active
                reason
                createdBy
                createdAt
              }
            }`,
            {
              id: existingOverride.id,
              input: { limitKmh: Math.round(input.limitKmh), reason: input.reason.trim() },
            },
          )
          .pipe(map((res) => res.updateSpeedLimitOverride))
      : this.gql
          .query<{ createSpeedLimitOverride: GatewaySpeedLimitOverride }>(
            `mutation CreateSpeedLimitOverride($input: CreateSpeedLimitOverrideInput!) {
              createSpeedLimitOverride(input: $input) {
                id
                segmentId
                limitKmh
                active
                reason
                createdBy
                createdAt
              }
            }`,
            {
              input: {
                segmentId: input.segmentId,
                limitKmh: Math.round(input.limitKmh),
                reason: input.reason.trim(),
              },
            },
          )
          .pipe(map((res) => res.createSpeedLimitOverride));

    return mutation$.pipe(
      map((raw) => {
        const override = this.mapOverride(raw);
        this.activeOverridesBySegment.set(override.segmentId, override);
        const cached = this.segmentsCache.get(override.segmentId);
        const updated = this.resolveSegment(
          override.segmentId,
          cached?.osmWayId ?? 0,
          cached?.name ?? null,
          cached?.roadType ?? 'NON_CLASSEE',
          cached?.oneWay ?? false,
          cached?.geometry ?? [],
          cached?.osmLimitKmh ?? null,
          override,
          cached?.fetchedAt ?? override.createdAt,
        );
        this.segmentsCache.set(updated.id, updated);
        return updated;
      }),
    );
  }

  disableSpeedLimit(input: DisableSpeedLimitInput): Observable<RoadSegment> {
    if (this.isMockMode) {
      return timer(180).pipe(
        map(() => this.mockStore.disableSpeedLimit(input, this.actorLabel())),
      );
    }

    const existingOverride = this.activeOverridesBySegment.get(input.segmentId);
    if (!existingOverride) {
      return throwError(
        () => new Error('Aucun ajustement administrateur actif trouvé pour ce tronçon.'),
      );
    }

    return this.gql
      .query<{ deactivateSpeedLimitOverride: GatewaySpeedLimitOverride }>(
        `mutation DeactivateSpeedLimitOverride($id: ID!) {
          deactivateSpeedLimitOverride(id: $id) {
            id
            segmentId
            limitKmh
            active
            reason
            createdBy
            createdAt
          }
        }`,
        { id: existingOverride.id },
      )
      .pipe(
        map((res) => {
          const override = this.mapOverride(res.deactivateSpeedLimitOverride);
          this.activeOverridesBySegment.delete(override.segmentId);
          const cached = this.segmentsCache.get(override.segmentId);
          const updated = this.resolveSegment(
            override.segmentId,
            cached?.osmWayId ?? 0,
            cached?.name ?? null,
            cached?.roadType ?? 'NON_CLASSEE',
            cached?.oneWay ?? false,
            cached?.geometry ?? [],
            cached?.osmLimitKmh ?? null,
            override,
            cached?.fetchedAt ?? override.createdAt,
          );
          this.segmentsCache.set(updated.id, updated);
          return updated;
        }),
      );
  }

  getUnreliableSegments(page = 0, size = 10): Observable<RoadSegmentPage> {
    if (this.isMockMode) {
      return of(this.mockStore.getUnreliableSegments(page, size));
    }

    return forkJoin({
      result: this.gql.query<{ adminUnreliableSegments: GatewayUnreliableSegmentsResult }>(
        `query AdminUnreliableSegments($page: Int, $size: Int) {
          adminUnreliableSegments(page: $page, size: $size) {
            segments {
              id
              osmWayId
              roadType
              name
              oneWay
              fetchedAt
              geometry { latitude longitude }
            }
            totalElements
            roadType
            page
            size
          }
        }`,
        { page, size },
      ),
      defaults: this.getDefaultLimits(),
    }).pipe(
      map(({ result }) => {
        const payload = result.adminUnreliableSegments;
        const content = payload.segments.map((raw) => {
          const seg = this.resolveSegment(
            raw.id,
            raw.osmWayId,
            raw.name,
            raw.roadType,
            raw.oneWay,
            raw.geometry,
            null,
            null,
            raw.fetchedAt,
          );
          this.segmentsCache.set(seg.id, seg);
          return seg;
        });

        return {
          content,
          page: payload.page,
          size: payload.size,
          totalElements: payload.totalElements,
          totalPages: Math.max(1, Math.ceil(payload.totalElements / Math.max(1, payload.size))),
        };
      }),
    );
  }

  getDefaultLimits(): Observable<RoadDefaultLimit[]> {
    if (this.isMockMode) {
      return of(this.mockStore.getDefaultLimits());
    }

    return this.gql
      .query<{ adminDefaultLimits: RoadDefaultLimit[] }>(
        `query AdminDefaultLimits {
          adminDefaultLimits { roadType limitKmh updatedBy updatedAt }
        }`,
      )
      .pipe(
        map((res) => {
          this.defaultLimitsCache.clear();
          for (const item of res.adminDefaultLimits) {
            this.defaultLimitsCache.set(item.roadType, item);
          }
          return res.adminDefaultLimits;
        }),
      );
  }

  setDefaultLimit(input: UpdateDefaultLimitInput): Observable<RoadDefaultLimit> {
    if (this.isMockMode) {
      return timer(180).pipe(map(() => this.mockStore.setDefaultLimit(input, this.actorLabel())));
    }

    return this.gql
      .query<{ updateDefaultLimit: RoadDefaultLimit }>(
        `mutation UpdateDefaultLimit($input: UpdateDefaultLimitInput!) {
          updateDefaultLimit(input: $input) { roadType limitKmh updatedBy updatedAt }
        }`,
        { input: { roadType: input.roadType, limitKmh: Math.round(input.limitKmh) } },
      )
      .pipe(
        map((res) => {
          const updated = res.updateDefaultLimit;
          this.defaultLimitsCache.set(updated.roadType, updated);
          return updated;
        }),
      );
  }

  importSpeedLimits(
    file: File,
    onProgress?: (percent: number) => void,
  ): Observable<ImportSpeedLimitsResult> {
    if (this.isMockMode) {
      onProgress?.(15);
      return from(file.text()).pipe(
        switchMap((content) => {
          onProgress?.(55);
          return timer(250).pipe(
            map(() => {
              onProgress?.(100);
              return this.mockStore.importFromContent(file.name, content, this.actorLabel());
            }),
          );
        }),
      );
    }

    const format: ImportFileFormat | null = detectImportFormat(file.name);
    if (!format) {
      return throwError(
        () => new Error('Format non pris en charge. Utilisez un fichier .csv ou .geojson.'),
      );
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('format', format);

    return this.http
      .post<GatewayImportResponse>(
        `${environment.navigationRestUrl}/speed-limits/import`,
        formData,
        {
          observe: 'events',
          reportProgress: true,
        },
      )
      .pipe(
        map((event) => {
          if (event.type === HttpEventType.UploadProgress && event.total) {
            onProgress?.(Math.round((100 * event.loaded) / event.total));
          }
          if (event.type === HttpEventType.Response && event.body) {
            onProgress?.(100);
            const body = event.body;
            return {
              fileName: file.name,
              format,
              total: body.imported + body.rejected,
              applied: body.imported,
              rejected: body.rejected,
              errors: (body.errors ?? []).map((err) => ({
                line: err.ligne,
                identifier: `Ligne ${err.ligne}`,
                message: err.motif,
              })),
              processedAt: new Date().toISOString(),
            } satisfies ImportSpeedLimitsResult;
          }
          return null;
        }),
        switchMap((body) => (body ? of(body) : [])),
      );
  }

  private fetchActiveOverrides(): Observable<RoadSpeedOverride[]> {
    return this.gql
      .query<{ adminSpeedLimitOverrides: GatewaySpeedLimitOverridePage }>(
        `query AdminSpeedLimitOverrides($active: Boolean, $page: Int, $size: Int) {
          adminSpeedLimitOverrides(active: $active, page: $page, size: $size) {
            overrides {
              id
              segmentId
              limitKmh
              active
              reason
              createdBy
              createdAt
            }
            totalElements
            page
            size
          }
        }`,
        { active: true, page: 0, size: 100 },
      )
      .pipe(
        map((res) => {
          this.activeOverridesBySegment.clear();
          const list = res.adminSpeedLimitOverrides.overrides.map((o) => this.mapOverride(o));
          for (const override of list) {
            this.activeOverridesBySegment.set(override.segmentId, override);
          }
          return list;
        }),
        catchError(() => of([])),
      );
  }

  private mapSegmentSummary(raw: GatewaySegmentSummary): RoadSegment {
    const overrideFromCache = this.activeOverridesBySegment.get(raw.id) ?? null;
    const override: RoadSpeedOverride | null =
      overrideFromCache ??
      (raw.activeOverrideKmh != null
        ? {
            id: '',
            segmentId: raw.id,
            limitKmh: raw.activeOverrideKmh,
            active: true,
            reason: '',
            createdBy: 'administrateur',
            createdAt: new Date().toISOString(),
          }
        : null);

    return this.resolveSegment(
      raw.id,
      raw.osmWayId,
      raw.name,
      raw.roadType,
      raw.oneWay,
      raw.geometry,
      raw.osmLimitKmh,
      override,
      new Date().toISOString(),
    );
  }

  private mapOverride(raw: GatewaySpeedLimitOverride): RoadSpeedOverride {
    return {
      id: raw.id,
      segmentId: raw.segmentId,
      limitKmh: raw.limitKmh,
      active: raw.active,
      reason: raw.reason ?? '',
      createdBy: raw.createdBy,
      createdAt: raw.createdAt,
    };
  }

  private resolveSegment(
    id: string,
    osmWayId: number,
    name: string | null,
    roadType: RoadType,
    oneWay: boolean,
    geometry: readonly GeoPoint[],
    osmLimitKmh: number | null,
    override: RoadSpeedOverride | null,
    fetchedAt: string,
  ): RoadSegment {
    let source: LimitSource;
    let effectiveLimitKmh: number | null;

    if (override?.active) {
      source = 'ADMIN';
      effectiveLimitKmh = override.limitKmh;
    } else if (osmLimitKmh !== null && osmLimitKmh !== undefined) {
      source = 'OSM';
      effectiveLimitKmh = osmLimitKmh;
    } else if (this.defaultLimitsCache.has(roadType)) {
      source = 'DEFAULT';
      effectiveLimitKmh = this.defaultLimitsCache.get(roadType)!.limitKmh;
    } else {
      source = 'UNKNOWN';
      effectiveLimitKmh = null;
    }

    return {
      id,
      zoneId: 'navigation',
      zoneName: 'Réseau routier',
      osmWayId,
      name,
      roadType,
      oneWay,
      geometry,
      osmLimitKmh,
      override,
      effectiveLimitKmh,
      source,
      reliability: reliabilityForSource(source),
      fetchedAt,
    };
  }

  private actorLabel(): string {
    const user = this.session.currentUser();
    return user.email || user.name || 'administrateur';
  }
}
