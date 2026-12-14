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

const CLOUDINARY_HOST = 'res.cloudinary.com';
const CLOUDINARY_UPLOAD_SEGMENT = '/upload/';
const CLOUDINARY_BLUR_TRANSFORM = 'w_32,e_blur:250,q_auto:low,f_auto';

const CARD_SAT_LQIP =
  'data:image/webp;base64,UklGRt4AAABXRUJQVlA4INIAAACQBQCdASoYABgAPwl6tFSrpySjKAgBcCEJYgCCcGVIHNm5oXrlwTl9H9B6x7Tm57hE4vZ+gAD+7QjfbvSUbDazMNzsJ8pwt1e3HEFMETvcJ3SzjMqwesAnZDJUa9m6p7SHYmR1AQyaFM5Oi4NpDbUDTxFWmSXq8eiG17X5V3ldJCeJldCzP7piDY+s2oFo6mxT2MRIkKQpp1gH4ndbzPLkghL6whoZ0X2SCDkdG7X/AhqtsMnpoflBIApilerJtzmjHNV70IRlNvQnnI/TMCGHYAA=';
const CARD_EGYPTIAN_LQIP =
  'data:image/webp;base64,UklGRrYAAABXRUJQVlA4IKoAAADwBACdASoYABgAPwl6tFUrpySjKAgBcCEJZAC7MtDBqhbrB4SY8/pnKlDkH7crLEAA/u6NgrxzIHK01lgcg6CcbbmSpK2KHjmjrwEzL51WWIlipgMhvQAdOrcfHCBfRSJRvoO3ZSZk4iyfqEjGGfw7SKBEjmHZOx8jwtLZ7gE1z6K96ymBZ/2RqTBJWfb3nKr45EagJpnfPveRPrJYL0T+AO2H44teWZoAAA==';
const CARD_GULF_LQIP =
  'data:image/webp;base64,UklGRuAAAABXRUJQVlA4INQAAACwBQCdASoYABgAPwl0r1IrpqQiqA1RcCEJYgDH5mwHXhGyV5wvBif5XinlJiKM9+GVE8wZTQAA/ujw8usUfwnv1uaHPhyONJ0Y+k4W0QAFsJLQFNLNv3ytPiMjt5wXyrhTFTRPjE/faCon+kWPiHSZzZQ+wyFl8os86e9lQw2X6FGLV7kOfI6pMO79L18a/wE32Yo/9/VNnQRDj2yC9b9l06plv5TRfsD5Rhdc6+hLNdODTNeRrL5lXpORQuYXLGtNPwP9zOItX2Vrp5l/FSIngmAAAA==';
const CARD_BRITISH_LQIP =
  'data:image/webp;base64,UklGRp4AAABXRUJQVlA4IJIAAAAQBQCdASoYABgAPwl+tlSrqCUjKAgBcCEJQBdgAiO3kEI7T4lYzGLzfQsCrs32kzyAAP7o1guoCwZcOKNABnr8yy6M/vkpfHxD2pkouOlQBtPbLbbMCVXYW/xUX4U/6W5PKe3RO9Yadg1Knc/Fs9td6GFm39xDOJE6bKaRk8suKA6RwPbFhNRYkDBDAvsIWGOgAA==';
const SPIDER_MASCOT_CURRICULA_LQIP =
  'data:image/webp;base64,UklGRjICAABXRUJQVlA4WAoAAAAQAAAAFwAAEQAAQUxQSCkBAAABkGPbtmlbc+/9bPu90HZmW9+IbNtmyhL89lNHVmTbtr0xg4syRMQEwHcA0DZSKPiv0NeBhPg2AYmySuWHkFlNC59/er0qFKXXDwRJX1CYSc+DAXHf2qB8SZX8WxtnNdNrr0LAdxAmUJN0JnrLfgT5kpi+6JclaTn30fgMCG8Ky3n9FR1J+48f3+QK6aEwic9IZ7UmyVc8Bg8hAl68rbt1iyT1g01HFz/4mw0JKDRcaK2bNOdD/9rNtWWpY7NWv22F8ujZuec7+ef8sKX3/vL3rft7I5QAINVhko5+XoYAoFD+/78jaY2xjs7Yv1mQgFSn3X/rHH1rDkcAAjCSXp2lNY6ksccgIVT8jusX7775Q+/6v+VOIeApEBCb27bvz6np3TWFBZWDgAAAVlA4IOIAAACQBQCdASoYABIAPwl4s1MrpySiqAqpcCEJagCdM0927YAfwAAvT3m2PUmqRHF2xLaVc+/HQADUwbWHoA6KjKw1M4QGlrbN0wzTNIJOBz9AFl5FcMgHn9kSS8xP6L5cVtn0n9gibBI7qVoqfry4h9UFQhjztw25czD3NZwB58qXlCpVWSzxdjna4zXF6x7vvxBg+gtpPLSkdQAaejkl3uwRa97Tpv3yCht4iuwqnkPsCmPneYfPc69IcvYmlPrwjWfdECLkg0rlTwEE6Dcn/6b3bnCEpq20+STgQ+SQnPSOWgAA';
const HERO_VIDEO_POSTER_LQIP =
  'data:image/webp;base64,UklGRpAAAABXRUJQVlA4IIQAAADwAwCdASoYAA4APwlurk+rpiQiMAgBcCEJYwC7ACP0ptPr+9kMG34AAOIDhk3mXrEb66mGRuUTikdk3c7QDulw2T4W2hzfNQhAu3tXHj93hwQuf/a/PN9x6twnxB0Nhh4XTYPtxPzsRBEkV3xqx4LsNP2Pt0/YxExLIFa4GyuCArHv0AA=';

/**
 * Tiny (~150–570 byte) 24px inline WebP LQIP previews for static local branding assets.
 * Painted in 0ms with zero extra HTTP requests while full-resolution WebP files load.
 */
const LOCAL_BLUR_PLACEHOLDERS: Readonly<Record<string, string>> = {
  '/assets/branding/curriculum-card-sat.webp': CARD_SAT_LQIP,
  '/assets/branding/curriculum-card-sat-sm.webp': CARD_SAT_LQIP,
  '/assets/branding/curriculum-card-egyptian.webp': CARD_EGYPTIAN_LQIP,
  '/assets/branding/curriculum-card-egyptian-sm.webp': CARD_EGYPTIAN_LQIP,
  '/assets/branding/curriculum-card-gulf.webp': CARD_GULF_LQIP,
  '/assets/branding/curriculum-card-gulf-sm.webp': CARD_GULF_LQIP,
  '/assets/branding/curriculum-card-british.webp': CARD_BRITISH_LQIP,
  '/assets/branding/curriculum-card-british-sm.webp': CARD_BRITISH_LQIP,
  '/assets/branding/spider-mascot-curricula-v3.webp': SPIDER_MASCOT_CURRICULA_LQIP,
  '/assets/branding/spider-mascot-curricula-sm-v3.webp': SPIDER_MASCOT_CURRICULA_LQIP,
  '/assets/branding/hero-video-poster-v3.webp': HERO_VIDEO_POSTER_LQIP
};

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
