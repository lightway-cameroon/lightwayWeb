import { HttpErrorResponse } from '@angular/common/http';
import { GraphQLError } from '../graphql/graphql.service';

/** Messages par `extensions.reason` (le plus précis, prioritaire). */
const REASON_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Adresse e-mail ou mot de passe incorrect.',
  ACCOUNT_SUSPENDED: 'Votre compte est suspendu. Contactez un administrateur.',
  ACCOUNT_DELETED: "Ce compte n'existe plus.",
  TOKEN_EXPIRED: 'Votre session a expiré. Reconnectez-vous.',
};

/** Messages par `extensions.code` (repli). */
const CODE_MESSAGES: Record<string, string> = {
  UNAUTHENTICATED: 'Votre session a expiré. Reconnectez-vous.',
  FORBIDDEN: "Vous n'avez pas les droits pour cette action.",
  EMPTY_RESPONSE: 'Réponse vide du serveur.',
};

export function userErrorMessage(err: unknown): string {
  if (err instanceof GraphQLError) {
    const base =
      (err.reason && REASON_MESSAGES[err.reason]) ??
      CODE_MESSAGES[err.code] ??
      'Une erreur est survenue. Réessayez.';
    // Diagnostic : code et raison techniques, à retirer une fois le problème réglé
    return `${base} [${err.code}${err.reason ? ' / ' + err.reason : ''}]`;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Serveur injoignable. Vérifiez votre connexion.';
    if (err.status === 401 || err.status === 403)
      return `Vous n'avez pas les droits pour cette action. [HTTP ${err.status}]`;
    return 'Erreur serveur. Réessayez dans quelques instants.';
  }
  return 'Une erreur inattendue est survenue.';
}
