import { describe, expect, it } from 'vitest';
import {
  PROVENANCE_STYLES,
  formatLocalDateTime,
  formatSpeedLimit,
  normalizeLimitSource,
  normalizeReliability,
} from './speed-limit-provenance';

describe('speed-limit-provenance', () => {
  it('exposes the shared visual color code from the specification', () => {
    expect(PROVENANCE_STYLES.ADMIN.color).toBe('#2563eb');
    expect(PROVENANCE_STYLES.OSM.color).toBe('#16a34a');
    expect(PROVENANCE_STYLES.DEFAULT.color).toBe('#ea580c');
    expect(PROVENANCE_STYLES.UNKNOWN.color).toBe('#6b7280');
    expect(PROVENANCE_STYLES.UNKNOWN.dashArray).toBeTruthy();
  });

  it('normalizes English and French backend enum values', () => {
    expect(normalizeLimitSource('ADMIN')).toBe('ADMIN');
    expect(normalizeLimitSource('OSM')).toBe('OSM');
    expect(normalizeLimitSource('DEFAUT')).toBe('DEFAULT');
    expect(normalizeLimitSource('DEFAULT')).toBe('DEFAULT');
    expect(normalizeLimitSource('INCONNUE')).toBe('UNKNOWN');
    expect(normalizeLimitSource(null)).toBe('UNKNOWN');

    expect(normalizeReliability('ELEVEE')).toBe('HIGH');
    expect(normalizeReliability('HIGH')).toBe('HIGH');
    expect(normalizeReliability('MOYENNE')).toBe('MEDIUM');
    expect(normalizeReliability('FAIBLE')).toBe('LOW');
    expect(normalizeReliability('AUCUNE')).toBe('NONE');
    expect(normalizeReliability(undefined)).toBe('NONE');
  });

  it('never invents a value when formatting unknown speed limits', () => {
    expect(formatSpeedLimit(null)).toBe('–');
    expect(formatSpeedLimit(undefined)).toBe('–');
    expect(formatSpeedLimit(Number.NaN)).toBe('–');
    expect(formatSpeedLimit(50)).toBe('50 km/h');
    expect(formatSpeedLimit(89.6)).toBe('90 km/h');
  });

  it('formats valid ISO UTC dates into non-empty local strings', () => {
    expect(formatLocalDateTime(null)).toBe('–');
    expect(formatLocalDateTime('invalid')).toBe('–');
    expect(formatLocalDateTime('2026-12-21T06:30:00Z')).not.toBe('–');
  });
});
