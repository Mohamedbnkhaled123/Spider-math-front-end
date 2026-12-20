import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  ICertificateLayoutConfig,
  ICertificateSummary
} from '../../../core/services/certificates.models';
import {
  buildCertificateVerifyUrl,
  downloadCertificatePng,
  printCertificateAsPdf,
  renderCertificateToCanvas
} from '../../utils/certificate-canvas.util';

@Component({
  selector: 'app-certificate-preview-modal',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (certificate(); as cert) {
      <div
        class="fixed inset-0 z-layer-modal bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        data-testid="certificate-preview-modal"
        (click)="closed.emit()"
      >
        <div
          class="w-full max-w-4xl rounded-2xl border border-surface-border bg-surface-card shadow-2xl overflow-hidden my-auto"
          (click)="$event.stopPropagation()"
        >
          <!-- Header -->
          <div class="px-5 py-4 border-b border-surface-border flex items-center justify-between gap-3">
            <div class="min-w-0 text-start">
              <h3 class="text-sm sm:text-base font-semibold text-text-primary truncate flex items-center gap-2">
                <app-icon name="award" [size]="18" [strokeWidth]="1.75" className="text-brand-primary dark:text-brand-accent shrink-0" />
                <span>{{ langService.isArabic() ? cert.titleAr : (cert.titleEn || cert.titleAr) }}</span>
              </h3>
              <p class="text-xs text-text-secondary font-numeric mt-0.5">
                <bdi dir="ltr">{{ cert.serialNumber }}</bdi>
                • {{ cert.studentName }}
              </p>
            </div>

            <button
              type="button"
              (click)="closed.emit()"
              class="w-8 h-8 rounded-xl border border-surface-border bg-surface-bg hover:border-brand-primary text-text-muted hover:text-text-primary flex items-center justify-center transition-colors cursor-pointer shrink-0"
              [attr.aria-label]="langService.isArabic() ? 'إغلاق' : 'Close'"
            >
              <app-icon name="x" [size]="16" />
            </button>
          </div>

          <!-- Canvas Preview -->
          <div class="p-4 sm:p-5 bg-surface-bg/70 space-y-4">
            <div class="relative rounded-xl border border-surface-border overflow-hidden bg-surface-card aspect-[1600/1131] flex items-center justify-center">
              <canvas
                #certCanvas
                class="w-full h-full object-contain block"
                data-testid="certificate-canvas"
              ></canvas>

              @if (isRendering()) {
                <div class="absolute inset-0 bg-surface-card/80 flex items-center justify-center">
                  <span class="text-xs font-medium text-text-secondary">
                    {{ langService.isArabic() ? 'جاري تجهيز الشهادة...' : 'Rendering certificate...' }}
                  </span>
                </div>
              }
            </div>

            <!-- Action Bar -->
            <div class="flex flex-wrap items-center justify-between gap-3">
              <a
                [routerLink]="['/verify', cert.serialNumber]"
                target="_blank"
                class="inline-flex items-center gap-1.5 text-xs font-medium text-brand-primary dark:text-brand-accent hover:underline"
              >
                <app-icon name="shield" [size]="14" />
                <span>{{ langService.isArabic() ? 'فتح صفحة التحقق الرسمية' : 'Open Official Verify Page' }}</span>
              </a>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (click)="copyVerifyLink(cert.serialNumber)"
                  class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-surface-border bg-surface-card hover:border-brand-primary text-xs font-medium text-text-primary transition-colors cursor-pointer"
                >
                  <app-icon [name]="copied() ? 'check' : 'copy'" [size]="14" />
                  <span>
                    {{ copied()
                      ? (langService.isArabic() ? 'تم نسخ الرابط' : 'Link Copied')
                      : (langService.isArabic() ? 'نسخ رابط التحقق' : 'Copy Verify Link') }}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="download-cert-png-btn"
                  [disabled]="isRendering()"
                  (click)="onDownloadPng(cert)"
                  class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-surface-border bg-surface-card hover:border-brand-primary text-xs font-semibold text-text-primary transition-colors cursor-pointer disabled:opacity-50"
                >
                  <app-icon name="download" [size]="14" />
                  <span>{{ langService.isArabic() ? 'تحميل صورة' : 'Download Image' }}</span>
                </button>

                <button
                  type="button"
                  data-testid="print-cert-pdf-btn"
                  [disabled]="isRendering()"
                  (click)="onPrintPdf(cert)"
                  class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <app-icon name="file-text" [size]="14" />
                  <span>{{ langService.isArabic() ? 'طباعة / حفظ PDF' : 'Print / Save PDF' }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    }
  `
})
export class CertificatePreviewModalComponent {
  private readonly platformId = inject(PLATFORM_ID);
  readonly langService = inject(LangService);

  readonly certificate = input<ICertificateSummary | null>(null);
  readonly templateUrl = input<string | null>(null);
  readonly layout = input<ICertificateLayoutConfig | null>(null);

  readonly closed = output<void>();

  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('certCanvas');
  readonly isRendering = signal<boolean>(false);
  readonly copied = signal<boolean>(false);

  constructor() {
    effect(() => {
      const cert = this.certificate();
      const canvasEl = this.canvasRef()?.nativeElement;
      const tplUrl = this.templateUrl();
      const cfg = this.layout();

      if (!cert || !canvasEl || !isPlatformBrowser(this.platformId)) return;

      this.isRendering.set(true);
      void renderCertificateToCanvas(canvasEl, cert, tplUrl, cfg).finally(() => {
        this.isRendering.set(false);
      });
    });
  }

  onDownloadPng(cert: ICertificateSummary): void {
    const canvasEl = this.canvasRef()?.nativeElement;
    if (!canvasEl) return;
    downloadCertificatePng(canvasEl, cert.serialNumber);
  }

  onPrintPdf(cert: ICertificateSummary): void {
    const canvasEl = this.canvasRef()?.nativeElement;
    if (!canvasEl) return;
    printCertificateAsPdf(canvasEl, cert.titleAr || cert.titleEn, cert.serialNumber);
  }

  copyVerifyLink(serial: string): void {
    if (!isPlatformBrowser(this.platformId) || !navigator.clipboard) return;
    void navigator.clipboard.writeText(buildCertificateVerifyUrl(serial)).then(() => {
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    });
  }
}
