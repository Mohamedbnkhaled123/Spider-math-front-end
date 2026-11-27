import {
  Component,
  ChangeDetectionStrategy,
  computed,
  signal,
  input,
  output,
  inject,
  ElementRef,
  OnInit,
  OnDestroy,
  PLATFORM_ID,
  viewChild,
  effect
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';

import { AppIconComponent } from '../app-icon/app-icon.component';
import { PreventContextCopyDirective } from '../../directives/prevent-context-copy.directive';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { loadPdfJsLib } from '../../../core/utils/pdfjs-loader.util';
import { IPdfPrintEvent } from './protected-pdf-canvas.models';

@Component({
  selector: 'app-protected-pdf-canvas',
  standalone: true,
  imports: [CommonModule, AppIconComponent, PreventContextCopyDirective],
  templateUrl: './protected-pdf-canvas.component.html',
  styleUrl: './protected-pdf-canvas.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProtectedPdfCanvasComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  readonly langService = inject(LangService);

  // Inputs
  readonly lectureId = input.required<string>();
  readonly fileId = input.required<string>();
  readonly documentTitle = input<string>('مذكرة الشرح والتمارين — سبايدر ماث');
  readonly isPrintAllowed = input<boolean>(false);
  readonly watermarkText = input<string>('');

  // Outputs
  readonly pageRendered = output<{ currentPage: number; totalPages: number }>();
  readonly printAttempted = output<IPdfPrintEvent>();

  // Canvas & Viewport ViewChildren
  readonly pdfCanvas = viewChild<ElementRef<HTMLCanvasElement>>('pdfCanvas');
  readonly pdfViewport = viewChild<ElementRef<HTMLDivElement>>('pdfViewport');

  // Signals
  readonly currentPage = signal<number>(1);
  readonly totalPages = signal<number>(1);
  readonly zoomScale = signal<number>(1.25);
  readonly scale = this.zoomScale;
  readonly isZoomedIn = computed<boolean>(() => this.zoomScale() > 1.25);
  readonly isPanning = signal<boolean>(false);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  private pdfDoc: any = null;
  private currentRenderingTask: any = null;
  private isDestroyed = false;
  private activePanPointerId: number | null = null;
  private panStartX = 0;
  private panStartY = 0;
  private panStartScrollLeft = 0;
  private panStartScrollTop = 0;

  constructor() {
    effect(() => {
      const lecId = this.lectureId();
      const fId = this.fileId();
      if (!isPlatformBrowser(this.platformId) || !lecId) return;
      this.loadPdfJsAndDocument();
    });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadPdfJsAndDocument();
    }
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    if (this.currentRenderingTask) {
      try {
        this.currentRenderingTask.cancel?.();
      } catch {}
    }
  }

  zoomIn(): void {
    if (this.zoomScale() < 2.5) {
      const center = this.captureViewportCenter();
      this.zoomScale.update(s => Math.min(2.5, Math.round((s + 0.25) * 100) / 100));
      this.renderCurrentPage(center);
    }
  }

  zoomOut(): void {
    if (this.zoomScale() > 0.75) {
      const center = this.captureViewportCenter();
      this.zoomScale.update(s => Math.max(0.75, Math.round((s - 0.25) * 100) / 100));
      this.renderCurrentPage(center);
    }
  }

  resetZoom(): void {
    if (this.zoomScale() !== 1.25) {
      this.zoomScale.set(1.25);
      this.renderCurrentPage({ ratioX: 0.5, ratioY: 0 });
    }
  }

  onViewportPointerDown(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const el = this.pdfViewport()?.nativeElement;
    if (!el) return;
    const canScroll = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    if (!canScroll) return;

    this.activePanPointerId = event.pointerId;
    this.panStartX = event.clientX;
    this.panStartY = event.clientY;
    this.panStartScrollLeft = el.scrollLeft;
    this.panStartScrollTop = el.scrollTop;
    this.isPanning.set(true);
    try {
      el.setPointerCapture?.(event.pointerId);
    } catch {}
    event.preventDefault();
  }

  onViewportPointerMove(event: PointerEvent): void {
    if (this.activePanPointerId !== event.pointerId) return;
    const el = this.pdfViewport()?.nativeElement;
    if (!el) return;
    const dx = event.clientX - this.panStartX;
    const dy = event.clientY - this.panStartY;
    el.scrollLeft = this.panStartScrollLeft - dx;
    el.scrollTop = this.panStartScrollTop - dy;
  }

  onViewportPointerUp(event: PointerEvent): void {
    if (this.activePanPointerId !== event.pointerId) return;
    const el = this.pdfViewport()?.nativeElement;
    try {
      el?.releasePointerCapture?.(event.pointerId);
    } catch {}
    this.activePanPointerId = null;
    this.isPanning.set(false);
  }

  nextPage(): void {
    if (this.currentPage() < this.totalPages()) {
      this.currentPage.update(p => p + 1);
      this.renderCurrentPage();
    }
  }

  prevPage(): void {
    if (this.currentPage() > 1) {
      this.currentPage.update(p => p - 1);
      this.renderCurrentPage();
    }
  }

  readonly isPrinting = signal<boolean>(false);
  readonly printProgress = signal<{ current: number; total: number } | null>(null);

  async printDocument(): Promise<void> {
    this.printAttempted.emit({
      isPrintAllowed: this.isPrintAllowed(),
      timestamp: Date.now()
    });

    if (!this.isPrintAllowed()) {
      alert('الطباعة غير مصرح بها.');
      return;
    }

    if (!isPlatformBrowser(this.platformId) || !this.pdfDoc) return;
    if (this.isPrinting()) return;

    try {
      this.isPrinting.set(true);
      const total = this.totalPages();
      this.printProgress.set({ current: 0, total });

      // Create hidden iframe to isolate document printing away from website layout
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.style.pointerEvents = 'none';
      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentWindow?.document;
      if (!iframeDoc) {
        document.body.removeChild(iframe);
        this.isPrinting.set(false);
        this.printProgress.set(null);
        return;
      }

      iframeDoc.open();
      iframeDoc.write(`
        <!DOCTYPE html>
        <html dir="rtl">
          <head>
            <meta charset="utf-8">
            <title>${this.documentTitle() || 'مذكرة الشرح والتمارين'}</title>
            <style>
              @page {
                size: A4 portrait;
                margin: 0mm;
              }
              html, body {
                margin: 0;
                padding: 0;
                background: #ffffff;
                width: 100%;
              }
              #print-container, .print-page {
                direction: ltr !important;
              }
              .print-page {
                page-break-after: always;
                page-break-inside: avoid;
                break-after: page;
                break-inside: avoid;
                width: 100vw;
                height: 100vh;
                display: flex;
                align-items: center;
                justify-content: center;
                box-sizing: border-box;
                padding: 0;
                margin: 0;
                overflow: hidden;
              }
              .print-page:last-child {
                page-break-after: auto;
                break-after: auto;
              }
              .print-page img {
                width: 100%;
                height: 100%;
                object-fit: contain;
                display: block;
              }
            </style>
          </head>
          <body>
            <div id="print-container"></div>
          </body>
        </html>
      `);
      iframeDoc.close();

      const container = iframeDoc.getElementById('print-container');
      const scale = 2.0; // Sharp 300DPI equivalent for crisp, crystal-clear printing

      for (let pageNum = 1; pageNum <= total; pageNum++) {
        this.printProgress.set({ current: pageNum, total });
        const page = await this.pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale });

        const offscreenCanvas = document.createElement('canvas');
        offscreenCanvas.setAttribute('dir', 'ltr');
        offscreenCanvas.style.direction = 'ltr';
        offscreenCanvas.width = viewport.width;
        offscreenCanvas.height = viewport.height;
        const ctx = offscreenCanvas.getContext('2d');

        if (ctx) {
          (ctx as CanvasRenderingContext2D).direction = 'ltr';
          await page.render({ canvasContext: ctx, viewport }).promise;
          this.stampCanvasWatermark(ctx, offscreenCanvas.width, offscreenCanvas.height);

          const pageDiv = iframeDoc.createElement('div');
          pageDiv.className = 'print-page';
          const img = iframeDoc.createElement('img');
          img.src = offscreenCanvas.toDataURL('image/jpeg', 0.92);
          pageDiv.appendChild(img);
          container?.appendChild(pageDiv);
        }
      }

      this.printProgress.set(null);
      this.isPrinting.set(false);

      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 5000);
      }, 500);

    } catch (err) {
      console.error('Print generation failed:', err);
      this.isPrinting.set(false);
      this.printProgress.set(null);
    }
  }

  retryLoad(): void {
    this.loadPdfJsAndDocument();
  }

  private loadPdfJsAndDocument(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    loadPdfJsLib()
      .then((pdfjsLib) => {
        if (this.isDestroyed) return;
        this.fetchBinaryPdfStream(pdfjsLib);
      })
      .catch(() => {
        if (this.isDestroyed) return;
        this.isLoading.set(false);
        this.errorMessage.set('تعذر تحميل PDF. تحقق من الإنترنت.');
      });
  }

  private fetchBinaryPdfStream(pdfjsLib: any): void {
    const rawFileId = this.fileId() ? this.fileId().trim() : '';
    const url = rawFileId
      ? (rawFileId.includes('/') || rawFileId.includes(':')
          ? `/api/v1/lectures/${this.lectureId()}/pdf/stream?fileId=${encodeURIComponent(rawFileId)}`
          : `/api/v1/lectures/${this.lectureId()}/pdf/${encodeURIComponent(rawFileId)}/stream`)
      : `/api/v1/lectures/${this.lectureId()}/pdf/stream`;

    this.http.get(url, { responseType: 'arraybuffer' }).subscribe({
      next: buffer => {
        const lib = pdfjsLib || window.pdfjsLib;
        if (!lib?.getDocument) {
          this.isLoading.set(false);
          this.errorMessage.set('تعذر تحميل PDF. تحقق من الإنترنت.');
          return;
        }
        const loadingTask = lib.getDocument({ data: buffer });
        loadingTask.promise.then(
          (doc: any) => {
            this.pdfDoc = doc;
            this.totalPages.set(doc.numPages);
            this.isLoading.set(false);
            this.errorMessage.set(null);
            this.currentPage.set(1);
            this.renderCurrentPage();
          },
          (err: any) => {
            this.isLoading.set(false);
            this.errorMessage.set('تعذر عرض الـ PDF. الملف غير صالح.');
          }
        );
      },
      error: (err) => {
        this.isLoading.set(false);
        let msg = 'تعذر جلب الـ PDF.';
        if (err?.error instanceof ArrayBuffer) {
          try {
            const text = new TextDecoder('utf-8').decode(err.error);
            const parsed = JSON.parse(text);
            if (parsed?.error?.message) {
              msg = parsed.error.message;
            }
          } catch {}
        } else if (err?.error?.error?.message) {
          msg = err.error.error.message;
        } else if (err?.error?.message) {
          msg = err.error.message;
        }
        this.errorMessage.set(msg);
      }
    });
  }

  private captureViewportCenter(): { ratioX: number; ratioY: number } | null {
    const el = this.pdfViewport()?.nativeElement;
    if (!el || el.scrollWidth <= 0 || el.scrollHeight <= 0) return null;
    const isHorizontallyScrollable = el.scrollWidth > el.clientWidth + 1;
    const isVerticallyScrollable = el.scrollHeight > el.clientHeight + 1;
    const ratioX = isHorizontallyScrollable
      ? (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth
      : 0.5;
    const ratioY = isVerticallyScrollable
      ? (el.scrollTop + el.clientHeight / 2) / el.scrollHeight
      : 0;
    return {
      ratioX: Math.min(1, Math.max(0, ratioX)),
      ratioY: Math.min(1, Math.max(0, ratioY))
    };
  }

  private restoreViewportCenter(center: { ratioX: number; ratioY: number } | null): void {
    if (!center) return;
    const apply = () => {
      const el = this.pdfViewport()?.nativeElement;
      if (!el) return;
      const targetLeft = Math.max(0, Math.round(center.ratioX * el.scrollWidth - el.clientWidth / 2));
      const targetTop =
        center.ratioY === 0
          ? 0
          : Math.max(0, Math.round(center.ratioY * el.scrollHeight - el.clientHeight / 2));
      el.scrollLeft = targetLeft;
      el.scrollTop = targetTop;
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => apply());
    } else {
      apply();
    }
  }

  private async renderCurrentPage(
    preserveCenter: { ratioX: number; ratioY: number } | null = null
  ): Promise<void> {
    const canvas = this.pdfCanvas()?.nativeElement;
    if (!canvas || !this.pdfDoc) return;

    if (this.currentRenderingTask) {
      try {
        this.currentRenderingTask.cancel?.();
      } catch {}
      this.currentRenderingTask = null;
    }

    try {
      const page = await this.pdfDoc.getPage(this.currentPage());
      const viewport = page.getViewport({ scale: this.zoomScale() });
      const context = canvas.getContext('2d');
      if (!context) return;

      canvas.setAttribute('dir', 'ltr');
      canvas.style.direction = 'ltr';
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      this.restoreViewportCenter(preserveCenter);

      (context as CanvasRenderingContext2D).direction = 'ltr';

      this.currentRenderingTask = page.render({
        canvasContext: context,
        viewport
      });

      await this.currentRenderingTask.promise;
      this.currentRenderingTask = null;

      this.stampCanvasWatermark(context, canvas.width, canvas.height);
      this.restoreViewportCenter(preserveCenter);
      this.pageRendered.emit({
        currentPage: this.currentPage(),
        totalPages: this.totalPages()
      });
    } catch (err: any) {
      if (err?.name === 'RenderingCancelledException') {
        return; // Normal when switching pages or zoom quickly
      }
      console.error('PDF rendering failed:', err);
    }
  }

  private stampCanvasWatermark(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.save();
    ctx.font = 'bold 16px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(109, 40, 217, 0.12)';
    ctx.textAlign = 'center';
    ctx.rotate(-Math.PI / 6);

    const stepX = 280;
    const stepY = 180;
    const text = this.watermarkText();

    for (let x = -width; x < width * 2; x += stepX) {
      for (let y = -height; y < height * 2; y += stepY) {
        ctx.fillText(text, x, y);
      }
    }
    ctx.restore();
  }
}
