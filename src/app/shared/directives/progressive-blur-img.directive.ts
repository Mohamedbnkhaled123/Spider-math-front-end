import {
  Directive,
  ElementRef,
  HostListener,
  PLATFORM_ID,
  Renderer2,
  effect,
  inject,
  input
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { LOCAL_BLUR_PLACEHOLDERS } from '../constants/branding-lqip.constant';

const CLOUDINARY_HOST = 'res.cloudinary.com';
const CLOUDINARY_UPLOAD_SEGMENT = '/upload/';
const CLOUDINARY_BLUR_TRANSFORM = 'w_32,e_blur:250,q_auto:low,f_auto';

/**
 * Resolves a zero-latency inline WebP LQIP data URI for known local branding assets,
 * ignoring cache-busting query strings (e.g. `?v=10`) or full origin prefixes.
 */
export function buildLocalBlurPlaceholderUrl(src: string | null | undefined): string | null {
  if (!src) return null;
  const trimmed = src.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return null;

  let pathname = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      return null;
    }
  } else {
    pathname = trimmed.split(/[?#]/)[0];
  }

  if (!pathname.startsWith('/')) {
    pathname = `/${pathname}`;
  }

  return LOCAL_BLUR_PLACEHOLDERS[pathname] ?? null;
}

/**
 * Derives a tiny (< 1 KB) blurred Cloudinary placeholder URL from any `res.cloudinary.com`
 * image URL without extra libraries or backend/database schema changes.
 * Returns `null` for non-Cloudinary, inline `data:`, or `blob:` URLs.
 */
export function buildCloudinaryBlurPlaceholderUrl(src: string | null | undefined): string | null {
  if (!src) return null;
  const trimmed = src.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname !== CLOUDINARY_HOST) return null;
    const uploadIdx = parsed.pathname.indexOf(CLOUDINARY_UPLOAD_SEGMENT);
    if (uploadIdx === -1) return null;

    const afterUpload = parsed.pathname.slice(uploadIdx + CLOUDINARY_UPLOAD_SEGMENT.length);
    if (!afterUpload || afterUpload.includes('e_blur:')) return null;

    const beforeUpload = parsed.pathname.slice(0, uploadIdx + CLOUDINARY_UPLOAD_SEGMENT.length);
    parsed.pathname = `${beforeUpload}${CLOUDINARY_BLUR_TRANSFORM}/${afterUpload}`;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Resolves the best blur placeholder for either Cloudinary or known local branding images.
 */
export function resolveBlurPlaceholderUrl(src: string | null | undefined): string | null {
  return buildCloudinaryBlurPlaceholderUrl(src) ?? buildLocalBlurPlaceholderUrl(src);
}

/**
 * Progressive Blur-Up Image Directive (Zero External Dependencies, SSR-Safe).
 *
 * - For Cloudinary images: paints a tiny (< 1 KB) blurred Cloudinary preview inside the `<img>`
 *   box while loading, then sharpens smoothly (`filter: blur(10px) -> blur(0)`) on `load`.
 * - For local/static images: applies a smooth blur-to-sharp reveal without hiding SSR markup.
 * - Already-cached images (`complete && naturalWidth > 0`) skip the loading state with zero flicker.
 */
@Directive({
  selector: 'img[appProgressiveBlurImg]',
  standalone: true
})
export class ProgressiveBlurImgDirective {
  readonly appProgressiveBlurImg = input<string | null | undefined>('');

  private readonly el = inject<ElementRef<HTMLImageElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);
  private readonly platformId = inject(PLATFORM_ID);

  constructor() {
    effect(() => {
      const boundSrc = this.appProgressiveBlurImg();
      if (!isPlatformBrowser(this.platformId)) return;
      this.syncVisualState(boundSrc);
    });
  }

  @HostListener('load')
  onLoad(): void {
    this.markLoaded();
  }

  @HostListener('error')
  onError(): void {
    this.markLoaded();
  }

  private syncVisualState(boundSrc: string | null | undefined): void {
    const img = this.el.nativeElement;
    this.renderer.addClass(img, 'spider-blur-img');

    if (img.complete && img.naturalWidth > 0) {
      this.markLoaded();
      return;
    }

    this.renderer.removeClass(img, 'spider-blur-img--loaded');
    this.renderer.addClass(img, 'spider-blur-img--loading');

    const resolvedSrc = (boundSrc && boundSrc.trim()) || img.currentSrc || img.getAttribute('src') || '';
    const blurUrl = resolveBlurPlaceholderUrl(resolvedSrc);

    if (blurUrl) {
      const bgSize = img.classList.contains('object-contain') ? 'contain' : 'cover';
      const bgPosition = img.classList.contains('object-[center_38%]') ? 'center 38%' : 'center';
      this.renderer.setStyle(img, 'background-image', `url("${blurUrl}")`);
      this.renderer.setStyle(img, 'background-size', bgSize);
      this.renderer.setStyle(img, 'background-position', bgPosition);
      this.renderer.setStyle(img, 'background-repeat', 'no-repeat');
    } else {
      this.clearPlaceholderBackground(img);
    }
  }

  private markLoaded(): void {
    const img = this.el.nativeElement;
    this.renderer.removeClass(img, 'spider-blur-img--loading');
    this.renderer.addClass(img, 'spider-blur-img--loaded');
    this.clearPlaceholderBackground(img);
  }

  private clearPlaceholderBackground(img: HTMLImageElement): void {
    this.renderer.removeStyle(img, 'background-image');
    this.renderer.removeStyle(img, 'background-size');
    this.renderer.removeStyle(img, 'background-position');
    this.renderer.removeStyle(img, 'background-repeat');
  }
}
