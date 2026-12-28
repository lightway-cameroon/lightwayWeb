import { decodeJwtPayload, extractRole } from './jwt';

/** Construit un faux JWT (signature non vérifiée côté front). */
function fakeJwt(payload: Record<string, unknown>): string {
  const b64 = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `header.${b64}.signature`;
}

describe('jwt utils', () => {
  it('decodeJwtPayload retourne le payload', () => {
    expect(decodeJwtPayload(fakeJwt({ sub: '42' }))).toEqual({ sub: '42' });
  });

  it('decodeJwtPayload retourne null pour un token invalide', () => {
    expect(decodeJwtPayload('pas-un-jwt')).toBeNull();
  });

  it('extractRole lit le claim role', () => {
    expect(extractRole(fakeJwt({ role: 'ADMINISTRATEUR' }))).toBe('ADMINISTRATEUR');
  });

  it('extractRole retire le préfixe ROLE_ des authorities', () => {
    expect(extractRole(fakeJwt({ authorities: ['ROLE_CONDUCTEUR'] }))).toBe('CONDUCTEUR');
  });
});
