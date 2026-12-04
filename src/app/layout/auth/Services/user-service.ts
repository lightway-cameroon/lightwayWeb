import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, tap, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { CreateUserRequest } from '../models/createUserRequest';
import { User } from '../../../features/dashboard/models/user.model';

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly usersApiUrl = environment.apiUrl;

  readonly users = signal<User[]>([]);
  readonly loading = signal<boolean>(false);
  readonly error = signal<string | null>(null);

  create(payload: CreateUserRequest) {
    this.loading.set(true);
    this.error.set(null);

    return this.http.post<User>(`${this.usersApiUrl}/users`, payload).pipe(
      tap((createdUser) => {
        this.users.update((list) => [createdUser, ...list]);
      }),
      catchError((err: HttpErrorResponse) => {
        const message = this.mapError(err);
        this.error.set(message);
        return throwError(() => new Error(message));
      }),
      finalize(() => this.loading.set(false)),
    );
  }

  private mapError(err: HttpErrorResponse): string {
    if (err.status === 0) {
      return 'Impossible de contacter le serveur utilisateurs.';
    }
    if (err.status === 401 || err.status === 403) {
      return 'Accès non autorisé pour créer un utilisateur.';
    }
    if (err.status === 409) {
      return 'Un utilisateur avec cet e-mail existe déjà.';
    }
    if (err.status === 400) {
      return err.error?.detail ?? 'Données utilisateur invalides.';
    }
    return 'Erreur lors de la création de l’utilisateur.';
  }
}
