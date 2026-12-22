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
 * Retourne le rôle porté par le token (claim `role`, ou premier `authorities` sans préfixe ROLE_).
 * Ne fait que de l'affichage/routage : la sécurité réelle reste côté Gateway.
 */
export function extractRole(token: string): string | null {
                                            const payload = decodeJwtPayload(token);
                                            if (!payload) return null;

                                            if (typeof payload['role'] === 'string') return payload['role'];

                                            const authorities = payload['authorities'];
                                            if (Array.isArray(authorities) && typeof authorities[0] === 'string') {
                                            return authorities[0].replace('ROLE_', '');
                                          }
                                            return null;
                                          }
