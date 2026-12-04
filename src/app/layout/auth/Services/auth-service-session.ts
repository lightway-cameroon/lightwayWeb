import { computed, Service, signal } from '@angular/core';
import { TokensResponse } from '../models/auth.token.Response';

const ACCESS_TOKEN_KEY = 'lightway_access_token';
const REFRESH_TOKEN_KEY = 'lightway_refresh_token';
const USER_PROFILE_KEY = 'lightway_user_profile';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  initials: string;
}

type TokensWithOptionalUser = TokensResponse & {
  name?: string;
  email?: string;
  user?: { id?: string | number; name?: string; email?: string };
};

@Service()
export class AuthServiceSession {
  private readonly accessTokenSignal = signal<string | null>(this.readStorage(ACCESS_TOKEN_KEY));
  private readonly refreshTokenSignal = signal<string | null>(this.readStorage(REFRESH_TOKEN_KEY));
  private readonly storedProfileSignal = signal<Partial<SessionUser> | null>(
    this.readStoredProfile(),
  );

  readonly accessToken = this.accessTokenSignal.asReadonly();
  readonly refreshToken = this.refreshTokenSignal.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this.accessTokenSignal()));

  readonly currentUser = computed<SessionUser>(() => {
    const token = this.accessTokenSignal();
    const stored = this.storedProfileSignal();

    if (!token) {
      return { id: '', name: 'Utilisateur', email: '', initials: 'U' };
    }

    const payload = this.decodeJwtPayload(token);
    const rawSub =
      typeof payload['sub'] === 'string' || typeof payload['sub'] === 'number'
        ? String(payload['sub'])
        : '';

    const id =
      stored?.id ||
      this.pickString(payload, ['userId', 'id']) ||
      (this.looksLikeId(rawSub) ? rawSub : '');

    const email =
      stored?.email ||
      this.pickString(payload, ['email', 'mail', 'upn']) ||
      (rawSub.includes('@') ? rawSub : '');

    const firstLast = [
      this.pickString(payload, ['given_name', 'firstName', 'prenom']),
      this.pickString(payload, ['family_name', 'lastName', 'nom']),
    ]
      .filter(Boolean)
      .join(' ');

    const jwtName =
      this.pickString(payload, [
        'name',
        'fullName',
        'full_name',
        'username',
        'preferred_username',
      ]) || firstLast;

    const safeSubName = rawSub && !this.looksLikeId(rawSub) && !rawSub.includes('@') ? rawSub : '';

    const name =
      stored?.name || jwtName || safeSubName || this.nameFromEmail(email) || 'Utilisateur';

    return {
      id,
      name,
      email,
      initials: this.computeInitials(name, email),
    };
  });

  setTokens(tokens: TokensWithOptionalUser, remember?: boolean, fallbackEmail?: string): void {
    if (typeof window === 'undefined') return;

    const previousRemember = localStorage.getItem(ACCESS_TOKEN_KEY) !== null;
    const useLocalStorage = remember ?? previousRemember;
    const storage = useLocalStorage ? localStorage : sessionStorage;
    const previousProfile = this.storedProfileSignal() ?? {};

    this.clearStorage();

    if (tokens.accessToken) {
      storage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
      this.accessTokenSignal.set(tokens.accessToken);
    }
    if (tokens.refreshToken) {
      storage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
      this.refreshTokenSignal.set(tokens.refreshToken);
    }

    const nextId = tokens.user?.id !== undefined ? String(tokens.user.id) : previousProfile.id;
    const nextName = tokens.user?.name?.trim() || tokens.name?.trim() || previousProfile.name;
    const nextEmail =
      tokens.user?.email?.trim() || tokens.email?.trim() || fallbackEmail || previousProfile.email;

    if (nextId || nextName || nextEmail) {
      const profile: Partial<SessionUser> = {
        id: nextId,
        name: nextName,
        email: nextEmail,
      };
      storage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
      this.storedProfileSignal.set(profile);
    }
  }

  setUserProfile(profile: Partial<SessionUser>): void {
    if (typeof window === 'undefined') return;
    const merged = { ...(this.storedProfileSignal() ?? {}), ...profile };
    const useLocalStorage = localStorage.getItem(ACCESS_TOKEN_KEY) !== null;
    const storage = useLocalStorage ? localStorage : sessionStorage;
    storage.setItem(USER_PROFILE_KEY, JSON.stringify(merged));
    this.storedProfileSignal.set(merged);
  }

  clearSession(): void {
    this.clearStorage();
    this.accessTokenSignal.set(null);
    this.refreshTokenSignal.set(null);
    this.storedProfileSignal.set(null);
  }

  private clearStorage(): void {
    if (typeof window === 'undefined') return;
    [ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, USER_PROFILE_KEY].forEach((k) => {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    });
  }

  private readStorage(key: string): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(key) ?? sessionStorage.getItem(key);
  }

  private readStoredProfile(): Partial<SessionUser> | null {
    const raw = this.readStorage(USER_PROFILE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Partial<SessionUser>;
    } catch {
      return null;
    }
  }

  private decodeJwtPayload(token: string): Record<string, unknown> {
    try {
      const base64Url = token.split('.')[1];
      if (!base64Url) return {};
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  private pickString(obj: Record<string, unknown>, keys: string[]): string {
    for (const k of keys) {
      const val = obj[k];
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
    return '';
  }

  private looksLikeId(value: string): boolean {
    if (!value) return false;
    return (
      /^\d+$/.test(value) ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(value) ||
      /^[0-9a-f]{24}$/i.test(value)
    );
  }

  private nameFromEmail(email: string): string {
    if (!email.includes('@')) return '';
    return email
      .split('@')[0]
      .split(/[._-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  private computeInitials(name: string, email: string): string {
    const parts = name.split(' ').filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    if (parts.length === 1 && parts[0].length >= 2) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (email.slice(0, 2) || 'U').toUpperCase();
  }
}
