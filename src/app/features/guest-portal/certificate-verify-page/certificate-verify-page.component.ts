import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  inject,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { CertificatesService } from '../../../core/services/certificates.service';
import { IPublicCertificateVerification } from '../../../core/services/certificates.models';
import { formatLocalizedDate } from '../../../shared/utils/format-date.util';

@Component({
  selector: 'app-certificate-verify-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent],
  templateUrl: './certificate-verify-page.component.html',
  styleUrl: './certificate-verify-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CertificateVerifyPageComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly route = inject(ActivatedRoute);
  private readonly certificatesService = inject(CertificatesService);
  readonly langService = inject(LangService);

  readonly serialParam = signal<string>('');
  readonly isLoading = signal<boolean>(true);
  readonly verification = signal<IPublicCertificateVerification | null>(null);

  ngOnInit(): void {
    const serial = (this.route.snapshot.paramMap.get('serial') || '').trim();
    this.serialParam.set(serial);

    if (!isPlatformBrowser(this.platformId) || !serial) {
      this.isLoading.set(false);
      if (!serial) {
        this.verification.set({ valid: false, status: 'NOT_FOUND', certificate: null });
      }
      return;
    }

    this.certificatesService.verifyBySerial(serial).subscribe({
      next: (res) => {
        this.verification.set(res);
        this.isLoading.set(false);
      },
      error: () => {
        this.verification.set({ valid: false, status: 'NOT_FOUND', certificate: null });
        this.isLoading.set(false);
      }
    });
  }

  formatDate(iso: string): string {
    return formatLocalizedDate(iso, this.langService.isArabic(), 'long');
  }
}
