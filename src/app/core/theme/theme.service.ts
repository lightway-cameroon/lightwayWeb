import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly systemDark = signal(false);
  readonly mode = signal<ThemeMode>(this.readStoredMode());

  readonly isDark = computed(() => {
    const m = this.mode();
    return m === 'dark' || (m === 'system' && this.systemDark());
  });

  constructor() {
    if (this.isBrowser) {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      this.systemDark.set(media.matches);
      media.addEventListener('change', (e) => this.systemDark.set(e.matches));
    }

    // Applique automatiquement la classe .dark sur <html> et sauvegarde le choix
    effect(() => {
      if (!this.isBrowser) return;

      const dark = this.isDark();
      this.doc.documentElement.classList.toggle('dark', dark);
      localStorage.setItem(STORAGE_KEY, this.mode());
    });
  }

  setMode(mode: ThemeMode) {
    this.mode.set(mode);
  }

  toggle() {
    this.mode.set(this.isDark() ? 'light' : 'dark');
  }

  private readStoredMode(): ThemeMode {
    if (!this.isBrowser) return 'system';
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
  }
}
