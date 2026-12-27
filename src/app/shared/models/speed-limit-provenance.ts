export type LimitSource = 'ADMIN' | 'OSM' | 'DEFAULT' | 'UNKNOWN';
export type Reliability = 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';

export type RoadType =
  | 'AUTOROUTE'
  | 'ROUTE_NATIONALE'
  | 'PRIMAIRE'
  | 'SECONDAIRE'
  | 'TERTIAIRE'
  | 'NON_CLASSEE'
  | 'RESIDENTIELLE'
  | 'ZONE_DE_RENCONTRE';

export interface ProvenanceStyle {
  readonly source: LimitSource;
  readonly label: string;
  readonly description: string;
  readonly color: string;
  readonly dashArray?: string;
  readonly badgeBgClass: string;
  readonly badgeTextClass: string;
  readonly borderClass: string;
  readonly reliability: Reliability;
}

/**
 * Code visuel unique des provenances de limites de vitesse (cf. §2.3 du backlog).
 * Partagé entre les cartes Leaflet, légendes, fiches et tableaux.
 */
export const PROVENANCE_STYLES: Record<LimitSource, ProvenanceStyle> = {
  ADMIN: {
    source: 'ADMIN',
    label: 'Admin',
    description: 'Fixée par un administrateur (fiabilité élevée)',
    color: '#2563eb',
    badgeBgClass: 'bg-blue-500/12 dark:bg-blue-500/20',
    badgeTextClass: 'text-blue-700 dark:text-blue-300',
    borderClass: 'border-blue-500/30',
    reliability: 'HIGH',
  },
  OSM: {
    source: 'OSM',
    label: 'OSM',
    description: 'Issue d’OpenStreetMap (fiabilité moyenne)',
    color: '#16a34a',
    badgeBgClass: 'bg-green-500/12 dark:bg-green-500/20',
    badgeTextClass: 'text-green-700 dark:text-green-300',
    borderClass: 'border-green-500/30',
    reliability: 'MEDIUM',
  },
  DEFAULT: {
    source: 'DEFAULT',
    label: 'Défaut',
    description: 'Valeur par défaut selon le type de route (fiabilité faible)',
    color: '#ea580c',
    badgeBgClass: 'bg-orange-500/12 dark:bg-orange-500/20',
    badgeTextClass: 'text-orange-700 dark:text-orange-300',
    borderClass: 'border-orange-500/30',
    reliability: 'LOW',
  },
  UNKNOWN: {
    source: 'UNKNOWN',
    label: 'Inconnue',
    description: 'Limite inconnue (aucune fiabilité) : ne jamais inventer de valeur',
    color: '#6b7280',
    dashArray: '8 6',
    badgeBgClass: 'bg-slate-500/12 dark:bg-slate-500/20',
    badgeTextClass: 'text-slate-700 dark:text-slate-300',
    borderClass: 'border-dashed border-slate-500/50',
    reliability: 'NONE',
  },
};

export const ALL_LIMIT_SOURCES: readonly LimitSource[] = ['ADMIN', 'OSM', 'DEFAULT', 'UNKNOWN'];

export const ALL_ROAD_TYPES: readonly RoadType[] = [
  'AUTOROUTE',
  'ROUTE_NATIONALE',
  'PRIMAIRE',
  'SECONDAIRE',
  'TERTIAIRE',
  'NON_CLASSEE',
  'RESIDENTIELLE',
  'ZONE_DE_RENCONTRE',
];

export const ROAD_TYPE_LABELS: Record<RoadType, string> = {
  AUTOROUTE: 'Autoroute',
  ROUTE_NATIONALE: 'Route nationale',
  PRIMAIRE: 'Primaire',
  SECONDAIRE: 'Secondaire',
  TERTIAIRE: 'Tertiaire',
  NON_CLASSEE: 'Non classée',
  RESIDENTIELLE: 'Résidentielle',
  ZONE_DE_RENCONTRE: 'Zone de rencontre',
};

export const RELIABILITY_LABELS: Record<Reliability, string> = {
  HIGH: 'Élevée',
  MEDIUM: 'Moyenne',
  LOW: 'Faible',
  NONE: 'Aucune',
};

export function normalizeLimitSource(raw: string | null | undefined): LimitSource {
  switch ((raw ?? '').toUpperCase()) {
    case 'ADMIN':
      return 'ADMIN';
    case 'OSM':
      return 'OSM';
    case 'DEFAULT':
    case 'DEFAUT':
      return 'DEFAULT';
    default:
      return 'UNKNOWN';
  }
}

export function normalizeReliability(raw: string | null | undefined): Reliability {
  switch ((raw ?? '').toUpperCase()) {
    case 'HIGH':
    case 'ELEVEE':
      return 'HIGH';
    case 'MEDIUM':
    case 'MOYENNE':
      return 'MEDIUM';
    case 'LOW':
    case 'FAIBLE':
      return 'LOW';
    default:
      return 'NONE';
  }
}

export function reliabilityForSource(source: LimitSource): Reliability {
  return PROVENANCE_STYLES[source].reliability;
}

/** Formate une limite en km/h ou renvoie « – » si inconnue (ne jamais inventer). */
export function formatSpeedLimit(limitKmh: number | null | undefined): string {
  if (limitKmh === null || limitKmh === undefined || Number.isNaN(limitKmh)) {
    return '–';
  }
  return `${Math.round(limitKmh)} km/h`;
}

/** Formate une date UTC ISO 8601 en heure locale française. */
export function formatLocalDateTime(isoUtc: string | null | undefined): string {
  if (!isoUtc) return '–';
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return '–';
  return new Intl.DateTimeFormat('fr-CM', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
