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

@Component({
  selector: 'app-certificate-verify-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-[80vh] bg-surface-bg py-10 px-4 flex items-center justify-center">
      <div class="w-full max-w-2xl space-y-6">
        <!-- Brand Header -->
        <div class="text-center space-y-1">
          <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-surface-border bg-surface-card text-xs font-semibold text-brand-primary dark:text-brand-accent">
            <app-icon name="shield" [size]="14" />
            <span>{{ langService.isArabic() ? 'بوابة التحقق الرسمية للشهادات — سبايدر ماث' : 'Official Certificate Verification — Spider Math' }}</span>
          </span>
        </div>

        @if (isLoading()) {
          <div
            data-testid="verify-loading"
            class="rounded-2xl border border-surface-border bg-surface-card p-10 text-center space-y-3"
          >
            <div class="w-12 h-12 rounded-2xl border border-surface-border bg-surface-bg mx-auto flex items-center justify-center">
              <app-icon name="loader" [size]="22" className="animate-spin text-brand-primary" />
            </div>
            <p class="text-sm font-medium text-text-secondary">
              {{ langService.isArabic() ? 'جاري التحقق من أصالة الشهادة...' : 'Verifying certificate authenticity...' }}
            </p>
          </div>
        } @else if (verification(); as res) {
          @if (res.status === 'VALID' && res.certificate; as cert) {
            <article
              data-testid="verify-status-valid"
              class="rounded-2xl border border-emerald-500/40 bg-surface-card overflow-hidden shadow-lg"
            >
              <!-- Verified Banner -->
              <div class="px-6 py-5 bg-emerald-500/10 border-b border-emerald-500/25 flex items-center gap-3.5">
                <div class="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <app-icon name="check-circle" [size]="26" />
                </div>
                <div class="text-start space-y-0.5">
                  <h1 class="text-base sm:text-lg font-semibold text-emerald-700 dark:text-emerald-300">
                    {{ langService.isArabic() ? 'شهادة معتمدة وموثّقة رسمياً' : 'Officially Verified Certificate' }}
                  </h1>
                  <p class="text-xs text-text-secondary">
                    {{ langService.isArabic() ? 'هذه الشهادة صادرة وموثّقة من منصة سبايدر ماث التعليمية' : 'Issued and authenticated by Spider Math Academy' }}
                  </p>
                </div>
              </div>

              <!-- Verified Details -->
              <div class="p-6 space-y-5 text-start">
                <div class="space-y-1">
                  <span class="text-xs text-text-muted block">
                    {{ langService.isArabic() ? 'اسم الطالب' : 'Student Name' }}
                  </span>
                  <p class="text-xl sm:text-2xl font-semibold text-text-primary">
                    {{ cert.studentName }}
                  </p>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div class="p-4 rounded-xl border border-surface-border bg-surface-bg/70 space-y-1">
                    <span class="text-xs text-text-muted block">
                      {{ langService.isArabic() ? 'مسمّى الشهادة' : 'Certificate Title' }}
                    </span>
                    <span class="text-sm font-semibold text-text-primary block">
                      {{ langService.isArabic() ? cert.titleAr : (cert.titleEn || cert.titleAr) }}
                    </span>
                  </div>

                  <div class="p-4 rounded-xl border border-surface-border bg-surface-bg/70 space-y-1">
                    <span class="text-xs text-text-muted block">
                      {{ langService.isArabic() ? 'الإنجاز / التقييم' : 'Achievement' }}
                    </span>
                    <span class="text-sm font-semibold text-text-primary block">
                      {{ cert.reasonLabel }}
                    </span>
                  </div>

                  @if (cert.scoreDisplay) {
                    <div class="p-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5 space-y-1">
                      <span class="text-xs text-text-muted block">
                        {{ langService.isArabic() ? 'الدرجة / التقدير' : 'Score / Grade' }}
                      </span>
                      <span class="text-base font-semibold font-numeric text-emerald-600 dark:text-emerald-400 block">
                        {{ cert.scoreDisplay }}
                      </span>
                    </div>
                  }

                  <div class="p-4 rounded-xl border border-surface-border bg-surface-bg/70 space-y-1">
                    <span class="text-xs text-text-muted block">
                      {{ langService.isArabic() ? 'تاريخ الإصدار' : 'Issued Date' }}
                    </span>
                    <span class="text-sm font-semibold text-text-primary block">
                      {{ formatDate(cert.issuedAt) }}
                    </span>
                  </div>
                </div>

                <div class="pt-4 border-t border-surface-border flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span class="text-text-secondary">
                    {{ langService.isArabic() ? 'الرقم التسلسلي:' : 'Serial Number:' }}
                    <strong class="font-mono text-text-primary ms-1">
                      <bdi dir="ltr">{{ cert.serialNumber }}</bdi>
                    </strong>
                  </span>
                  <span class="text-text-muted">
                    {{ langService.isArabic() ? 'بإشراف م / هبة عبدالوهاب' : 'Signed by Eng. Heba Abdel-Wahab' }}
                  </span>
                </div>
              </div>
            </article>
          } @else if (res.status === 'REVOKED' && res.certificate; as cert) {
            <article
              data-testid="verify-status-revoked"
              class="rounded-2xl border border-amber-500/40 bg-surface-card p-6 text-center space-y-3"
            >
              <div class="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                <app-icon name="alert-triangle" [size]="24" />
              </div>
              <h1 class="text-base sm:text-lg font-semibold text-amber-700 dark:text-amber-300">
                {{ langService.isArabic() ? 'هذه الشهادة ملغاة الاعتماد' : 'Certificate Revoked' }}
              </h1>
              <p class="text-xs text-text-secondary">
                {{ langService.isArabic()
                  ? ('تم إلغاء اعتماد الشهادة رقم ' + cert.serialNumber + ' من إدارة المنصة.')
                  : ('Certificate ' + cert.serialNumber + ' has been revoked by platform administration.') }}
              </p>
            </article>
          } @else {
            <article
              data-testid="verify-status-not-found"
              class="rounded-2xl border border-rose-500/35 bg-surface-card p-6 text-center space-y-3"
            >
              <div class="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                <app-icon name="alert-circle" [size]="24" />
              </div>
              <h1 class="text-base sm:text-lg font-semibold text-text-primary">
                {{ langService.isArabic() ? 'لم يتم العثور على شهادة بهذا الرقم' : 'Certificate Not Found' }}
              </h1>
              <p class="text-xs text-text-secondary">
                {{ langService.isArabic()
                  ? ('تأكد من صحة الرقم التسلسلي: ' + serialParam())
                  : ('Please verify the serial number: ' + serialParam()) }}
              </p>
            </article>
          }
        }

        <div class="text-center">
          <a
            routerLink="/"
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-surface-border bg-surface-card hover:border-brand-primary text-xs font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            <app-icon name="home" [size]="14" />
            <span>{{ langService.isArabic() ? 'العودة إلى منصة سبايدر ماث' : 'Back to Spider Math' }}</span>
          </a>
        </div>
      </div>
    </div>
  `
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
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat(this.langService.isArabic() ? 'ar-EG-u-nu-latn' : 'en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(dt);
  }
}
