import { describe, expect, it } from 'vitest';
import {
  detectImportFormat,
  parseCsvSpeedLimits,
  parseGeoJsonSpeedLimits,
} from './import-parser.util';

describe('import-parser.util', () => {
  it('detects supported file formats', () => {
    expect(detectImportFormat('limites.csv')).toBe('CSV');
    expect(detectImportFormat('routes.GEOJSON')).toBe('GEOJSON');
    expect(detectImportFormat('export.json')).toBe('GEOJSON');
    expect(detectImportFormat('notes.txt')).toBeNull();
  });

  it('parses valid and invalid CSV rows with line numbers', () => {
    const csv = [
      'segmentId,osmWayId,limitKmh,reason',
      'seg-yde-003,24108013,50,Validation terrain',
      'seg-bad,,250,Hors plage',
      ',,40,Identifiant absent',
      'seg-yde-006,,40,ok',
    ].join('\n');

    const result = parseCsvSpeedLimits(csv);
    expect(result.format).toBe('CSV');
    expect(result.total).toBe(4);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].segmentId).toBe('seg-yde-003');
    expect(result.errors).toHaveLength(3);
    expect(result.errors.map((e) => e.line)).toEqual([3, 4, 5]);
  });

  it('supports semicolon-delimited CSV files', () => {
    const csv = 'osmWayId;limitKmh;reason\n24108013;60;Panneau vérifié';
    const result = parseCsvSpeedLimits(csv);
    expect(result.errors).toHaveLength(0);
    expect(result.records).toEqual([
      { line: 2, segmentId: undefined, osmWayId: 24108013, limitKmh: 60, reason: 'Panneau vérifié' },
    ]);
  });

  it('reports missing CSV headers clearly', () => {
    const result = parseCsvSpeedLimits('foo,bar\n1,2');
    expect(result.records).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].identifier).toBe('En-tête');
  });

  it('parses valid and invalid GeoJSON FeatureCollection entries', () => {
    const geojson = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: null,
          properties: { segmentId: 'seg-yde-012', limitKmh: 30, reason: 'École à proximité' },
        },
        {
          type: 'Feature',
          geometry: null,
          properties: { osmWayId: 31004004, limitKmh: 3, reason: 'Trop faible' },
        },
      ],
    });

    const result = parseGeoJsonSpeedLimits(geojson);
    expect(result.format).toBe('GEOJSON');
    expect(result.total).toBe(2);
    expect(result.records).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].line).toBe(2);
  });

  it('rejects malformed JSON syntax', () => {
    const result = parseGeoJsonSpeedLimits('{invalid');
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].identifier).toBe('JSON');
  });
});
