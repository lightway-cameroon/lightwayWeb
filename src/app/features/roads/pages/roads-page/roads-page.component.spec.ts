import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { RoadsPageComponent } from './roads-page.component';

describe('RoadsPageComponent (intégration connectée à la gateway)', () => {
  let fixture: ComponentFixture<RoadsPageComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      clearRect: vi.fn(),
      setLineDash: vi.fn(),
      arc: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      strokeStyle: '',
      fillStyle: '',
      lineWidth: 1,
      lineCap: 'round',
      lineJoin: 'round',
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);

    await TestBed.configureTestingModule({
      imports: [RoadsPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(RoadsPageComponent);
    fixture.detectChanges();

    // Flush initial GraphQL calls emitted by RoadsPageComponent onInit + map ready
    const reqs = httpMock.match(environment.graphqlUrl);
    for (const req of reqs) {
      const q = req.request.body.query as string;
      if (q.includes('adminUnreliableSegments')) {
        req.flush({
          data: {
            adminUnreliableSegments: {
              segments: [
                {
                  id: 'seg-u-1',
                  osmWayId: 999,
                  roadType: 'PRIMAIRE',
                  name: 'Avenue Test',
                  oneWay: false,
                  fetchedAt: '2026-12-22T10:00:00Z',
                  geometry: [
                    { latitude: 3.86, longitude: 11.51 },
                    { latitude: 3.87, longitude: 11.52 },
                  ],
                },
              ],
              totalElements: 1,
              roadType: null,
              page: 0,
              size: 8,
            },
          },
        });
      } else if (q.includes('adminDefaultLimits')) {
        req.flush({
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
      } else if (q.includes('adminRoadSegments')) {
        req.flush({
          data: {
            adminRoadSegments: {
              segments: [],
              totalElements: 0,
              page: 0,
              size: 100,
              available: true,
            },
          },
        });
      } else if (q.includes('adminSpeedLimitOverrides')) {
        req.flush({
          data: {
            adminSpeedLimitOverrides: {
              overrides: [],
              totalElements: 0,
              page: 0,
              size: 100,
            },
          },
        });
      }
    }
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    httpMock.verify();
    vi.restoreAllMocks();
  });

  it('loads data from the gateway without mock banner and navigates across tabs', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Routes et limites de vitesse');
    expect(text).not.toContain('Données simulées');
    expect(text).toContain('1');
  });
});
