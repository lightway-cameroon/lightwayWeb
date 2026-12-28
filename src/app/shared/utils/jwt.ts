/**
 * Décode le payload d'un JWT (sans vérifier la signature).
 * Retourne null si le token est mal formé.
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const segment = token.split('.')[1];
    if (!segment) return null;

    let base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    base64 = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');

    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Retourne le rôle porté par le token :
 * - claim `role` (string),
 * - sinon premier élément de `roles` ou `authorities` (préfixe ROLE_ retiré).
 * Ne sert qu'à l'affichage/routage : la sécurité réelle reste côté backend.
 */
export function extractRole(token: string): string | null {
  return extractRoles(token)[0] ?? null;
}

/** Retourne tous les rôles portés par le token (claims `role`, `roles`, `authorities`). */
export function extractRoles(token: string): string[] {
  const payload = decodeJwtPayload(token);
  if (!payload) return [];

  if (typeof payload['role'] === 'string') return [payload['role']];

  for (const claim of ['roles', 'authorities']) {
    const list = payload[claim];
    if (Array.isArray(list)) {
      return list
        .filter((r): r is string => typeof r === 'string')
        .map((r) => r.replace(/^ROLE_/, ''));
    }
  }
  return [];
}
