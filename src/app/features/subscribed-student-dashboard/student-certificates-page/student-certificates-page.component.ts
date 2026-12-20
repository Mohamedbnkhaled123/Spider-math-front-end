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

@Component({
  selector: 'app-student-certificates-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent, CertificatePreviewModalComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6" data-testid="student-certificates-page">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-surface-border">
        <div class="text-start space-y-1">
          <h1 class="text-lg sm:text-2xl font-semibold text-text-primary flex items-center gap-2.5">
            <app-icon name="award" [size]="22" [strokeWidth]="1.75" className="text-brand-primary dark:text-brand-accent" />
            <span>{{ langService.isArabic() ? 'شهادات التفوق المعتمدة' : 'Verified Certificates' }}</span>
          </h1>
          <p class="text-xs sm:text-sm text-text-secondary">
            {{ langService.isArabic()
              ? 'جميع شهاداتك الموثّقة برقم تسلسلي ورمز تحقق QR جاهزة للعرض والطباعة'
              : 'All your verified certificates with serial numbers and QR verification ready to download' }}
          </p>
        </div>

        <a
          routerLink="/student"
          class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-surface-border bg-surface-card hover:border-brand-primary text-xs font-medium text-text-secondary hover:text-text-primary transition-colors self-start sm:self-center"
        >
          <app-icon [name]="langService.isArabic() ? 'chevron-right' : 'chevron-left'" [size]="14" />
          <span>{{ langService.isArabic() ? 'العودة للوحة الطالب' : 'Back to Dashboard' }}</span>
        </a>
      </div>

      @if (isLoading()) {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div class="h-44 rounded-2xl border border-surface-border bg-surface-card skeleton-shimmer"></div>
          <div class="h-44 rounded-2xl border border-surface-border bg-surface-card skeleton-shimmer"></div>
          <div class="h-44 rounded-2xl border border-surface-border bg-surface-card skeleton-shimmer"></div>
        </div>
      } @else if (certificates().length === 0) {
        <div class="rounded-2xl border border-dashed border-surface-border bg-surface-card p-10 text-center space-y-3">
          <div class="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto">
            <app-icon name="award" [size]="24" />
          </div>
          <h2 class="text-sm sm:text-base font-semibold text-text-primary">
            {{ langService.isArabic() ? 'لا توجد شهادات صادرة لك بعد' : 'No certificates earned yet' }}
          </h2>
          <p class="text-xs text-text-secondary max-w-md mx-auto">
            {{ langService.isArabic()
              ? 'ستظهر هنا شهادات التفوق وإتمام الوحدات بمجرد إصدارها من معلمتك.'
              : 'Your achievement and course completion certificates will appear here once issued by your teacher.' }}
          </p>
        </div>
      } @else {
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          @for (cert of certificates(); track cert.id) {
            <article
              data-testid="student-certificate-card"
              class="rounded-2xl border border-surface-border bg-surface-card p-5 flex flex-col justify-between gap-4 hover:border-brand-primary transition-colors"
            >
              <div class="space-y-3 text-start">
                <div class="flex items-start justify-between gap-2">
                  <span class="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-semibold inline-flex items-center gap-1">
                    <app-icon name="check-circle" [size]="12" />
                    <span>{{ langService.isArabic() ? 'شهادة موثّقة' : 'Verified' }}</span>
                  </span>
                  <span class="text-xs font-mono text-text-muted">
                    <bdi dir="ltr">{{ cert.serialNumber }}</bdi>
                  </span>
                </div>

                <div class="space-y-1">
                  <h2 class="text-sm sm:text-base font-semibold text-text-primary">
                    {{ langService.isArabic() ? cert.titleAr : (cert.titleEn || cert.titleAr) }}
                  </h2>
                  <p class="text-xs text-text-secondary leading-relaxed">
                    {{ cert.reasonLabel }}
                  </p>
                </div>

                <div class="flex items-center justify-between gap-2 text-xs pt-1">
                  @if (cert.scoreDisplay) {
                    <span class="px-2.5 py-0.5 rounded-md bg-brand-primary/10 text-brand-primary dark:text-brand-accent font-numeric font-semibold">
                      {{ cert.scoreDisplay }}
                    </span>
                  } @else {
                    <span></span>
                  }
                  <span class="text-text-muted">{{ formatDate(cert.issuedAt) }}</span>
                </div>
              </div>

              <button
                type="button"
                (click)="previewCert.set(cert)"
                class="w-full py-2.5 px-4 rounded-xl bg-brand-primary text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <app-icon name="eye" [size]="14" />
                <span>{{ langService.isArabic() ? 'عرض وتحميل الشهادة' : 'Preview & Download' }}</span>
              </button>
            </article>
          }
        </div>
      }
    </div>

    <app-certificate-preview-modal
      [certificate]="previewCert()"
      [templateUrl]="templateUrl()"
      [layout]="templateLayout()"
      (closed)="previewCert.set(null)"
    />
  `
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
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat(this.langService.isArabic() ? 'ar-EG-u-nu-latn' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }).format(dt);
  }
}
