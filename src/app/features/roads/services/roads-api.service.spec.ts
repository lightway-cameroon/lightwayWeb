import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { RoadsApiService } from './roads-api.service';

describe('RoadsApiService (gateway GraphQL & REST)', () => {
  let service: RoadsApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RoadsApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('uses real backend gateway mode by default (useMockRoads = false)', () => {
    expect(service.isMockMode).toBe(false);
  });

  it('fetches default limits via GraphQL adminDefaultLimits', async () => {
    const promise = firstValueFrom(service.getDefaultLimits());

    const req = httpMock.expectOne(environment.graphqlUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.query).toContain('adminDefaultLimits');
    req.flush({
      data: {
        adminDefaultLimits: [
          {
            roadType: 'AUTOROUTE',
            limitKmh: 110,
            updatedBy: '00000000-0000-0000-0000-000000000000',
            updatedAt: '2026-12-20T08:00:00Z',
          },
        ],
      },
    });

    const defaults = await promise;
    expect(defaults).toHaveLength(1);
    expect(defaults[0].roadType).toBe('AUTOROUTE');
    expect(defaults[0].limitKmh).toBe(110);
  });

  it('loads road segments, overrides, and defaults via gateway and resolves provenance', async () => {
    const promise = firstValueFrom(
      service.getSegmentsInBbox({ minLat: 3.85, minLng: 11.5, maxLat: 3.88, maxLng: 11.53 }),
    );

    const reqs = httpMock.match(environment.graphqlUrl);
    expect(reqs).toHaveLength(3);

    const searchReq = reqs.find((r) => r.request.body.query.includes('adminRoadSegments'))!;
    const overridesReq = reqs.find((r) =>
      r.request.body.query.includes('adminSpeedLimitOverrides'),
    )!;
    const defaultsReq = reqs.find((r) => r.request.body.query.includes('adminDefaultLimits'))!;

    searchReq.flush({
      data: {
        adminRoadSegments: {
          segments: [
            {
              id: 'seg-1',
              osmWayId: 12345,
              name: 'Boulevard du 20 Mai',
              roadType: 'PRIMAIRE',
              oneWay: false,
              osmLimitKmh: 50,
              activeOverrideKmh: 40,
              geometry: [
                { latitude: 3.86, longitude: 11.51 },
                { latitude: 3.87, longitude: 11.52 },
              ],
            },
          ],
          totalElements: 1,
          page: 0,
          size: 100,
          available: true,
        },
      },
    });
    overridesReq.flush({
      data: {
        adminSpeedLimitOverrides: {
          overrides: [
            {
              id: 'ovr-1',
              segmentId: 'seg-1',
              limitKmh: 40,
              active: true,
              reason: 'Zone piétonne',
              createdBy: 'admin-1',
              createdAt: '2026-12-22T09:00:00Z',
            },
          ],
          totalElements: 1,
          page: 0,
          size: 100,
        },
      },
    });
    defaultsReq.flush({
      data: {
        adminDefaultLimits: [
          {
            roadType: 'PRIMAIRE',
            limitKmh: 90,
            updatedBy: 'system',
            updatedAt: '2026-12-20T08:00:00Z',
          },
        ],
      },
    });

    const segments = await promise;
    expect(segments).toHaveLength(1);
    expect(segments[0].source).toBe('ADMIN');
    expect(segments[0].effectiveLimitKmh).toBe(40);
    expect(segments[0].override?.id).toBe('ovr-1');
  });

  it('sends multipart REST import request with file and format and maps backend errors', async () => {
    const file = new File(['segmentId,limitKmh\nseg-1,40'], 'limites.csv', { type: 'text/csv' });
    const promise = firstValueFrom(service.importSpeedLimits(file));

    const req = httpMock.expectOne(`${environment.navigationRestUrl}/speed-limits/import`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBe(true);
    expect((req.request.body as FormData).get('format')).toBe('CSV');

    req.flush({
      imported: 1,
      rejected: 1,
      errors: [{ ligne: 3, motif: 'Tronçon introuvable' }],
    });

    const report = await promise;
    expect(report.applied).toBe(1);
    expect(report.rejected).toBe(1);
    expect(report.total).toBe(2);
    expect(report.errors[0]).toEqual({
      line: 3,
      identifier: 'Ligne 3',
      message: 'Tronçon introuvable',
    });
  });
});
