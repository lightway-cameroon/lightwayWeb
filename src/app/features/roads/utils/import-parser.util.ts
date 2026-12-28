import {
  ImportErrorRow,
  ImportFileFormat,
  ParsedImportRecord,
} from '../models/road.models';

export const MIN_SPEED_LIMIT_KMH = 10;
export const MAX_SPEED_LIMIT_KMH = 150;

export interface ImportParseOutput {
  readonly format: ImportFileFormat;
  readonly total: number;
  readonly records: readonly ParsedImportRecord[];
  readonly errors: readonly ImportErrorRow[];
}

export function detectImportFormat(fileName: string): ImportFileFormat | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.csv')) return 'CSV';
  if (lower.endsWith('.geojson') || lower.endsWith('.json')) return 'GEOJSON';
  return null;
}

function validateRecord(
  line: number,
  rawSegmentId: unknown,
  rawOsmWayId: unknown,
  rawLimit: unknown,
  rawReason: unknown,
): { record?: ParsedImportRecord; error?: ImportErrorRow } {
  const segmentId = typeof rawSegmentId === 'string' && rawSegmentId.trim() ? rawSegmentId.trim() : undefined;
  const osmWayStr =
    rawOsmWayId === null || rawOsmWayId === undefined ? '' : String(rawOsmWayId).trim();
  const osmWayId = osmWayStr ? Number(osmWayStr) : undefined;
  const identifier = segmentId ?? (osmWayStr || '–');

  if (!segmentId && (osmWayId === undefined || !Number.isInteger(osmWayId) || osmWayId <= 0)) {
    return {
      error: {
        line,
        identifier,
        message: 'Identifiant manquant ou invalide (segmentId ou osmWayId requis).',
      },
    };
  }

  const limitNum = Number(String(rawLimit ?? '').trim());
  if (!Number.isInteger(limitNum) || limitNum < MIN_SPEED_LIMIT_KMH || limitNum > MAX_SPEED_LIMIT_KMH) {
    return {
      error: {
        line,
        identifier,
        message: `Limite invalide (« ${String(rawLimit ?? '')} ») : entier entre ${MIN_SPEED_LIMIT_KMH} et ${MAX_SPEED_LIMIT_KMH} km/h attendu.`,
      },
    };
  }

  const reason = typeof rawReason === 'string' ? rawReason.trim() : '';
  if (!reason || reason.length < 3) {
    return {
      error: {
        line,
        identifier,
        message: 'Motif obligatoire (3 caractères minimum).',
      },
    };
  }

  return {
    record: {
      line,
      segmentId,
      osmWayId,
      limitKmh: limitNum,
      reason,
    },
  };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvSpeedLimits(content: string): ImportParseOutput {
  const rawLines = content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim());

  const nonEmpty = rawLines
    .map((text, index) => ({ text, lineNumber: index + 1 }))
    .filter((entry) => entry.text.length > 0);

  if (nonEmpty.length === 0) {
    return {
      format: 'CSV',
      total: 0,
      records: [],
      errors: [{ line: 1, identifier: '–', message: 'Le fichier CSV est vide.' }],
    };
  }

  const headerLine = nonEmpty[0].text;
  const delimiter = headerLine.includes(';') ? ';' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase());

  const segIdx = headers.findIndex((h) => h === 'segmentid' || h === 'segment_id');
  const osmIdx = headers.findIndex((h) => h === 'osmwayid' || h === 'osm_way_id' || h === 'osmid');
  const limitIdx = headers.findIndex((h) => h === 'limitkmh' || h === 'limit_kmh' || h === 'maxspeed');
  const reasonIdx = headers.findIndex((h) => h === 'reason' || h === 'motif');

  if ((segIdx === -1 && osmIdx === -1) || limitIdx === -1 || reasonIdx === -1) {
    return {
      format: 'CSV',
      total: 0,
      records: [],
      errors: [
        {
          line: nonEmpty[0].lineNumber,
          identifier: 'En-tête',
          message:
            'Colonnes requises manquantes : (segmentId ou osmWayId), limitKmh, reason.',
        },
      ],
    };
  }

  const records: ParsedImportRecord[] = [];
  const errors: ImportErrorRow[] = [];

  for (let i = 1; i < nonEmpty.length; i++) {
    const entry = nonEmpty[i];
    const cols = splitCsvLine(entry.text, delimiter);
    const result = validateRecord(
      entry.lineNumber,
      segIdx >= 0 ? cols[segIdx] : undefined,
      osmIdx >= 0 ? cols[osmIdx] : undefined,
      cols[limitIdx],
      cols[reasonIdx],
    );
    if (result.record) records.push(result.record);
    if (result.error) errors.push(result.error);
  }

  return {
    format: 'CSV',
    total: nonEmpty.length - 1,
    records,
    errors,
  };
}

export function parseGeoJsonSpeedLimits(content: string): ImportParseOutput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch {
    return {
      format: 'GEOJSON',
      total: 0,
      records: [],
      errors: [{ line: 1, identifier: 'JSON', message: 'Syntaxe JSON/GeoJSON invalide.' }],
    };
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as Record<string, unknown>)['type'] !== 'FeatureCollection' ||
    !Array.isArray((parsed as Record<string, unknown>)['features'])
  ) {
    return {
      format: 'GEOJSON',
      total: 0,
      records: [],
      errors: [
        {
          line: 1,
          identifier: 'GeoJSON',
          message: 'Un objet FeatureCollection contenant un tableau features est attendu.',
        },
      ],
    };
  }

  const features = (parsed as { features: unknown[] }).features;
  const records: ParsedImportRecord[] = [];
  const errors: ImportErrorRow[] = [];

  features.forEach((feat, index) => {
    const line = index + 1;
    if (!feat || typeof feat !== 'object') {
      errors.push({ line, identifier: `#${line}`, message: 'Entité GeoJSON invalide.' });
      return;
    }
    const props = (feat as Record<string, unknown>)['properties'];
    if (!props || typeof props !== 'object') {
      errors.push({
        line,
        identifier: `#${line}`,
        message: 'Propriétés (properties) manquantes sur cette entité.',
      });
      return;
    }
    const p = props as Record<string, unknown>;
    const result = validateRecord(
      line,
      p['segmentId'] ?? p['segment_id'],
      p['osmWayId'] ?? p['osm_way_id'],
      p['limitKmh'] ?? p['limit_kmh'] ?? p['maxspeed'],
      p['reason'] ?? p['motif'],
    );
    if (result.record) records.push(result.record);
    if (result.error) errors.push(result.error);
  });

  return {
    format: 'GEOJSON',
    total: features.length,
    records,
    errors,
  };
}

export const SAMPLE_CSV_TEMPLATE = `segmentId,osmWayId,limitKmh,reason
seg-yde-003,24108013,50,Validation terrain avenue Charles de Gaulle
seg-yde-006,24108016,40,Rue étroite à forte circulation piétonne
seg-inconnu,99999999,60,Exemple de ligne rejetée (tronçon introuvable)
seg-dla-003,31004003,250,Exemple de ligne rejetée (limite hors plage)
`;

export const SAMPLE_GEOJSON_TEMPLATE = JSON.stringify(
  {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: null,
        properties: {
          segmentId: 'seg-yde-012',
          osmWayId: 24108022,
          limitKmh: 30,
          reason: 'Zone résidentielle proche école à Tsinga',
        },
      },
      {
        type: 'Feature',
        geometry: null,
        properties: {
          osmWayId: 31004004,
          limitKmh: 50,
          reason: 'Mise à jour panneau Avenue de la République',
        },
      },
    ],
  },
  null,
  2,
);
