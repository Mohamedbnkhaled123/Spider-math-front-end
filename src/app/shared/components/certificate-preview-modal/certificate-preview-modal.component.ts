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
  templateUrl: './certificate-preview-modal.component.html',
  styleUrl: './certificate-preview-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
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
