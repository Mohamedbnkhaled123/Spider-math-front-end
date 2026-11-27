import { TestBed } from '@angular/core/testing';
import { LangService } from './lang.service';

describe('LangService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.getElementById('spider-font-inter')?.remove();
    document.documentElement.setAttribute('dir', 'rtl');
    document.documentElement.setAttribute('lang', 'ar');
  });

  afterEach(() => {
    localStorage.clear();
    document.getElementById('spider-font-inter')?.remove();
    document.documentElement.setAttribute('dir', 'rtl');
    document.documentElement.setAttribute('lang', 'ar');
  });

  it('should default to Arabic (dir="rtl") without injecting Inter font', () => {
    TestBed.configureTestingModule({ providers: [LangService] });
    const service = TestBed.inject(LangService);

    expect(service.currentLang()).toBe('ar');
    expect(service.isArabic()).toBeTrue();
    expect(document.documentElement.getAttribute('dir')).toBe('rtl');
    expect(document.getElementById('spider-font-inter')).toBeNull();
  });

  it('should switch to English (dir="ltr") and dynamically inject Inter Google Font link once', () => {
    TestBed.configureTestingModule({ providers: [LangService] });
    const service = TestBed.inject(LangService);

    service.setLanguage('en');

    expect(service.currentLang()).toBe('en');
    expect(service.isEnglish()).toBeTrue();
    expect(document.documentElement.getAttribute('dir')).toBe('ltr');
    expect(document.documentElement.getAttribute('lang')).toBe('en');

    const interLink = document.getElementById('spider-font-inter') as HTMLLinkElement | null;
    expect(interLink).toBeTruthy();
    expect(interLink?.rel).toBe('stylesheet');
    expect(interLink?.href).toContain('family=Inter');

    // Calling setLanguage('en') again should not create duplicate links
    service.setLanguage('en');
    expect(document.querySelectorAll('#spider-font-inter').length).toBe(1);
  });
});
