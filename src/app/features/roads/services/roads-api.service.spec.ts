import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it, beforeEach } from 'vitest';
import { RoadsApiService } from './roads-api.service';
import { MockRoadsStore } from './mock-roads.store';

describe('RoadsApiService (mode simulé)', () => {
  let service: RoadsApiService;
  let store: MockRoadsStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RoadsApiService);
    store = TestBed.inject(MockRoadsStore);
    store.reset();
  });

  it('returns default limits matching the 8 backend road types', async () => {
    const defaults = await firstValueFrom(service.getDefaultLimits());
    expect(defaults).toHaveLength(8);
    expect(defaults.find((d) => d.roadType === 'AUTOROUTE')?.limitKmh).toBe(110);
    expect(defaults.find((d) => d.roadType === 'ZONE_DE_RENCONTRE')?.limitKmh).toBe(20);
  });

  it('updates a segment speed limit and refreshes the unreliable list', async () => {
    const before = await firstValueFrom(service.getUnreliableSegments(0, 50));
    const target = before.content[0];
    expect(target).toBeDefined();

    const updated = await firstValueFrom(
      service.setSpeedLimit({
        segmentId: target.id,
        limitKmh: 30,
        reason: 'Correction depuis les tests',
      }),
    );
    expect(updated.source).toBe('ADMIN');
    expect(updated.effectiveLimitKmh).toBe(30);

    const after = await firstValueFrom(service.getUnreliableSegments(0, 50));
    expect(after.totalElements).toBe(before.totalElements - 1);
  });
});
