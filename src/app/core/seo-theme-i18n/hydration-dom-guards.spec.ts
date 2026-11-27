import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/core';
import { Title, Meta } from '@angular/platform-browser';
import { LangService } from './lang.service';
import { ThemeService } from './theme.service';
import { SeoMetaService } from './seo-meta.service';

describe('Hydration DOM Write Guards (LangService, ThemeService, SeoMetaService)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('LangService should skip redundant dir/lang DOM writes when attributes already match', () => {
    const doc = document;
    doc.documentElement.setAttribute('dir', 'rtl');
    doc.documentElement.setAttribute('lang', 'ar');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(LangService);

    const setAttrSpy = spyOn(doc.documentElement, 'setAttribute').and.callThrough();
    service.setLanguage('ar');
    expect(setAttrSpy).not.toHaveBeenCalled();

    service.setLanguage('en');
    expect(setAttrSpy).toHaveBeenCalledWith('dir', 'ltr');
    expect(setAttrSpy).toHaveBeenCalledWith('lang', 'en');

    // Restore default RTL/Arabic document state
    service.setLanguage('ar');
  });

  it('ThemeService should skip redundant data-theme and classList writes when DOM already matches', () => {
    const doc = document;
    doc.documentElement.setAttribute('data-theme', 'dark');
    doc.documentElement.classList.add('dark');
    doc.documentElement.classList.remove('light');

    TestBed.configureTestingModule({});
    const service = TestBed.inject(ThemeService);

    const setAttrSpy = spyOn(doc.documentElement, 'setAttribute').and.callThrough();
    const classAddSpy = spyOn(doc.documentElement.classList, 'add').and.callThrough();
    const classRemoveSpy = spyOn(doc.documentElement.classList, 'remove').and.callThrough();

    service.setTheme('dark');
    expect(setAttrSpy).not.toHaveBeenCalled();
    expect(classAddSpy).not.toHaveBeenCalled();
    expect(classRemoveSpy).not.toHaveBeenCalled();

    service.setTheme('light');
    expect(setAttrSpy).toHaveBeenCalledWith('data-theme', 'light');
    expect(classAddSpy).toHaveBeenCalledWith('light');
    expect(classRemoveSpy).toHaveBeenCalledWith('dark');

    // Restore default dark theme state
    service.setTheme('dark');
  });

  it('SeoMetaService should skip redundant title, meta, canonical, and JSON-LD writes on identical values', () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(SeoMetaService);
    const title = TestBed.inject(Title);
    const meta = TestBed.inject(Meta);
    const doc = TestBed.inject(DOCUMENT);

    // Seed once so DOM contains the exact default AR SEO values
    service.setDefaultPlatformSeo('ar');

    const setTitleSpy = spyOn(title, 'setTitle').and.callThrough();
    const updateTagSpy = spyOn(meta, 'updateTag').and.callThrough();
    const canonical = doc.querySelector('link[rel="canonical"]') as HTMLLinkElement;
    const canonicalSpy = spyOn(canonical, 'setAttribute').and.callThrough();

    service.setDefaultPlatformSeo('ar');

    expect(setTitleSpy).not.toHaveBeenCalled();
    expect(updateTagSpy).not.toHaveBeenCalled();
    expect(canonicalSpy).not.toHaveBeenCalled();

    // Verify changed language actually updates title and meta tags
    service.setDefaultPlatformSeo('en');
    expect(setTitleSpy).toHaveBeenCalledTimes(1);
    expect(updateTagSpy).toHaveBeenCalled();
  });
});
