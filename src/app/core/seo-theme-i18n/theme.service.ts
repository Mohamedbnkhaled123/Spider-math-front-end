import { Injectable, signal, computed, inject, PLATFORM_ID, DOCUMENT } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ViewTransitionService } from '../services/view-transition.service';

export type AppTheme = 'light' | 'dark';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly viewTransition = inject(ViewTransitionService);
  private readonly THEME_STORAGE_KEY = 'spider_math_theme_v3';

  // Signals
  readonly currentTheme = signal<AppTheme>('dark');
  readonly isDark = computed(() => this.currentTheme() === 'dark');

  constructor() {
    this.initializeTheme();
  }

  /**
   * Sets the theme explicitly.
   */
  setTheme(theme: AppTheme): void {
    if (this.currentTheme() !== theme) {
      this.currentTheme.set(theme);
    }
    this.applyThemeToDom(theme);

    if (isPlatformBrowser(this.platformId)) {
      try {
        if (localStorage.getItem(this.THEME_STORAGE_KEY) !== theme) {
          localStorage.setItem(this.THEME_STORAGE_KEY, theme);
        }
      } catch (err) {
        console.warn('[ThemeService] LocalStorage write error:', err);
      }
    }
  }

  /**
   * Toggles between light and dark themes with a smooth 0.5s crossfade View Transition.
   */
  toggleTheme(): void {
    const nextTheme: AppTheme = this.currentTheme() === 'light' ? 'dark' : 'light';
    this.viewTransition.run(() => this.setTheme(nextTheme));
  }

  private initializeTheme(): void {
    if (isPlatformBrowser(this.platformId)) {
      try {
        const storedTheme = localStorage.getItem(this.THEME_STORAGE_KEY) as AppTheme | null;
        if (storedTheme === 'dark' || storedTheme === 'light') {
          this.setTheme(storedTheme);
          return;
        }

        // Default to dark luxury academic theme as in official platform mockups
        this.setTheme('dark');
      } catch {
        this.setTheme('dark');
      }
    } else {
      this.applyThemeToDom('dark');
    }
  }

  private applyThemeToDom(theme: AppTheme): void {
    const root = this.document.documentElement;
    if (root.getAttribute('data-theme') !== theme) {
      root.setAttribute('data-theme', theme);
    }
    if (theme === 'dark') {
      if (!root.classList.contains('dark')) {
        root.classList.add('dark');
      }
      if (root.classList.contains('light')) {
        root.classList.remove('light');
      }
    } else {
      if (root.classList.contains('dark')) {
        root.classList.remove('dark');
      }
      if (!root.classList.contains('light')) {
        root.classList.add('light');
      }
    }
  }
}
