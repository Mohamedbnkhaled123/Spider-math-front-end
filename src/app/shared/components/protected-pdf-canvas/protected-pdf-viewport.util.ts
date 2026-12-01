export interface PageBaseSize {
  width: number;
  height: number;
}

export interface ViewportCenter {
  ratioX: number;
  ratioY: number;
}

export const DEFAULT_PAGE_BASE_SIZE: PageBaseSize = { width: 595, height: 842 };

export function buildPdfStreamUrl(lectureId: string, rawFileId: string): string {
  const trimmed = rawFileId.trim();
  if (!trimmed) {
    return `/api/v1/lectures/${lectureId}/pdf/stream`;
  }
  if (trimmed.includes('/') || trimmed.includes(':')) {
    return `/api/v1/lectures/${lectureId}/pdf/stream?fileId=${encodeURIComponent(trimmed)}`;
  }
  return `/api/v1/lectures/${lectureId}/pdf/${encodeURIComponent(trimmed)}/stream`;
}

export function parsePdfStreamError(err: any): string {
  if (err?.error instanceof ArrayBuffer) {
    try {
      const parsed = JSON.parse(new TextDecoder('utf-8').decode(err.error));
      if (parsed?.error?.message) return parsed.error.message;
    } catch {}
  }
  return err?.error?.error?.message || err?.error?.message || 'تعذر جلب الـ PDF.';
}

export function detectActivePage(
  viewportEl: HTMLElement,
  sheetEls: readonly HTMLElement[],
  totalPages: number,
  fallbackPage: number
): number {
  if (sheetEls.length === 0) return fallbackPage;
  if (viewportEl.scrollTop <= 4) return 1;
  if (
    viewportEl.scrollHeight > viewportEl.clientHeight + 4 &&
    viewportEl.scrollTop + viewportEl.clientHeight >= viewportEl.scrollHeight - 4
  ) {
    return totalPages;
  }

  const vpRect = viewportEl.getBoundingClientRect();
  const anchorY = vpRect.top + vpRect.height * 0.38;

  let bestPage = fallbackPage;
  let bestVisible = -1;
  let bestHasAnchor = false;

  for (const sheetEl of sheetEls) {
    const pageNum = Number(sheetEl.getAttribute('data-page'));
    if (!pageNum) continue;

    const rect = sheetEl.getBoundingClientRect();
    const visible = Math.max(0, Math.min(rect.bottom, vpRect.bottom) - Math.max(rect.top, vpRect.top));
    if (visible <= 0) continue;

    const hasAnchor = rect.top <= anchorY && rect.bottom >= anchorY;
    if (visible > bestVisible + 4 || (Math.abs(visible - bestVisible) <= 4 && hasAnchor && !bestHasAnchor)) {
      bestVisible = visible;
      bestPage = pageNum;
      bestHasAnchor = hasAnchor;
    }
  }

  return Math.max(1, Math.min(totalPages, bestPage));
}

export function collectVisiblePages(
  viewportEl: HTMLElement,
  sheetEls: readonly HTMLElement[],
  totalPages: number,
  preloadMarginPx: number
): number[] {
  const vpRect = viewportEl.getBoundingClientRect();
  const minTop = vpRect.top - preloadMarginPx;
  const maxBottom = vpRect.bottom + preloadMarginPx;

  const pages: number[] = [];
  for (const sheetEl of sheetEls) {
    const rect = sheetEl.getBoundingClientRect();
    if (rect.bottom >= minTop && rect.top <= maxBottom) {
      const pageNum = Number(sheetEl.getAttribute('data-page'));
      if (pageNum >= 1 && pageNum <= totalPages) pages.push(pageNum);
    }
  }
  return pages;
}

export function captureViewportCenter(el: HTMLElement | undefined): ViewportCenter | null {
  if (!el || el.scrollWidth <= 0 || el.scrollHeight <= 0) return null;
  const ratioX = el.scrollWidth > el.clientWidth + 1 ? (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth : 0.5;
  const ratioY = el.scrollHeight > el.clientHeight + 1 ? (el.scrollTop + el.clientHeight / 2) / el.scrollHeight : 0;
  return {
    ratioX: Math.min(1, Math.max(0, ratioX)),
    ratioY: Math.min(1, Math.max(0, ratioY))
  };
}

export function applyViewportCenter(el: HTMLElement, center: ViewportCenter): void {
  el.scrollLeft = Math.max(0, Math.round(center.ratioX * el.scrollWidth - el.clientWidth / 2));
  el.scrollTop =
    center.ratioY === 0 ? 0 : Math.max(0, Math.round(center.ratioY * el.scrollHeight - el.clientHeight / 2));
}

export function computeTargetPageScrollTop(viewportEl: HTMLElement, sheetEl: HTMLElement): number {
  const paddingTop =
    typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(viewportEl).paddingTop || '0') || 0 : 8;
  const offset = sheetEl.getBoundingClientRect().top - viewportEl.getBoundingClientRect().top;
  return Math.max(0, Math.round(viewportEl.scrollTop + offset - paddingTop));
}

export interface TouchPinchMetrics {
  distance: number;
  midX: number;
  midY: number;
}

export function getTouchPinchMetrics(
  touches: ArrayLike<{ clientX: number; clientY: number }> | undefined
): TouchPinchMetrics | null {
  if (!touches || touches.length < 2) return null;
  const a = touches[0];
  const b = touches[1];
  const distance = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
  if (!Number.isFinite(distance) || distance < 10) return null;
  return {
    distance,
    midX: (a.clientX + b.clientX) / 2,
    midY: (a.clientY + b.clientY) / 2
  };
}

export function clampPinchZoomScale(rawScale: number, min = 0.75, max = 2.5): number {
  const clamped = Math.min(max, Math.max(min, rawScale));
  return Math.round(clamped * 20) / 20;
}
