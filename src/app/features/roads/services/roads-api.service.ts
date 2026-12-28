import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, from, map, of, switchMap, timer } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthServiceSession } from '../../../core/auth/auth-session.service';
import { GraphqlService } from '../../../core/graphql/graphql.service';
import {
  normalizeLimitSource,
  normalizeReliability,
} from '../../../shared/models/speed-limit-provenance';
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
} from '../models/road.models';
import { MockRoadsStore } from './mock-roads.store';

const ROAD_SEGMENT_FIELDS = `
  id
  zoneId
  zoneName
  osmWayId
  name
  roadType
  oneWay
  geometry { latitude longitude }
  osmLimitKmh
  override { id segmentId limitKmh active reason createdBy createdAt }
  effectiveLimitKmh
  source
  reliability
  fetchedAt
`;

/**
 * Couche API unique pour le lot AD (routes et limites de vitesse).
 *
 * - GraphQL via la gateway pour les lectures/écritures (cf. §4.3 du backlog).
 * - REST (multipart/form-data) pour l'import de fichiers GeoJSON / CSV (cf. W3).
 * - Données simulées activables par `environment.useMockRoads` (cf. W5).
 * - N'appelle jamais Overpass directement.
 */
@Injectable({ providedIn: 'root' })
export class RoadsApiService {
  private readonly gql = inject(GraphqlService);
  private readonly http = inject(HttpClient);
  private readonly session = inject(AuthServiceSession);
  private readonly mockStore = inject(MockRoadsStore);

  readonly isMockMode = environment.useMockRoads;

  getSegmentsInBbox(bbox: BoundingBox, filters?: Partial<RoadFilters>): Observable<RoadSegment[]> {
    if (this.isMockMode) {
      return of(this.mockStore.getSegmentsInBbox(bbox, filters));
    }

    return this.gql
      .query<{ roadSegments: RoadSegment[] }>(
        `query RoadSegments($bbox: BoundingBoxInput!, $roadTypes: [RoadType!], $sources: [LimitSource!]) {
          roadSegments(bbox: $bbox, roadTypes: $roadTypes, sources: $sources) {
            ${ROAD_SEGMENT_FIELDS}
          }
        }`,
        {
          bbox,
          roadTypes: filters?.roadTypes?.length ? filters.roadTypes : null,
          sources: filters?.sources?.length ? filters.sources : null,
        },
      )
      .pipe(map((res) => res.roadSegments.map((seg) => this.normalizeSegment(seg))));
  }

  getSegmentById(id: string): Observable<RoadSegment | null> {
    if (this.isMockMode) {
      return of(this.mockStore.getSegmentById(id));
    }

    return this.gql
      .query<{ roadSegment: RoadSegment | null }>(
        `query RoadSegment($id: ID!) {
          roadSegment(id: $id) {
            ${ROAD_SEGMENT_FIELDS}
          }
        }`,
        { id },
      )
      .pipe(map((res) => (res.roadSegment ? this.normalizeSegment(res.roadSegment) : null)));
  }

  setSpeedLimit(input: SetSpeedLimitInput): Observable<RoadSegment> {
    if (this.isMockMode) {
      return timer(180).pipe(map(() => this.mockStore.setSpeedLimit(input, this.actorLabel())));
    }

    return this.gql
      .query<{ setSpeedLimit: RoadSegment }>(
        `mutation SetSpeedLimit($input: SetSpeedLimitInput!) {
          setSpeedLimit(input: $input) {
            ${ROAD_SEGMENT_FIELDS}
          }
        }`,
        { input },
      )
      .pipe(map((res) => this.normalizeSegment(res.setSpeedLimit)));
  }

  disableSpeedLimit(input: DisableSpeedLimitInput): Observable<RoadSegment> {
    if (this.isMockMode) {
      return timer(180).pipe(
        map(() => this.mockStore.disableSpeedLimit(input, this.actorLabel())),
      );
    }

    return this.gql
      .query<{ disableSpeedLimit: RoadSegment }>(
        `mutation DisableSpeedLimit($input: DisableSpeedLimitInput!) {
          disableSpeedLimit(input: $input) {
            ${ROAD_SEGMENT_FIELDS}
          }
        }`,
        { input },
      )
      .pipe(map((res) => this.normalizeSegment(res.disableSpeedLimit)));
  }

  getUnreliableSegments(page = 0, size = 10): Observable<RoadSegmentPage> {
    if (this.isMockMode) {
      return of(this.mockStore.getUnreliableSegments(page, size));
    }

    return this.gql
      .query<{ unreliableSegments: RoadSegmentPage }>(
        `query UnreliableSegments($page: Int!, $size: Int!) {
          unreliableSegments(page: $page, size: $size) {
            content { ${ROAD_SEGMENT_FIELDS} }
            page
            size
            totalElements
            totalPages
          }
        }`,
        { page, size },
      )
      .pipe(
        map((res) => ({
          ...res.unreliableSegments,
          content: res.unreliableSegments.content.map((s) => this.normalizeSegment(s)),
        })),
      );
  }

  getDefaultLimits(): Observable<RoadDefaultLimit[]> {
    if (this.isMockMode) {
      return of(this.mockStore.getDefaultLimits());
    }

    return this.gql
      .query<{ defaultLimits: RoadDefaultLimit[] }>(
        `query DefaultLimits {
          defaultLimits { roadType limitKmh updatedBy updatedAt }
        }`,
      )
      .pipe(map((res) => res.defaultLimits));
  }

  setDefaultLimit(input: UpdateDefaultLimitInput): Observable<RoadDefaultLimit> {
    if (this.isMockMode) {
      return timer(180).pipe(map(() => this.mockStore.setDefaultLimit(input, this.actorLabel())));
    }

    return this.gql
      .query<{ setDefaultLimit: RoadDefaultLimit }>(
        `mutation SetDefaultLimit($input: SetDefaultLimitInput!) {
          setDefaultLimit(input: $input) { roadType limitKmh updatedBy updatedAt }
        }`,
        { input },
      )
      .pipe(map((res) => res.setDefaultLimit));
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

    const formData = new FormData();
    formData.append('file', file);

    return this.http
      .post<ImportSpeedLimitsResult>(`${environment.navigationRestUrl}/speed-limits/import`, formData, {
        observe: 'events',
        reportProgress: true,
      })
      .pipe(
        map((event) => {
          if (event.type === HttpEventType.UploadProgress && event.total) {
            onProgress?.(Math.round((100 * event.loaded) / event.total));
          }
          if (event.type === HttpEventType.Response && event.body) {
            onProgress?.(100);
            return event.body;
          }
          return null;
        }),
        switchMap((body) => (body ? of(body) : [])),
      );
  }

  private normalizeSegment(seg: RoadSegment): RoadSegment {
    const source = normalizeLimitSource(seg.source);
    return {
      ...seg,
      source,
      reliability: normalizeReliability(seg.reliability),
      effectiveLimitKmh: source === 'UNKNOWN' ? null : seg.effectiveLimitKmh,
    };
  }

  private actorLabel(): string {
    const user = this.session.currentUser();
    return user.email || user.name || 'administrateur';
  }
}
