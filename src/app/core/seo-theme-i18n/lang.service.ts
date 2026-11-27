import { Injectable, signal, computed, inject, PLATFORM_ID, DOCUMENT } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { TranslocoService } from '@jsverse/transloco';

export type SupportedLanguage = 'en' | 'ar';

@Injectable({
  providedIn: 'root'
})
export class LangService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly translocoService = inject(TranslocoService, { optional: true });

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
   * Sets the active language, updates Transloco and changes document direction.
   */
  setLanguage(lang: SupportedLanguage): void {
    if (this.currentLang() !== lang) {
      this.currentLang.set(lang);
    }
    if (this.translocoService && this.translocoService.getActiveLang() !== lang) {
      this.translocoService.setActiveLang(lang);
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
   * Toggles between English and Arabic.
   */
  toggleLanguage(): void {
    const nextLang: SupportedLanguage = this.currentLang() === 'en' ? 'ar' : 'en';
    this.setLanguage(nextLang);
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
  }
}
