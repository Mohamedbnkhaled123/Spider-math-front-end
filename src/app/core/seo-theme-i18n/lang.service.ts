import { Injectable, signal, computed, inject, PLATFORM_ID, DOCUMENT } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ViewTransitionService } from '../services/view-transition.service';

export type SupportedLanguage = 'en' | 'ar';

const INTER_FONT_LINK_ID = 'spider-font-inter';
const INTER_FONT_HREF = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap';

@Injectable({
  providedIn: 'root'
})
export class LangService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly viewTransition = inject(ViewTransitionService);

  private readonly LANG_STORAGE_KEY = 'spider_math_lang';

  // Signals
  readonly currentLang = signal<SupportedLanguage>('ar'); // Arabic as platform default
  readonly isRtl = computed(() => this.currentLang() === 'ar');
  readonly isArabic = computed(() => this.currentLang() === 'ar');
  readonly isEnglish = computed(() => this.currentLang() === 'en');

  constructor() {
    this.initializeLang();
  }

  /**
   * Sets the active language and changes document direction.
   */
  setLanguage(lang: SupportedLanguage): void {
    if (this.currentLang() !== lang) {
      this.currentLang.set(lang);
    }
    this.applyDocumentDirection(lang);

    if (isPlatformBrowser(this.platformId)) {
      try {
        if (localStorage.getItem(this.LANG_STORAGE_KEY) !== lang) {
          localStorage.setItem(this.LANG_STORAGE_KEY, lang);
        }
      } catch (err) {
        console.warn('[LangService] LocalStorage write error:', err);
      }
    }
  }

  /**
   * Toggles between English and Arabic with a smooth 0.5s crossfade View Transition.
   */
  toggleLanguage(onApplied?: (lang: SupportedLanguage) => void): void {
    const nextLang: SupportedLanguage = this.currentLang() === 'en' ? 'ar' : 'en';
    this.viewTransition.run(() => {
      this.setLanguage(nextLang);
      onApplied?.(nextLang);
    });
  }

  private initializeLang(): void {
    let initialLang: SupportedLanguage = 'ar';

    if (isPlatformBrowser(this.platformId)) {
      try {
        const stored = localStorage.getItem(this.LANG_STORAGE_KEY) as SupportedLanguage | null;
        if (stored === 'ar' || stored === 'en') {
          initialLang = stored;
        }
      } catch {
        initialLang = 'ar';
      }
    }

    this.setLanguage(initialLang);
  }

  private applyDocumentDirection(lang: SupportedLanguage): void {
    const root = this.document.documentElement;
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    if (root.getAttribute('dir') !== dir) {
      root.setAttribute('dir', dir);
    }
    if (root.getAttribute('lang') !== lang) {
      root.setAttribute('lang', lang);
    }
    if (dir === 'ltr' && isPlatformBrowser(this.platformId)) {
      this.ensureInterFontLoaded();
    }
  }

  private ensureInterFontLoaded(): void {
    if (this.document.getElementById(INTER_FONT_LINK_ID)) return;
    const head = this.document.head;
    if (!head) return;
    const link = this.document.createElement('link');
    link.id = INTER_FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = INTER_FONT_HREF;
    head.appendChild(link);
  }
}
