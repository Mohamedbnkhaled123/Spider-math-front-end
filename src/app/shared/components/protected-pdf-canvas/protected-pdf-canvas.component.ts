import {
  Component,
  ChangeDetectionStrategy,
  computed,
  signal,
  input,
  output,
  inject,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  viewChild,
  viewChildren,
  effect
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';

import { AppIconComponent } from '../app-icon/app-icon.component';
import { PreventContextCopyDirective } from '../../directives/prevent-context-copy.directive';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { loadPdfJsLib } from '../../../core/utils/pdfjs-loader.util';
import { IPdfPrintEvent } from './protected-pdf-canvas.models';
import { printProtectedPdfDocument, stampCanvasWatermark } from './protected-pdf-print.util';
import {
  DEFAULT_PAGE_BASE_SIZE,
  PageBaseSize,
  ViewportCenter,
  applyViewportCenter,
  buildPdfStreamUrl,
  captureViewportCenter,
  clampPinchZoomScale,
  collectVisiblePages,
  computeTargetPageScrollTop,
  detectActivePage,
  getTouchPinchMetrics,
  parsePdfStreamError
} from './protected-pdf-viewport.util';

const SCROLL_PRELOAD_MARGIN_PX = 700;
const LARGE_PDF_PRUNE_THRESHOLD = 24;
const LARGE_PDF_KEEP_RADIUS = 12;

@Component({
  selector: 'app-protected-pdf-canvas',
  standalone: true,
  imports: [CommonModule, AppIconComponent, PreventContextCopyDirective],
  templateUrl: './protected-pdf-canvas.component.html',
  styleUrl: './protected-pdf-canvas.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProtectedPdfCanvasComponent implements OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  readonly langService = inject(LangService);

  // Inputs & Outputs
  readonly lectureId = input.required<string>();
  readonly fileId = input.required<string>();
  readonly documentTitle = input<string>('مذكرة الشرح والتمارين — سبايدر ماث');
  readonly isPrintAllowed = input<boolean>(false);
  readonly watermarkText = input<string>('');

  readonly pageRendered = output<{ currentPage: number; totalPages: number }>();
  readonly printAttempted = output<IPdfPrintEvent>();

  // ViewChildren
  readonly pdfViewport = viewChild<ElementRef<HTMLDivElement>>('pdfViewport');
  readonly pageSheets = viewChildren<ElementRef<HTMLDivElement>>('pageSheet');
  readonly pageCanvases = viewChildren<ElementRef<HTMLCanvasElement>>('pageCanvas');

  // Reactive UI State
  readonly currentPage = signal<number>(1);
  readonly totalPages = signal<number>(1);
  readonly hasLoadedDoc = signal<boolean>(false);
  readonly zoomScale = signal<number>(1.25);
  readonly scale = this.zoomScale;
  readonly zoomPercent = computed<number>(() => Math.round(this.zoomScale() * 100));
  readonly isZoomedIn = computed<boolean>(() => this.zoomScale() > 1.25);
  readonly isPanning = signal<boolean>(false);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly renderedPages = signal<ReadonlySet<number>>(new Set());
  readonly pageDimensionsVersion = signal<number>(0);
  readonly isPrinting = signal<boolean>(false);
  readonly printProgress = signal<{ current: number; total: number } | null>(null);
  readonly pageNumbers = computed<number[]>(() =>
    Array.from({ length: Math.max(1, this.totalPages()) }, (_, idx) => idx + 1)
  );

  private pdfDoc: any = null;
  private defaultBaseSize: PageBaseSize = { ...DEFAULT_PAGE_BASE_SIZE };
  private readonly basePageSizes = new Map<number, PageBaseSize>();
  private readonly renderedZoomByPage = new Map<number, number>();
  private readonly queuedPages = new Set<number>();

  private activeRenderPage: number | null = null;
  private activeRenderTask: any = null;
  private isRenderPumpRunning = false;
  private documentGeneration = 0;
  private lastSourceKey: string | null = null;
  private fetchSub: Subscription | null = null;
  private observer: IntersectionObserver | null = null;
  private scrollRafId: number | null = null;
  private zoomTimer: ReturnType<typeof setTimeout> | null = null;
  private scrollLockTimer: ReturnType<typeof setTimeout> | null = null;
  private scrollLockTarget: number | null = null;
  private isDestroyed = false;

  private panPointerId: number | null = null;
  private panOrigin = { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 };
  private pinchState: {
    startDistance: number;
    startZoom: number;
    center: ViewportCenter | null;
    changed: boolean;
  } | null = null;

  constructor() {
    effect(() => {
      const lecId = this.lectureId();
      const fId = this.fileId();
      if (!isPlatformBrowser(this.platformId) || !lecId) return;
      const key = `${lecId}::${fId}`;
      if (this.lastSourceKey === key) return;
      this.lastSourceKey = key;
      this.loadPdfJsAndDocument();
    });

    effect(() => {
      const sheets = this.pageSheets();
      if (!isPlatformBrowser(this.platformId) || !this.hasLoadedDoc() || sheets.length === 0) return;
      this.setupIntersectionObserver(sheets);
    });
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.cleanupResources();
  }

  getSheetWidthPx(pageNum: number): number | null {
    if (!this.hasLoadedDoc()) return null;
    this.pageDimensionsVersion();
    const base = this.basePageSizes.get(pageNum) ?? this.defaultBaseSize;
    return Math.round(base.width * this.zoomScale());
  }

  getSheetMaxWidthCss(): string | null {
    if (!this.hasLoadedDoc() || this.isZoomedIn()) return null;
    return `${Math.min(100, Math.max(40, Math.round((this.zoomScale() / 1.25) * 100)))}%`;
  }

  getSheetAspectRatio(pageNum: number): string | null {
    if (!this.hasLoadedDoc()) return null;
    this.pageDimensionsVersion();
    const base = this.basePageSizes.get(pageNum) ?? this.defaultBaseSize;
    return `${base.width} / ${base.height}`;
  }

  isPageRendered(pageNum: number): boolean {
    return this.renderedPages().has(pageNum);
  }

  zoomIn(): void {
    if (this.zoomScale() >= 2.5) return;
    const center = captureViewportCenter(this.pdfViewport()?.nativeElement);
    this.zoomScale.update(s => Math.min(2.5, Math.round((s + 0.25) * 100) / 100));
    this.handleZoomChange(center);
  }

  zoomOut(): void {
    if (this.zoomScale() <= 0.75) return;
    const center = captureViewportCenter(this.pdfViewport()?.nativeElement);
    this.zoomScale.update(s => Math.max(0.75, Math.round((s - 0.25) * 100) / 100));
    this.handleZoomChange(center);
  }

  resetZoom(): void {
    if (this.zoomScale() === 1.25) return;
    const center = captureViewportCenter(this.pdfViewport()?.nativeElement);
    this.zoomScale.set(1.25);
    this.handleZoomChange({ ratioX: 0.5, ratioY: center ? center.ratioY : 0 });
  }

  onViewportPointerDown(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const el = this.pdfViewport()?.nativeElement;
    if (!el || (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)) return;

    this.onUserManualScrollIntent();
    this.panPointerId = event.pointerId;
    this.panOrigin = { x: event.clientX, y: event.clientY, scrollLeft: el.scrollLeft, scrollTop: el.scrollTop };
    this.isPanning.set(true);
    try { el.setPointerCapture?.(event.pointerId); } catch {}
    event.preventDefault();
  }

  onViewportPointerMove(event: PointerEvent): void {
    if (this.panPointerId !== event.pointerId) return;
    const el = this.pdfViewport()?.nativeElement;
    if (!el) return;
    el.scrollLeft = this.panOrigin.scrollLeft - (event.clientX - this.panOrigin.x);
    el.scrollTop = this.panOrigin.scrollTop - (event.clientY - this.panOrigin.y);
  }

  onViewportPointerUp(event: PointerEvent): void {
    if (this.panPointerId !== event.pointerId) return;
    try { this.pdfViewport()?.nativeElement?.releasePointerCapture?.(event.pointerId); } catch {}
    this.panPointerId = null;
    this.isPanning.set(false);
  }

  onUserManualScrollIntent(): void {
    this.clearScrollLock();
  }

  onViewportTouchStart(event: TouchEvent): void {
    this.clearScrollLock();
    const metrics = getTouchPinchMetrics(event.touches);
    if (!metrics) {
      this.pinchState = null;
      return;
    }
    this.pinchState = {
      startDistance: metrics.distance,
      startZoom: this.zoomScale(),
      center: captureViewportCenter(this.pdfViewport()?.nativeElement),
      changed: false
    };
  }

  onViewportTouchMove(event: TouchEvent): void {
    if (!this.pinchState) return;
    const metrics = getTouchPinchMetrics(event.touches);
    if (!metrics) return;

    event.preventDefault();
    const nextZoom = clampPinchZoomScale(this.pinchState.startZoom * (metrics.distance / this.pinchState.startDistance));
    if (nextZoom === this.zoomScale()) return;

    this.pinchState.changed = true;
    this.zoomScale.set(nextZoom);
    this.restoreViewportCenterDeferred(this.pinchState.center);
  }

  onViewportTouchEnd(event: TouchEvent): void {
    if (!this.pinchState || (event.touches && event.touches.length >= 2)) return;
    const didZoomChange = this.pinchState.changed;
    const center = this.pinchState.center;
    this.pinchState = null;
    if (didZoomChange) {
      this.handleZoomChange(center);
    }
  }

  onViewportScroll(): void {
    if (!this.hasLoadedDoc() || this.isDestroyed) return;
    if (typeof requestAnimationFrame !== 'function') {
      this.syncFromViewportScroll();
      return;
    }
    if (this.scrollRafId !== null) return;
    this.scrollRafId = requestAnimationFrame(() => {
      this.scrollRafId = null;
      this.syncFromViewportScroll();
    });
  }

  nextPage(): void {
    if (this.currentPage() < this.totalPages()) this.goToPage(this.currentPage() + 1);
  }

  prevPage(): void {
    if (this.currentPage() > 1) this.goToPage(this.currentPage() - 1);
  }

  goToPage(pageNum: number, behavior: ScrollBehavior = 'smooth'): void {
    const target = Math.max(1, Math.min(this.totalPages(), Math.trunc(pageNum)));
    this.currentPage.set(target);
    this.setScrollLock(target);
    if (this.hasLoadedDoc()) this.enqueuePagesAround(target);

    const viewportEl = this.pdfViewport()?.nativeElement;
    const sheetEl = this.pageSheets().find(r => Number(r.nativeElement.getAttribute('data-page')) === target)?.nativeElement;
    if (!viewportEl || !sheetEl) return;

    const top = computeTargetPageScrollTop(viewportEl, sheetEl);
    if (typeof viewportEl.scrollTo === 'function') {
      try { viewportEl.scrollTo({ top, behavior }); } catch { viewportEl.scrollTop = top; }
    } else {
      viewportEl.scrollTop = top;
    }
  }

  async printDocument(): Promise<void> {
    this.printAttempted.emit({ isPrintAllowed: this.isPrintAllowed(), timestamp: Date.now() });
    if (!this.isPrintAllowed()) {
      alert('الطباعة غير مصرح بها.');
      return;
    }
    if (!isPlatformBrowser(this.platformId) || !this.pdfDoc || this.isPrinting()) return;

    try {
      this.isPrinting.set(true);
      this.printProgress.set({ current: 0, total: this.totalPages() });
      await printProtectedPdfDocument({
        pdfDoc: this.pdfDoc,
        totalPages: this.totalPages(),
        title: this.documentTitle(),
        watermarkText: this.watermarkText(),
        onProgress: (current, total) => this.printProgress.set({ current, total })
      });
    } catch (err) {
      console.error('Print generation failed:', err);
    } finally {
      this.printProgress.set(null);
      this.isPrinting.set(false);
    }
  }

  retryLoad(): void {
    this.lastSourceKey = `${this.lectureId()}::${this.fileId()}`;
    this.loadPdfJsAndDocument();
  }

  syncFromViewportScroll(): void {
    const viewportEl = this.pdfViewport()?.nativeElement;
    if (!viewportEl || !this.hasLoadedDoc() || this.isDestroyed) return;

    const sheetEls = this.pageSheets().map(r => r.nativeElement);
    const detected = detectActivePage(viewportEl, sheetEls, this.totalPages(), this.currentPage());

    if (this.scrollLockTarget !== null) {
      if (detected === this.scrollLockTarget) this.clearScrollLock();
    } else if (detected !== this.currentPage()) {
      this.currentPage.set(detected);
    }

    const visible = collectVisiblePages(viewportEl, sheetEls, this.totalPages(), SCROLL_PRELOAD_MARGIN_PX);
    if (visible.length > 0) this.enqueuePages(visible);
    else this.enqueuePagesAround(this.currentPage());
  }

  private handleZoomChange(center: ViewportCenter | null): void {
    this.restoreViewportCenterDeferred(center);
    if (!this.hasLoadedDoc()) return;

    this.cancelActiveRenderTask();
    this.queuedPages.clear();
    if (this.zoomTimer) clearTimeout(this.zoomTimer);
    this.zoomTimer = setTimeout(() => {
      this.zoomTimer = null;
      if (!this.isDestroyed && this.hasLoadedDoc()) this.syncFromViewportScroll();
    }, 60);
  }

  private restoreViewportCenterDeferred(center: ViewportCenter | null): void {
    if (!center) return;
    const restore = () => {
      const el = this.pdfViewport()?.nativeElement;
      if (el && !this.isDestroyed) applyViewportCenter(el, center);
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => requestAnimationFrame(restore));
    } else {
      restore();
    }
  }

  private loadPdfJsAndDocument(): void {
    const docGen = ++this.documentGeneration;
    this.resetDocumentState();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    loadPdfJsLib()
      .then(lib => {
        if (!this.isDestroyed && docGen === this.documentGeneration) this.fetchBinaryPdfStream(lib, docGen);
      })
      .catch(() => {
        if (this.isDestroyed || docGen !== this.documentGeneration) return;
        this.isLoading.set(false);
        this.errorMessage.set('تعذر تحميل PDF. تحقق من الإنترنت.');
      });
  }

  private fetchBinaryPdfStream(pdfjsLib: any, docGen: number): void {
    const url = buildPdfStreamUrl(this.lectureId(), this.fileId() || '');
    this.fetchSub?.unsubscribe();
    this.fetchSub = this.http.get(url, { responseType: 'arraybuffer' }).subscribe({
      next: async (buffer) => {
        if (this.isDestroyed || docGen !== this.documentGeneration) return;
        const lib = pdfjsLib || window.pdfjsLib;
        if (!lib?.getDocument) {
          this.isLoading.set(false);
          this.errorMessage.set('تعذر تحميل PDF. تحقق من الإنترنت.');
          return;
        }
        try {
          const doc = await lib.getDocument({ data: buffer }).promise;
          if (this.isDestroyed || docGen !== this.documentGeneration) {
            try { doc?.destroy?.(); } catch {}
            return;
          }
          this.pdfDoc = doc;
          this.totalPages.set(doc.numPages);
          this.currentPage.set(1);

          try {
            const vp = (await doc.getPage(1)).getViewport({ scale: 1.0 });
            if (vp?.width > 0 && vp?.height > 0) {
              this.defaultBaseSize = { width: vp.width, height: vp.height };
              this.basePageSizes.set(1, { ...this.defaultBaseSize });
            }
          } catch {}

          this.hasLoadedDoc.set(true);
          this.isLoading.set(false);
          const vpEl = this.pdfViewport()?.nativeElement;
          if (vpEl) { vpEl.scrollTop = 0; vpEl.scrollLeft = 0; }
          queueMicrotask(() => {
            if (!this.isDestroyed && docGen === this.documentGeneration) this.enqueuePagesAround(1);
          });
        } catch {
          if (this.isDestroyed || docGen !== this.documentGeneration) return;
          this.isLoading.set(false);
          this.errorMessage.set('تعذر عرض الـ PDF. الملف غير صالح.');
        }
      },
      error: (err) => {
        if (this.isDestroyed || docGen !== this.documentGeneration) return;
        this.isLoading.set(false);
        this.errorMessage.set(parsePdfStreamError(err));
      }
    });
  }

  private setupIntersectionObserver(sheets: readonly ElementRef<HTMLDivElement>[]): void {
    const vpEl = this.pdfViewport()?.nativeElement;
    if (typeof IntersectionObserver === 'undefined' || !vpEl) return;
    this.observer?.disconnect();
    this.observer = new IntersectionObserver(
      entries => {
        if (this.isDestroyed || !this.hasLoadedDoc()) return;
        const visible = entries
          .filter(e => e.isIntersecting)
          .map(e => Number(e.target.getAttribute('data-page')))
          .filter(p => p >= 1 && p <= this.totalPages());
        if (visible.length > 0) this.enqueuePages(visible);
      },
      { root: vpEl, rootMargin: `${SCROLL_PRELOAD_MARGIN_PX}px 0px`, threshold: 0.01 }
    );
    sheets.forEach(ref => this.observer!.observe(ref.nativeElement));
  }

  private enqueuePagesAround(center: number): void {
    this.enqueuePages([center, center + 1, center - 1, center + 2, center - 2]);
  }

  private enqueuePages(pages: number[]): void {
    if (!this.pdfDoc || !this.hasLoadedDoc() || this.isDestroyed) return;
    const scale = this.zoomScale();
    let added = false;
    for (const p of pages) {
      if (p < 1 || p > this.totalPages()) continue;
      if (this.renderedZoomByPage.get(p) === scale || this.activeRenderPage === p) continue;
      if (!this.queuedPages.has(p)) {
        this.queuedPages.add(p);
        added = true;
      }
    }
    if (added && !this.isRenderPumpRunning) void this.pumpRenderQueue(this.documentGeneration);
  }

  private async pumpRenderQueue(docGen: number): Promise<void> {
    if (this.isRenderPumpRunning) return;
    this.isRenderPumpRunning = true;
    try {
      while (!this.isDestroyed && docGen === this.documentGeneration && this.pdfDoc && this.queuedPages.size > 0) {
        const anchor = this.currentPage();
        const nextPage = [...this.queuedPages].sort((a, b) => Math.abs(a - anchor) - Math.abs(b - anchor) || a - b)[0];
        this.queuedPages.delete(nextPage);

        const targetScale = this.zoomScale();
        if (this.renderedZoomByPage.get(nextPage) === targetScale) continue;
        if (this.totalPages() > LARGE_PDF_PRUNE_THRESHOLD && Math.abs(nextPage - anchor) > LARGE_PDF_KEEP_RADIUS) continue;

        const canvas = this.pageCanvases().find(r => Number(r.nativeElement.getAttribute('data-page')) === nextPage)?.nativeElement;
        if (!canvas) continue;

        this.activeRenderPage = nextPage;
        await this.renderSinglePage(nextPage, canvas, targetScale, docGen);
        this.activeRenderPage = null;
      }
    } finally {
      this.activeRenderPage = null;
      this.isRenderPumpRunning = false;
      if (!this.isDestroyed && docGen === this.documentGeneration && this.queuedPages.size > 0) {
        void this.pumpRenderQueue(docGen);
      }
    }
  }

  private async renderSinglePage(pageNum: number, canvas: HTMLCanvasElement, targetScale: number, docGen: number): Promise<void> {
    try {
      const page = await this.pdfDoc.getPage(pageNum);
      if (this.isDestroyed || docGen !== this.documentGeneration) return;

      const baseVp = page.getViewport({ scale: 1.0 });
      const prev = this.basePageSizes.get(pageNum);
      if (!prev || Math.abs(prev.width - baseVp.width) > 1 || Math.abs(prev.height - baseVp.height) > 1) {
        this.basePageSizes.set(pageNum, { width: baseVp.width, height: baseVp.height });
        this.pageDimensionsVersion.update(v => v + 1);
      }

      const dpr = typeof window !== 'undefined' ? Math.min(Math.max(window.devicePixelRatio || 1, 1), 2) : 1;
      const bitmapScale = Math.min(targetScale * dpr, 3.0);
      const dprRatio = bitmapScale / targetScale;
      const viewport = page.getViewport({ scale: bitmapScale });
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      ctx.direction = 'ltr';

      this.activeRenderTask = page.render({ canvasContext: ctx, viewport });
      await this.activeRenderTask.promise;
      this.activeRenderTask = null;

      if (this.isDestroyed || docGen !== this.documentGeneration) return;
      if (this.zoomScale() !== targetScale) { this.queuedPages.add(pageNum); return; }

      stampCanvasWatermark(ctx, viewport.width / dprRatio, viewport.height / dprRatio, this.watermarkText(), dprRatio);
      this.renderedZoomByPage.set(pageNum, targetScale);
      this.renderedPages.update(s => (s.has(pageNum) ? s : new Set(s).add(pageNum)));
      this.pruneDistantPages();
      this.pageRendered.emit({ currentPage: this.currentPage(), totalPages: this.totalPages() });
    } catch (err: any) {
      if (err?.name !== 'RenderingCancelledException') console.error('PDF rendering failed:', err);
    } finally {
      this.activeRenderTask = null;
    }
  }

  private pruneDistantPages(): void {
    if (this.totalPages() <= LARGE_PDF_PRUNE_THRESHOLD) return;
    const anchor = this.currentPage();
    const stale = [...this.renderedZoomByPage.keys()].filter(p => Math.abs(p - anchor) > LARGE_PDF_KEEP_RADIUS);
    if (stale.length === 0) return;

    this.renderedPages.update(prev => {
      const next = new Set(prev);
      for (const p of stale) {
        this.renderedZoomByPage.delete(p);
        next.delete(p);
        const canvas = this.pageCanvases().find(r => Number(r.nativeElement.getAttribute('data-page')) === p)?.nativeElement;
        if (canvas) { canvas.width = 0; canvas.height = 0; }
      }
      return next;
    });
  }

  private resetDocumentState(): void {
    this.cleanupResources();
    this.hasLoadedDoc.set(false);
    this.totalPages.set(1);
    this.currentPage.set(1);
    this.defaultBaseSize = { ...DEFAULT_PAGE_BASE_SIZE };
    this.basePageSizes.clear();
    this.renderedZoomByPage.clear();
    this.queuedPages.clear();
    this.renderedPages.set(new Set());
    this.pageDimensionsVersion.update(v => v + 1);
  }

  private setScrollLock(targetPage: number): void {
    this.clearScrollLock();
    this.scrollLockTarget = targetPage;
    this.scrollLockTimer = setTimeout(() => {
      this.scrollLockTarget = null;
      this.scrollLockTimer = null;
      if (!this.isDestroyed && this.hasLoadedDoc()) this.syncFromViewportScroll();
    }, 650);
  }

  private clearScrollLock(): void {
    this.scrollLockTarget = null;
    if (this.scrollLockTimer) { clearTimeout(this.scrollLockTimer); this.scrollLockTimer = null; }
  }

  private cancelActiveRenderTask(): void {
    try { this.activeRenderTask?.cancel?.(); } catch {}
    this.activeRenderTask = null;
  }

  private cleanupResources(): void {
    this.fetchSub?.unsubscribe();
    this.fetchSub = null;
    this.clearScrollLock();
    if (this.zoomTimer) { clearTimeout(this.zoomTimer); this.zoomTimer = null; }
    if (this.scrollRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.scrollRafId);
      this.scrollRafId = null;
    }
    this.cancelActiveRenderTask();
    this.observer?.disconnect();
    this.observer = null;
    try { this.pdfDoc?.destroy?.(); } catch {}
    this.pdfDoc = null;
  }
}
