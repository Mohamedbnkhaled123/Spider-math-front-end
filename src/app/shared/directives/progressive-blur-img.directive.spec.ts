import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ProgressiveBlurImgDirective,
  buildCloudinaryBlurPlaceholderUrl,
  buildLocalBlurPlaceholderUrl,
  resolveBlurPlaceholderUrl
} from './progressive-blur-img.directive';

@Component({
  standalone: true,
  imports: [ProgressiveBlurImgDirective],
  template: `
    <img
      data-testid="test-img"
      [src]="src()"
      [appProgressiveBlurImg]="src()"
      [class]="imgClass()"
      alt="Test"
    />
  `
})
class ProgressiveBlurHostComponent {
  readonly src = signal<string>('');
  readonly imgClass = signal<string>('w-full h-full object-cover');
}

describe('ProgressiveBlurImgDirective', () => {
  describe('buildCloudinaryBlurPlaceholderUrl', () => {
    it('inserts blur transformation after /upload/ for Cloudinary image URLs', () => {
      const url = 'https://res.cloudinary.com/spidermath/image/upload/v1700000000/questions/q1.webp';
      expect(buildCloudinaryBlurPlaceholderUrl(url)).toBe(
        'https://res.cloudinary.com/spidermath/image/upload/w_32,e_blur:250,q_auto:low,f_auto/v1700000000/questions/q1.webp'
      );
    });

    it('returns null for local assets, non-Cloudinary URLs, data URIs, and already-blurred URLs', () => {
      expect(buildCloudinaryBlurPlaceholderUrl('/assets/branding/curriculum-card-egyptian.webp')).toBeNull();
      expect(buildCloudinaryBlurPlaceholderUrl('https://example.com/image/upload/pic.jpg')).toBeNull();
      expect(buildCloudinaryBlurPlaceholderUrl('data:image/png;base64,abc')).toBeNull();
      expect(
        buildCloudinaryBlurPlaceholderUrl(
          'https://res.cloudinary.com/spidermath/image/upload/w_32,e_blur:250/v1/q1.webp'
        )
      ).toBeNull();
      expect(buildCloudinaryBlurPlaceholderUrl(null)).toBeNull();
    });
  });

  describe('buildLocalBlurPlaceholderUrl & resolveBlurPlaceholderUrl', () => {
    it('returns inline WebP LQIP data URI for known local branding assets (ignoring query strings)', () => {
      const british = buildLocalBlurPlaceholderUrl('/assets/branding/curriculum-card-british.webp?v=10');
      expect(british).toMatch(/^data:image\/webp;base64,/);

      const mascot = resolveBlurPlaceholderUrl('/assets/branding/spider-mascot-curricula-v3.webp?v=7');
      expect(mascot).toMatch(/^data:image\/webp;base64,/);

      const fullOrigin = buildLocalBlurPlaceholderUrl('https://spider-math.com/assets/branding/hero-video-poster-v3.webp?v=4');
      expect(fullOrigin).toMatch(/^data:image\/webp;base64,/);

      expect(buildLocalBlurPlaceholderUrl('/assets/branding/unknown-file.webp')).toBeNull();
    });
  });

  describe('directive visual lifecycle', () => {
    let fixture: ComponentFixture<ProgressiveBlurHostComponent>;
    let host: ProgressiveBlurHostComponent;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ProgressiveBlurHostComponent]
      }).compileComponents();

      fixture = TestBed.createComponent(ProgressiveBlurHostComponent);
      host = fixture.componentInstance;
    });

    it('applies Cloudinary blurred background while loading and clears it on load event', () => {
      const cloudUrl = 'https://res.cloudinary.com/spidermath/image/upload/v1700000000/questions/q9.webp';
      host.src.set(cloudUrl);
      host.imgClass.set('w-full h-auto object-contain');
      fixture.detectChanges();

      const img = fixture.nativeElement.querySelector('[data-testid="test-img"]') as HTMLImageElement;
      expect(img.classList.contains('spider-blur-img')).toBeTrue();
      expect(img.classList.contains('spider-blur-img--loading')).toBeTrue();
      expect(img.style.backgroundImage).toContain('w_32,e_blur:250,q_auto:low,f_auto');
      expect(img.style.backgroundSize).toBe('contain');

      img.dispatchEvent(new Event('load'));
      fixture.detectChanges();

      expect(img.classList.contains('spider-blur-img--loading')).toBeFalse();
      expect(img.classList.contains('spider-blur-img--loaded')).toBeTrue();
      expect(img.style.backgroundImage).toBe('');
    });

    it('applies inline WebP LQIP background for local curriculum cards and aligns object-[center_38%]', () => {
      host.src.set('/assets/branding/curriculum-card-egyptian.webp');
      host.imgClass.set('w-full h-full object-cover object-[center_38%] transition-transform');
      fixture.detectChanges();

      const img = fixture.nativeElement.querySelector('[data-testid="test-img"]') as HTMLImageElement;
      expect(img.classList.contains('spider-blur-img--loading')).toBeTrue();
      expect(img.style.backgroundImage).toContain('data:image/webp;base64,');
      expect(img.style.backgroundPosition).toContain('38%');

      img.dispatchEvent(new Event('load'));
      fixture.detectChanges();

      expect(img.classList.contains('spider-blur-img--loading')).toBeFalse();
      expect(img.classList.contains('spider-blur-img--loaded')).toBeTrue();
      expect(img.style.backgroundImage).toBe('');
    });

    it('clears loading state cleanly on image error event for unmapped assets', () => {
      host.src.set('/assets/branding/unmapped-placeholder-test.webp');
      fixture.detectChanges();

      const img = fixture.nativeElement.querySelector('[data-testid="test-img"]') as HTMLImageElement;
      expect(img.classList.contains('spider-blur-img--loading')).toBeTrue();
      expect(img.style.backgroundImage).toBe('');

      img.dispatchEvent(new Event('error'));
      fixture.detectChanges();

      expect(img.classList.contains('spider-blur-img--loading')).toBeFalse();
      expect(img.classList.contains('spider-blur-img--loaded')).toBeTrue();
    });
  });
});
