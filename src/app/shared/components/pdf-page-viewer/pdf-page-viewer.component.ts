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
  private readonly maxCachedPages = 6;
  private readonly pageCache = new Map<
    string,
    { dataUrl: string; blob: Blob; width: number; height: number }
  >();

  constructor() {
    // Reactively reload when pdfSrc input changes
    effect(() => {
      const src = this.pdfSrc();
      if (!isPlatformBrowser(this.platformId) || !src) return;
      untracked(() => {
        void this.loadDocument(src);
      });
    });

    // Reactively navigate to initialPage ONLY when the external initialPage input itself changes.
    // Reading currentPage/totalPages inside untracked() prevents internal Next/Prev navigation
    // from re-triggering this effect and ping-ponging back to the previous page.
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

  ngOnInit(): void {
    // Document loading is handled reactively by the effect()
  }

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

  private readBlobViaFileReader(blob: Blob): Promise<ArrayBuffer> {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to read PDF blob'));
        }
      };
      reader.onerror = () => reject(reader.error || new Error('FileReader error'));
      reader.readAsArrayBuffer(blob);
    });
  }

  private readBlobAsDataUrl(blob: Blob): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to encode PDF page blob as data URL'));
        }
      };
      reader.onerror = () => reject(reader.error || new Error('FileReader dataUrl error'));
      reader.readAsDataURL(blob);
    });
  }

  private drawDataUrlToCanvas(
    canvas: HTMLCanvasElement,
    dataUrl: string,
    width: number,
    height: number,
    isStale: () => boolean
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (isStale()) {
          resolve(false);
          return;
        }
        try {
          canvas.setAttribute('dir', 'ltr');
          canvas.style.direction = 'ltr';
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(false);
            return;
          }
          (ctx as CanvasRenderingContext2D).direction = 'ltr';
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(true);
        } catch {
          resolve(false);
        }
      };
      img.onerror = () => resolve(false);
      img.src = dataUrl;
    });
  }

  private getPageCacheKey(pageNum: number): string {
    return `${pageNum}@${this.scale()}`;
  }

  private getPageCache(
    pageNum: number
  ): { dataUrl: string; blob: Blob; width: number; height: number } | undefined {
    const key = this.getPageCacheKey(pageNum);
    const entry = this.pageCache.get(key);
    if (!entry) return undefined;
    // Promote hit entry to most-recently-used position
    this.pageCache.delete(key);
    this.pageCache.set(key, entry);
    return entry;
  }

  private putPageCache(
    pageNum: number,
    entry: { dataUrl: string; blob: Blob; width: number; height: number }
  ): void {
    const key = this.getPageCacheKey(pageNum);
    if (this.pageCache.has(key)) {
      this.pageCache.delete(key);
    }
    this.pageCache.set(key, entry);
    if (this.pageCache.size > this.maxCachedPages) {
      const oldestKey = this.pageCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.pageCache.delete(oldestKey);
      }
    }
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

      let pdfData: Uint8Array | ArrayBuffer;
      if (src instanceof File || src instanceof Blob) {
        if (src.size === 0) {
          throw new Error('Empty PDF file');
        }
        try {
          pdfData = typeof src.arrayBuffer === 'function'
            ? await src.arrayBuffer()
            : await this.readBlobViaFileReader(src);
        } catch {
          pdfData = await this.readBlobViaFileReader(src);
        }
      } else if (typeof src === 'string') {
        const res = await fetch(src);
        if (!res.ok) {
          throw new Error(`Failed to fetch PDF (HTTP ${res.status})`);
        }
        pdfData = await res.arrayBuffer();
      } else {
        pdfData = src.slice(0);
      }

      const safeBytes = pdfData instanceof ArrayBuffer
        ? new Uint8Array(pdfData.slice(0))
        : new Uint8Array(pdfData);

      const loadingTask = pdfjsLib.getDocument({ data: safeBytes });
      const loadedDoc = await loadingTask.promise;
      if (this.isDestroyed || genId !== this.currentThumbnailGenId) {
        try {
          loadedDoc?.destroy?.();
        } catch {
          // ignore cleanup on superseded load
        }
        return;
      }

      if (this.pdfDoc && this.pdfDoc !== loadedDoc) {
        try {
          this.pdfDoc.destroy?.();
        } catch {
          // ignore previous doc cleanup
        }
      }
      this.pdfDoc = loadedDoc;

      const numPages = this.pdfDoc.numPages;
      this.totalPages.set(numPages);

      const targetPage = Math.min(Math.max(1, this.initialPage()), numPages);
      this.lastAppliedInitialPage = targetPage;
      this.currentPage.set(targetPage);

      this.pdfLoaded.emit({ totalPages: numPages });
      this.isLoading.set(false);

      // Render the selected page
      await this.renderCurrentPage();

      // Generate thumbnails in background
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

    // Wait for any previously cancelled PDF.js render task to release the canvas lock
    await this.activeRenderSettlement;
    if (this.isDestroyed || token !== this.renderToken) return;

    const pageNum = this.currentPage();
    const canvas = canvasRef.nativeElement;

    // Fast path: paint from bounded LRU cache if this page was recently rendered
    const cached = this.getPageCache(pageNum);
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
      this.pageCache.delete(this.getPageCacheKey(pageNum));
    }

    try {
      const page = await this.pdfDoc.getPage(pageNum);
      if (this.isDestroyed || token !== this.renderToken) return;

      const totalScale = this.scale();
      const viewport = page.getViewport({ scale: totalScale });

      canvas.setAttribute('dir', 'ltr');
      canvas.style.direction = 'ltr';
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Cannot acquire canvas 2D context');

      (ctx as CanvasRenderingContext2D).direction = 'ltr';

      // Clear previous frame
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const renderTask = page.render({
        canvasContext: ctx,
        viewport
      });
      this.currentRenderTask = renderTask;
      const renderPromise: Promise<void> = Promise.resolve(renderTask.promise);
      this.activeRenderSettlement = renderPromise.then(
        () => undefined,
        () => undefined
      );

      await renderPromise;
      if (this.currentRenderTask === renderTask) {
        this.currentRenderTask = null;
      }
      if (this.isDestroyed || token !== this.renderToken) return;

      // Canvas is now visibly painted — hide the loading overlay immediately
      this.isRendering.set(false);

      // Encode once asynchronously via toBlob to avoid blocking the main thread with double WebP encoding
      this.encodingToken = token;
      let blob: Blob;
      let dataUrl: string;
      try {
        blob = await new Promise<Blob>((resolve) => {
          canvas.toBlob((b) => resolve(b || new Blob()), 'image/webp', 0.92);
        });
        if (this.isDestroyed || token !== this.renderToken) return;

        if (blob.size > 0) {
          try {
            dataUrl = await this.readBlobAsDataUrl(blob);
          } catch {
            dataUrl = canvas.toDataURL('image/webp', 0.92);
          }
        } else {
          dataUrl = canvas.toDataURL('image/webp', 0.92);
        }
      } finally {
        if (this.encodingToken === token) {
          this.encodingToken = 0;
        }
      }
      if (this.isDestroyed || token !== this.renderToken) return;

      const renderedWidth = canvas.width;
      const renderedHeight = canvas.height;
      this.putPageCache(pageNum, {
        dataUrl,
        blob,
        width: renderedWidth,
        height: renderedHeight
      });

      this.pageRendered.emit({
        pageNumber: pageNum,
        totalPages: this.totalPages(),
        canvas,
        blob,
        dataUrl,
        width: renderedWidth,
        height: renderedHeight
      });
    } catch (err: any) {
      if (err?.name === 'RenderingCancelledException' || token !== this.renderToken) {
        return; // Normal when switching pages quickly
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

    // Thumbnail scale 0.25 for minimal memory footprint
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
          thumbs.push({
            pageNumber: p,
            dataUrl: offCanvas.toDataURL('image/jpeg', 0.7)
          });
          // Update signals progressively every 3 pages or at the end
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
          // Thumbnail was preempted by main page navigation — retry after navigation settles
          p--;
          continue;
        }
        // Skip failed thumbnail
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
    const page = await this.pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.setAttribute('dir', 'ltr');
    canvas.style.direction = 'ltr';
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot acquire canvas 2D context');
    (ctx as CanvasRenderingContext2D).direction = 'ltr';
    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/webp', 0.92);
    return { canvas, dataUrl };
  }

  goToPage(num: number): void {
    const target = Math.max(1, Math.min(this.totalPages(), num));
    if (target !== this.currentPage()) {
      const now = Date.now();
      const isCached = this.pageCache.has(this.getPageCacheKey(target));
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
