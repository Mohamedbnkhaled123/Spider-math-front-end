import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  inject,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { CertificatePreviewModalComponent } from '../../../shared/components/certificate-preview-modal/certificate-preview-modal.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { CertificatesService } from '../../../core/services/certificates.service';
import {
  ICertificateLayoutConfig,
  ICertificateSummary
} from '../../../core/services/certificates.models';
import { formatLocalizedDate } from '../../../shared/utils/format-date.util';

@Component({
  selector: 'app-student-certificates-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent, CertificatePreviewModalComponent],
  templateUrl: './student-certificates-page.component.html',
  styleUrl: './student-certificates-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentCertificatesPageComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly certificatesService = inject(CertificatesService);
  readonly langService = inject(LangService);

  readonly isLoading = signal<boolean>(true);
  readonly certificates = signal<ICertificateSummary[]>([]);
  readonly templateUrl = signal<string | null>(null);
  readonly templateLayout = signal<ICertificateLayoutConfig | null>(null);
  readonly previewCert = signal<ICertificateSummary | null>(null);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.isLoading.set(false);
      return;
    }

    this.certificatesService.listStudentCertificates().subscribe({
      next: (res) => {
        this.certificates.set(res.certificates || []);
        this.templateUrl.set(res.template?.certificateTemplateUrl || null);
        this.templateLayout.set(res.template?.certificateLayout || null);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  formatDate(iso: string): string {
    return formatLocalizedDate(iso, this.langService.isArabic(), 'short');
  }
}
