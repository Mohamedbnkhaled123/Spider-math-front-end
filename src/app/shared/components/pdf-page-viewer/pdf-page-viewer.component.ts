import {
  Component,
  ChangeDetectionStrategy,
  signal,
  input,
  output,
  inject,
  ElementRef,
  OnInit,
  OnDestroy,
  PLATFORM_ID,
  viewChild,
  effect,
  untracked
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { loadPdfJsLib } from '../../../core/utils/pdfjs-loader.util';
import { IPdfPageRenderEvent, IPdfThumbnail } from './pdf-page-viewer.models';
import {
  PdfPageLruCache,
  drawDataUrlToCanvasElement,
  encodeCanvasToWebpPayload,
  readPdfSourceBytes,
  renderPdfPageOffscreen
} from './pdf-page-render.engine';
import { extractPdfPageTextLayer } from './pdf-page-text-layer.util';

@Component({
  selector: 'app-pdf-page-viewer',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './pdf-page-viewer.component.html',
  styleUrl: './pdf-page-viewer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PdfPageViewerComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  readonly langService = inject(LangService);

  // Inputs
  readonly pdfSrc = input<File | Blob | ArrayBuffer | string | null>(null);
  readonly initialPage = input<number>(1);
  readonly scale = input<number>(2.0); // 2.0x High-DPI for crystal-clear math equations
  readonly showThumbnails = input<boolean>(true);

  // Outputs
  readonly pageRendered = output<IPdfPageRenderEvent>();
  readonly pageChanged = output<number>();
  readonly pdfLoaded = output<{ totalPages: number }>();
  readonly errorOccurred = output<string>();

  // Canvas ViewChild
  readonly mainCanvas = viewChild<ElementRef<HTMLCanvasElement>>('mainCanvas');

  // Signals
  readonly currentPage = signal<number>(1);
  readonly totalPages = signal<number>(0);
  readonly zoomFactor = signal<number>(1.0);
  readonly isLoading = signal<boolean>(false);
  readonly isRendering = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly thumbnails = signal<IPdfThumbnail[]>([]);

  private pdfDoc: any = null;
  private currentRenderTask: any = null;
  private currentThumbnailRenderTask: any = null;
  private activeRenderSettlement: Promise<void> = Promise.resolve();
  private renderToken = 0;
  private encodingToken = 0;
  private pendingRenderTimer: ReturnType<typeof setTimeout> | null = null;
  private lastNavigationAt = 0;
  private lastAppliedInitialPage: number | null = null;
  private isDestroyed = false;
  private lastLoadedSrc: File | Blob | ArrayBuffer | string | null = null;
  private currentThumbnailGenId = 0;
  private readonly pageCache = new PdfPageLruCache(6);

  constructor() {
    effect(() => {
      const src = this.pdfSrc();
      if (!isPlatformBrowser(this.platformId) || !src) return;
      untracked(() => {
        void this.loadDocument(src);
      });
    });

    effect(() => {
      const page = this.initialPage();
      untracked(() => {
        if (page === this.lastAppliedInitialPage) return;
        this.lastAppliedInitialPage = page;
        if (!isPlatformBrowser(this.platformId) || !this.pdfDoc || this.isDestroyed) return;
        if (page >= 1 && page <= this.totalPages() && page !== this.currentPage()) {
          this.goToPage(page);
        }
      });
    });
  }

  ngOnInit(): void {}

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.renderToken++;
    this.encodingToken = 0;
    this.currentThumbnailGenId++;
    this.clearPendingRenderTimer();
    this.cancelActiveRenderTask();
    this.cancelActiveThumbnailTask();
    this.pageCache.clear();
    if (this.pdfDoc) {
      try {
        this.pdfDoc.destroy?.();
      } catch {
        // ignore
      }
    }
  }

  private clearPendingRenderTimer(): void {
    if (this.pendingRenderTimer !== null) {
      clearTimeout(this.pendingRenderTimer);
      this.pendingRenderTimer = null;
    }
  }

  private cancelActiveRenderTask(): void {
    if (this.currentRenderTask) {
      const task = this.currentRenderTask;
      this.currentRenderTask = null;
      try {
        task.cancel?.();
      } catch {
        // ignore cancel exception
      }
    }
  }

  private cancelActiveThumbnailTask(): void {
    if (this.currentThumbnailRenderTask) {
      const task = this.currentThumbnailRenderTask;
      this.currentThumbnailRenderTask = null;
      try {
        task.cancel?.();
      } catch {
        // ignore cancel exception
      }
    }
  }

  private async getPdfJsLib(): Promise<any> {
    return loadPdfJsLib({ preferDynamicImport: true });
  }

  // Thin wrapper preserved for spec contract
  private drawDataUrlToCanvas(
    canvas: HTMLCanvasElement,
    dataUrl: string,
    width: number,
    height: number,
    isStale: () => boolean
  ): Promise<boolean> {
    return drawDataUrlToCanvasElement(canvas, dataUrl, width, height, isStale);
  }

  async loadDocument(src: File | Blob | ArrayBuffer | string): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.lastLoadedSrc === src && this.pdfDoc) return;

    this.lastLoadedSrc = src;
    this.clearPendingRenderTimer();
    this.renderToken++;
    this.encodingToken = 0;
    this.cancelActiveRenderTask();
    this.cancelActiveThumbnailTask();
    this.pageCache.clear();
    const genId = ++this.currentThumbnailGenId;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.thumbnails.set([]);

    try {
      const pdfjsLib = await this.getPdfJsLib();
      const safeBytes = await readPdfSourceBytes(src);

      const loadingTask = pdfjsLib.getDocument({ data: safeBytes, isEvalSupported: false });
      const loadedDoc = await loadingTask.promise;
      if (this.isDestroyed || genId !== this.currentThumbnailGenId) {
        try {
          loadedDoc?.destroy?.();
        } catch {}
        return;
      }

      if (this.pdfDoc && this.pdfDoc !== loadedDoc) {
        try {
          this.pdfDoc.destroy?.();
        } catch {}
      }
      this.pdfDoc = loadedDoc;

      const numPages = this.pdfDoc.numPages;
      this.totalPages.set(numPages);

      const targetPage = Math.min(Math.max(1, this.initialPage()), numPages);
      this.lastAppliedInitialPage = targetPage;
      this.currentPage.set(targetPage);

      this.pdfLoaded.emit({ totalPages: numPages });
      this.isLoading.set(false);

      await this.renderCurrentPage();

      if (this.showThumbnails() && !this.isDestroyed) {
        void this.generateThumbnails(genId);
      }
    } catch (err: any) {
      if (this.isDestroyed) return;
      this.lastLoadedSrc = null;
      console.error('Failed to load PDF document:', err);
      const msg = this.langService.isArabic()
        ? 'تعذر فتح ملف PDF. تحقق من الملف وأعد المحاولة.'
        : 'Unable to open PDF. Verify file and try again.';
      this.errorMessage.set(msg);
      this.errorOccurred.emit(msg);
      this.isLoading.set(false);
    }
  }

  private scheduleRenderCurrentPage(delayMs: number): void {
    if (!isPlatformBrowser(this.platformId) || !this.pdfDoc || this.isDestroyed) return;

    this.clearPendingRenderTimer();
    const token = ++this.renderToken;
    this.cancelActiveRenderTask();
    this.cancelActiveThumbnailTask();
    this.isRendering.set(true);

    if (delayMs > 0) {
      this.pendingRenderTimer = setTimeout(() => {
        this.pendingRenderTimer = null;
        if (this.isDestroyed || token !== this.renderToken) return;
        void this.executeRenderCurrentPage(token);
      }, delayMs);
      return;
    }

    void this.executeRenderCurrentPage(token);
  }

  async renderCurrentPage(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.pdfDoc || this.isDestroyed) return;
    this.clearPendingRenderTimer();
    const token = ++this.renderToken;
    this.cancelActiveRenderTask();
    this.cancelActiveThumbnailTask();
    this.isRendering.set(true);
    await this.executeRenderCurrentPage(token);
  }

  private async executeRenderCurrentPage(token: number): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.pdfDoc || this.isDestroyed) return;
    if (token !== this.renderToken) return;

    const canvasRef = this.mainCanvas();
    if (!canvasRef) {
      this.pendingRenderTimer = setTimeout(() => {
        this.pendingRenderTimer = null;
        if (!this.isDestroyed && token === this.renderToken) {
          void this.executeRenderCurrentPage(token);
        }
      }, 50);
      return;
    }

    await this.activeRenderSettlement;
    if (this.isDestroyed || token !== this.renderToken) return;

    const pageNum = this.currentPage();
    const totalScale = this.scale();
    const canvas = canvasRef.nativeElement;

    const cached = this.pageCache.get(pageNum, totalScale);
    if (cached) {
      const drawn = await this.drawDataUrlToCanvas(
        canvas,
        cached.dataUrl,
        cached.width,
        cached.height,
        () => this.isDestroyed || token !== this.renderToken
      );
      if (this.isDestroyed || token !== this.renderToken) return;
      if (drawn) {
        this.isRendering.set(false);
        this.pageRendered.emit({
          pageNumber: pageNum,
          totalPages: this.totalPages(),
          canvas,
          blob: cached.blob,
          dataUrl: cached.dataUrl,
          width: cached.width,
          height: cached.height
        });
        return;
      }
      this.pageCache.delete(pageNum, totalScale);
    }

    try {
      const page = await this.pdfDoc.getPage(pageNum);
      if (this.isDestroyed || token !== this.renderToken) return;

      const viewport = page.getViewport({ scale: totalScale });
      canvas.setAttribute('dir', 'ltr');
      canvas.style.direction = 'ltr';
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Cannot acquire canvas 2D context');

      (ctx as CanvasRenderingContext2D).direction = 'ltr';
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const renderTask = page.render({ canvasContext: ctx, viewport });
      this.currentRenderTask = renderTask;
      const renderPromise: Promise<void> = Promise.resolve(renderTask.promise);
      this.activeRenderSettlement = renderPromise.then(() => undefined, () => undefined);

      await renderPromise;
      if (this.currentRenderTask === renderTask) {
        this.currentRenderTask = null;
      }
      if (this.isDestroyed || token !== this.renderToken) return;

      this.isRendering.set(false);

      this.encodingToken = token;
      let encoded: { blob: Blob; dataUrl: string } | null = null;
      try {
        encoded = await encodeCanvasToWebpPayload(
          canvas,
          () => this.isDestroyed || token !== this.renderToken
        );
      } finally {
        if (this.encodingToken === token) {
          this.encodingToken = 0;
        }
      }
      if (!encoded || this.isDestroyed || token !== this.renderToken) return;

      const renderedWidth = canvas.width;
      const renderedHeight = canvas.height;
      this.pageCache.put(pageNum, totalScale, {
        dataUrl: encoded.dataUrl,
        blob: encoded.blob,
        width: renderedWidth,
        height: renderedHeight
      });

      this.pageRendered.emit({
        pageNumber: pageNum,
        totalPages: this.totalPages(),
        canvas,
        blob: encoded.blob,
        dataUrl: encoded.dataUrl,
        width: renderedWidth,
        height: renderedHeight
      });
    } catch (err: any) {
      if (err?.name === 'RenderingCancelledException' || token !== this.renderToken) {
        return;
      }
      console.error('Page rendering error:', err);
      this.isRendering.set(false);
    }
  }

  private async yieldForMainRender(genId: number): Promise<boolean> {
    await new Promise<void>((resolve) => setTimeout(resolve, 16));
    while (
      !this.isDestroyed &&
      genId === this.currentThumbnailGenId &&
      (this.isRendering() ||
        this.encodingToken !== 0 ||
        this.pendingRenderTimer !== null ||
        Date.now() - this.lastNavigationAt < 350)
    ) {
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
    }
    return !this.isDestroyed && genId === this.currentThumbnailGenId;
  }

  private async generateThumbnails(genId: number): Promise<void> {
    if (!this.pdfDoc || this.isDestroyed) return;

    const total = this.totalPages();
    const thumbs: IPdfThumbnail[] = [];
    const thumbScale = 0.25;

    for (let p = 1; p <= total; p++) {
      const canContinue = await this.yieldForMainRender(genId);
      if (!canContinue) break;
      try {
        const page = await this.pdfDoc.getPage(p);
        if (this.isDestroyed || genId !== this.currentThumbnailGenId) break;
        const viewport = page.getViewport({ scale: thumbScale });
        const offCanvas = document.createElement('canvas');
        offCanvas.setAttribute('dir', 'ltr');
        offCanvas.style.direction = 'ltr';
        offCanvas.width = viewport.width;
        offCanvas.height = viewport.height;
        const ctx = offCanvas.getContext('2d');
        if (ctx) {
          (ctx as CanvasRenderingContext2D).direction = 'ltr';
          const thumbTask = page.render({ canvasContext: ctx, viewport });
          this.currentThumbnailRenderTask = thumbTask;
          try {
            await thumbTask.promise;
          } finally {
            if (this.currentThumbnailRenderTask === thumbTask) {
              this.currentThumbnailRenderTask = null;
            }
          }
          if (this.isDestroyed || genId !== this.currentThumbnailGenId) break;
          thumbs.push({ pageNumber: p, dataUrl: offCanvas.toDataURL('image/jpeg', 0.7) });
          if (p % 3 === 0 || p === total) {
            this.thumbnails.set([...thumbs]);
          }
        }
      } catch (err: any) {
        if (
          err?.name === 'RenderingCancelledException' &&
          !this.isDestroyed &&
          genId === this.currentThumbnailGenId
        ) {
          p--;
          continue;
        }
      }
    }
  }

  async renderPageToDataUrl(
    pageNum: number,
    scale = 2.0
  ): Promise<{ canvas: HTMLCanvasElement; dataUrl: string }> {
    if (!this.pdfDoc) {
      throw new Error('PDF document not loaded');
    }
    return renderPdfPageOffscreen(this.pdfDoc, pageNum, scale);
  }

  async extractPageTextLayer(pageNum: number): Promise<string | null> {
    if (!this.pdfDoc) {
      return null;
    }
    return extractPdfPageTextLayer(this.pdfDoc, pageNum);
  }

  goToPage(num: number): void {
    const target = Math.max(1, Math.min(this.totalPages(), num));
    if (target !== this.currentPage()) {
      const now = Date.now();
      const isCached = this.pageCache.has(target, this.scale());
      const isRapid =
        !isCached &&
        (this.isRendering() || this.encodingToken !== 0 || now - this.lastNavigationAt < 180);
      this.lastNavigationAt = now;
      this.lastAppliedInitialPage = target;
      this.currentPage.set(target);
      this.pageChanged.emit(target);
      this.scheduleRenderCurrentPage(isRapid ? 85 : 0);
    }
  }

  nextPage(): void {
    if (this.currentPage() < this.totalPages()) {
      this.goToPage(this.currentPage() + 1);
    }
  }

  prevPage(): void {
    if (this.currentPage() > 1) {
      this.goToPage(this.currentPage() - 1);
    }
  }

  zoomIn(): void {
    if (this.zoomFactor() < 2.5) {
      this.zoomFactor.update((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100));
    }
  }

  zoomOut(): void {
    if (this.zoomFactor() > 0.5) {
      this.zoomFactor.update((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100));
    }
  }

  resetZoom(): void {
    if (this.zoomFactor() !== 1.0) {
      this.zoomFactor.set(1.0);
    }
  }
}
