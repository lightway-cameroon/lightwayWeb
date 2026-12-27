import { beforeEach, describe, expect, it } from 'vitest';
import { MockRoadsStore } from './mock-roads.store';

describe('MockRoadsStore', () => {
  let store: MockRoadsStore;

  beforeEach(() => {
    store = new MockRoadsStore();
  });

  it('includes all four provenance sources in the initial dataset', () => {
    const sources = new Set(store.getAllSegments().map((s) => s.source));
    expect(sources.has('ADMIN')).toBe(true);
    expect(sources.has('OSM')).toBe(true);
    expect(sources.has('DEFAULT')).toBe(true);
    expect(sources.has('UNKNOWN')).toBe(true);
  });

  it('filters segments by bounding box, road type, and provenance', () => {
    const yaoundeBbox = { minLat: 3.82, minLng: 11.49, maxLat: 3.9, maxLng: 11.55 };
    const allInYaounde = store.getSegmentsInBbox(yaoundeBbox);
    expect(allInYaounde.length).toBeGreaterThan(5);
    expect(allInYaounde.every((s) => s.zoneId === 'zone-yaounde-centre')).toBe(true);

    const adminOnly = store.getSegmentsInBbox(yaoundeBbox, { sources: ['ADMIN'] });
    expect(adminOnly.length).toBeGreaterThan(0);
    expect(adminOnly.every((s) => s.source === 'ADMIN')).toBe(true);
  });

  it('applies and disables manual admin overrides while respecting fallback priority', () => {
    const updated = store.setSpeedLimit(
      { segmentId: 'seg-yde-003', limitKmh: 45, reason: 'Vérification terrain' },
      'admin@lightway.cm',
    );
    expect(updated.source).toBe('ADMIN');
    expect(updated.reliability).toBe('HIGH');
    expect(updated.effectiveLimitKmh).toBe(45);

    const disabled = store.disableSpeedLimit(
      { segmentId: 'seg-yde-003', reason: 'Fin des travaux' },
      'admin@lightway.cm',
    );
    expect(disabled.source).toBe('DEFAULT');
    expect(disabled.reliability).toBe('LOW');
    expect(disabled.override?.active).toBe(false);
  });

  it('propagates default limit updates to segments using DEFAULT provenance', () => {
    store.setDefaultLimit({ roadType: 'PRIMAIRE', limitKmh: 80 }, 'admin@lightway.cm');
    const seg = store.getSegmentById('seg-yde-003');
    expect(seg?.source).toBe('DEFAULT');
    expect(seg?.effectiveLimitKmh).toBe(80);
  });

  it('paginates unreliable segments (DEFAULT and UNKNOWN only)', () => {
    const page0 = store.getUnreliableSegments(0, 5);
    expect(page0.content).toHaveLength(5);
    expect(
      page0.content.every((s) => s.source === 'DEFAULT' || s.source === 'UNKNOWN'),
    ).toBe(true);
    expect(page0.totalPages).toBeGreaterThan(1);
    expect(page0.content[0].source).toBe('UNKNOWN');
  });

  it('imports valid CSV rows and reports unknown segment IDs line by line', () => {
    const csv = [
      'segmentId,osmWayId,limitKmh,reason',
      'seg-yde-008,24108018,35,Sécurisation du carrefour',
      'seg-missing,99999999,50,Introuvable',
    ].join('\n');

    const report = store.importFromContent('batch.csv', csv, 'admin@lightway.cm');
    expect(report.total).toBe(2);
    expect(report.applied).toBe(1);
    expect(report.rejected).toBe(1);
    expect(report.errors[0].line).toBe(3);

    const updated = store.getSegmentById('seg-yde-008');
    expect(updated?.source).toBe('ADMIN');
    expect(updated?.effectiveLimitKmh).toBe(35);
  });
});
