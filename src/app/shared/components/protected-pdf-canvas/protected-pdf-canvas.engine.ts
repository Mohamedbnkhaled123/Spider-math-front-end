import { ElementRef } from '@angular/core';
import { stampCanvasWatermark } from './protected-pdf-print.util';
import {
  PageBaseSize,
  ViewportCenter,
  captureViewportCenter,
  clampPinchZoomScale,
  getTouchPinchMetrics
} from './protected-pdf-viewport.util';

export class ProtectedPdfGestureController {
  private panPointerId: number | null = null;
  private panOrigin = { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 };
  private pinchState: {
    startDistance: number;
    startZoom: number;
    center: ViewportCenter | null;
    changed: boolean;
  } | null = null;

  onPointerDown(
    event: PointerEvent,
    el: HTMLDivElement | undefined,
    onManualScrollIntent: () => void,
    onPanningChange: (panning: boolean) => void
  ): void {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    if (!el || (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)) {
      return;
    }

    onManualScrollIntent();
    this.panPointerId = event.pointerId;
    this.panOrigin = {
      x: event.clientX,
      y: event.clientY,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop
    };
    onPanningChange(true);
    try {
      el.setPointerCapture?.(event.pointerId);
    } catch {}
    event.preventDefault();
  }

  onPointerMove(event: PointerEvent, el: HTMLDivElement | undefined): void {
    if (this.panPointerId !== event.pointerId || !el) return;
    el.scrollLeft = this.panOrigin.scrollLeft - (event.clientX - this.panOrigin.x);
    el.scrollTop = this.panOrigin.scrollTop - (event.clientY - this.panOrigin.y);
  }

  onPointerUp(
    event: PointerEvent,
    el: HTMLDivElement | undefined,
    onPanningChange: (panning: boolean) => void
  ): void {
    if (this.panPointerId !== event.pointerId) return;
    try {
      el?.releasePointerCapture?.(event.pointerId);
    } catch {}
    this.panPointerId = null;
    onPanningChange(false);
  }

  onTouchStart(
    event: TouchEvent,
    el: HTMLDivElement | undefined,
    currentZoom: number,
    onClearScrollLock: () => void
  ): void {
    onClearScrollLock();
    const metrics = getTouchPinchMetrics(event.touches);
    if (!metrics) {
      this.pinchState = null;
      return;
    }
    this.pinchState = {
      startDistance: metrics.distance,
      startZoom: currentZoom,
      center: captureViewportCenter(el),
      changed: false
    };
  }

  onTouchMove(
    event: TouchEvent,
    currentZoom: number,
    onZoomApplied: (nextZoom: number, center: ViewportCenter | null) => void
  ): void {
    if (!this.pinchState) return;
    const metrics = getTouchPinchMetrics(event.touches);
    if (!metrics) return;

    event.preventDefault();
    const nextZoom = clampPinchZoomScale(
      this.pinchState.startZoom * (metrics.distance / this.pinchState.startDistance)
    );
    if (nextZoom === currentZoom) return;

    this.pinchState.changed = true;
    onZoomApplied(nextZoom, this.pinchState.center);
  }

  onTouchEnd(
    event: TouchEvent,
    onCommitZoom: (center: ViewportCenter | null) => void
  ): void {
    if (!this.pinchState || (event.touches && event.touches.length >= 2)) return;
    const didZoomChange = this.pinchState.changed;
    const center = this.pinchState.center;
    this.pinchState = null;
    if (didZoomChange) {
      onCommitZoom(center);
    }
  }
}

export interface RenderProtectedPdfPageParams {
  pdfDoc: any;
  pageNum: number;
  canvas: HTMLCanvasElement;
  targetScale: number;
  watermarkText: string;
  basePageSizes: Map<number, PageBaseSize>;
  isStale: () => boolean;
  getCurrentZoomScale: () => number;
  onBaseSizeChanged: () => void;
  onTaskCreated: (task: any) => void;
  onTaskCleared: () => void;
  onZoomChangedMidRender: (pageNum: number) => void;
}

export async function renderProtectedPdfSinglePage(
  params: RenderProtectedPdfPageParams
): Promise<boolean> {
  const page = await params.pdfDoc.getPage(params.pageNum);
  if (params.isStale()) return false;

  const baseVp = page.getViewport({ scale: 1.0 });
  const prev = params.basePageSizes.get(params.pageNum);
  if (!prev || Math.abs(prev.width - baseVp.width) > 1 || Math.abs(prev.height - baseVp.height) > 1) {
    params.basePageSizes.set(params.pageNum, { width: baseVp.width, height: baseVp.height });
    params.onBaseSizeChanged();
  }

  const dpr =
    typeof window !== 'undefined' ? Math.min(Math.max(window.devicePixelRatio || 1, 1), 2) : 1;
  const bitmapScale = Math.min(params.targetScale * dpr, 3.0);
  const dprRatio = bitmapScale / params.targetScale;
  const viewport = page.getViewport({ scale: bitmapScale });
  const ctx = params.canvas.getContext('2d');
  if (!ctx) return false;

  params.canvas.width = Math.round(viewport.width);
  params.canvas.height = Math.round(viewport.height);
  ctx.direction = 'ltr';

  const renderTask = page.render({ canvasContext: ctx, viewport });
  params.onTaskCreated(renderTask);
  try {
    await renderTask.promise;
  } finally {
    params.onTaskCleared();
  }

  if (params.isStale()) return false;
  if (params.getCurrentZoomScale() !== params.targetScale) {
    params.onZoomChangedMidRender(params.pageNum);
    return false;
  }

  stampCanvasWatermark(
    ctx,
    viewport.width / dprRatio,
    viewport.height / dprRatio,
    params.watermarkText,
    dprRatio
  );
  return true;
}

export function pickClosestQueuedPage(queuedPages: Set<number>, anchor: number): number {
  return [...queuedPages].sort((a, b) => Math.abs(a - anchor) - Math.abs(b - anchor) || a - b)[0];
}

export function pruneStaleRenderedPages(
  renderedZoomByPage: Map<number, number>,
  renderedPages: ReadonlySet<number>,
  pageCanvases: readonly ElementRef<HTMLCanvasElement>[],
  totalPages: number,
  anchor: number,
  pruneThreshold: number,
  keepRadius: number
): ReadonlySet<number> | null {
  if (totalPages <= pruneThreshold) return null;
  const stale = [...renderedZoomByPage.keys()].filter((p) => Math.abs(p - anchor) > keepRadius);
  if (stale.length === 0) return null;

  const next = new Set(renderedPages);
  for (const p of stale) {
    renderedZoomByPage.delete(p);
    next.delete(p);
    const canvas = pageCanvases.find(
      (r) => Number(r.nativeElement.getAttribute('data-page')) === p
    )?.nativeElement;
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
  return next;
}

export function createSheetsIntersectionObserver(
  vpEl: HTMLDivElement,
  sheets: readonly ElementRef<HTMLDivElement>[],
  marginPx: number,
  getTotalPages: () => number,
  isReady: () => boolean,
  onVisiblePages: (pages: number[]) => void
): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null;
  const observer = new IntersectionObserver(
    (entries) => {
      if (!isReady()) return;
      const total = getTotalPages();
      const visible = entries
        .filter((e) => e.isIntersecting)
        .map((e) => Number(e.target.getAttribute('data-page')))
        .filter((p) => p >= 1 && p <= total);
      if (visible.length > 0) onVisiblePages(visible);
    },
    { root: vpEl, rootMargin: `${marginPx}px 0px`, threshold: 0.01 }
  );
  sheets.forEach((ref) => observer.observe(ref.nativeElement));
  return observer;
}
