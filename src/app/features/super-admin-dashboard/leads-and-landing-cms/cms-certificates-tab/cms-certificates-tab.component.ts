import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  output,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { CertificatePreviewModalComponent } from '../../../../shared/components/certificate-preview-modal/certificate-preview-modal.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { formatLocalizedDate } from '../../../../shared/utils/format-date.util';
import { CertificatesService } from '../../../../core/services/certificates.service';
import { CloudinaryUploadService } from '../../../../core/services/cloudinary-upload.service';
import { AdminCmsApiService } from '../services/admin-cms-api.service';
import {
  DEFAULT_CERTIFICATE_LAYOUT,
  ICertificateLayoutConfig,
  ICertificateSummary
} from '../../../../core/services/certificates.models';

import type { IStudentOption } from './cms-certificates-tab.models';

@Component({
  selector: 'app-cms-certificates-tab',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, CertificatePreviewModalComponent],
  templateUrl: './cms-certificates-tab.component.html',
  styleUrl: './cms-certificates-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class CmsCertificatesTabComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly adminCmsApi = inject(AdminCmsApiService);
  private readonly cloudinaryUpload = inject(CloudinaryUploadService);
  private readonly certificatesService = inject(CertificatesService);
  readonly langService = inject(LangService);

  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly isLoading = signal<boolean>(true);
  readonly isUploadingTemplate = signal<boolean>(false);
  readonly isIssuing = signal<boolean>(false);
  readonly revokingId = signal<string | null>(null);

  readonly templateUrl = signal<string | null>(null);
  readonly templateLayout = signal<ICertificateLayoutConfig>({ ...DEFAULT_CERTIFICATE_LAYOUT });
  readonly certificates = signal<ICertificateSummary[]>([]);
  readonly students = signal<IStudentOption[]>([]);
  readonly previewCert = signal<ICertificateSummary | null>(null);

  // Issue Form State
  readonly studentSearch = signal<string>('');
  readonly selectedStudentId = signal<string>('');
  readonly titleAr = signal<string>('شهادة تفوق وتميز');
  readonly titleEn = signal<string>('Certificate of Excellence');
  readonly reasonLabel = signal<string>('');
  readonly scoreDisplay = signal<string>('');

  // List Filter State
  readonly listSearch = signal<string>('');
  readonly includeRevoked = signal<boolean>(false);

  readonly filteredStudents = computed(() => {
    const q = this.studentSearch().trim().toLowerCase();
    const all = this.students();
    if (!q) return all.slice(0, 60);
    return all
      .filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.haCode.toLowerCase().includes(q)
      )
      .slice(0, 60);
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.isLoading.set(false);
      return;
    }
    this.loadStudents();
    this.loadCertificates();
  }

  private loadStudents(): void {
    this.adminCmsApi
      .listAdminStudents()
      .pipe(catchError(() => of({ data: [] as ReadonlyArray<Record<string, unknown>> })))
      .subscribe((res) => {
        const mapped: IStudentOption[] = (res?.data || [])
          .filter((u) => !u['is_archived'])
          .map((u) => ({
            id: String(u['_id'] || u['id'] || ''),
            fullName: String(u['full_name'] || u['name'] || ''),
            haCode: String(u['student_code'] || u['student_ha_code'] || u['haCode'] || ''),
            curriculum: String(u['curriculum'] || ''),
            gradeLevel: String(u['grade_level'] || u['gradeLevel'] || '')
          }))
          .filter((u) => u.id && u.fullName);
        this.students.set(mapped);
      });
  }

  loadCertificates(): void {
    this.isLoading.set(true);
    this.certificatesService
      .listAdminCertificates({
        search: this.listSearch(),
        includeRevoked: this.includeRevoked()
      })
      .subscribe({
        next: (res) => {
          this.certificates.set(res.certificates || []);
          this.templateUrl.set(res.template?.certificateTemplateUrl || null);
          this.templateLayout.set(
            res.template?.certificateLayout || { ...DEFAULT_CERTIFICATE_LAYOUT }
          );
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
        }
      });
  }

  async onTemplateFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    if (input) input.value = '';

    if (!file.type.startsWith('image/')) {
      this.toastTriggered.emit({
        text: this.langService.isArabic() ? 'يرجى اختيار ملف صورة صالح' : 'Please choose a valid image file',
        type: 'warning'
      });
      return;
    }

    this.isUploadingTemplate.set(true);
    try {
      const uploadedUrl = await this.cloudinaryUpload.uploadSignedBlob(file, 'question', {
        maxWidth: 1600
      });
      this.certificatesService
        .updateAdminTemplate({ certificate_template_url: uploadedUrl })
        .subscribe({
          next: (res) => {
            this.templateUrl.set(res.certificateTemplateUrl);
            this.isUploadingTemplate.set(false);
            this.toastTriggered.emit({
              text: this.langService.isArabic()
                ? 'تم رفع وحفظ صورة قالب الشهادة بنجاح'
                : 'Certificate template saved successfully',
              type: 'success'
            });
          },
          error: () => {
            this.isUploadingTemplate.set(false);
            this.toastTriggered.emit({
              text: this.langService.isArabic() ? 'تعذر حفظ صورة القالب' : 'Failed to save template',
              type: 'error'
            });
          }
        });
    } catch {
      this.isUploadingTemplate.set(false);
      this.toastTriggered.emit({
        text: this.langService.isArabic() ? 'تعذر رفع الصورة، يرجى المحاولة مرة أخرى' : 'Image upload failed',
        type: 'error'
      });
    }
  }

  resetTemplateToDefault(): void {
    this.isUploadingTemplate.set(true);
    this.certificatesService
      .updateAdminTemplate({
        certificate_template_url: null,
        certificate_layout: DEFAULT_CERTIFICATE_LAYOUT
      })
      .subscribe({
        next: (res) => {
          this.templateUrl.set(res.certificateTemplateUrl);
          this.templateLayout.set(res.certificateLayout);
          this.isUploadingTemplate.set(false);
          this.toastTriggered.emit({
            text: this.langService.isArabic()
              ? 'تمت استعادة التصميم الافتراضي للشهادة'
              : 'Default certificate design restored',
            type: 'success'
          });
        },
        error: () => {
          this.isUploadingTemplate.set(false);
        }
      });
  }

  onIssueCertificate(): void {
    const studentId = this.selectedStudentId().trim();
    const titleAr = this.titleAr().trim();
    const reason = this.reasonLabel().trim();
    if (!studentId || !titleAr || !reason) {
      this.toastTriggered.emit({
        text: this.langService.isArabic()
          ? 'يرجى اختيار الطالب وكتابة عنوان الشهادة وسبب المنح'
          : 'Please select a student, title, and reason',
        type: 'warning'
      });
      return;
    }

    this.isIssuing.set(true);
    this.certificatesService
      .issueCertificate({
        student_id: studentId,
        title_ar: titleAr,
        title_en: this.titleEn().trim() || 'Certificate of Excellence',
        reason_label: reason,
        score_display: this.scoreDisplay().trim() || null
      })
      .subscribe({
        next: (issued) => {
          this.certificates.update((list) => [issued, ...list]);
          this.reasonLabel.set('');
          this.scoreDisplay.set('');
          this.isIssuing.set(false);
          this.previewCert.set(issued);
          this.toastTriggered.emit({
            text: this.langService.isArabic()
              ? `تم إصدار الشهادة (${issued.serialNumber}) وإرسال إشعار للطالب وولي الأمر`
              : `Certificate ${issued.serialNumber} issued and notifications sent`,
            type: 'success'
          });
        },
        error: () => {
          this.isIssuing.set(false);
          this.toastTriggered.emit({
            text: this.langService.isArabic() ? 'تعذر إصدار الشهادة حالياً' : 'Failed to issue certificate',
            type: 'error'
          });
        }
      });
  }

  onRevokeCertificate(cert: ICertificateSummary): void {
    this.revokingId.set(cert.id);
    this.certificatesService.revokeCertificate(cert.id).subscribe({
      next: (updated) => {
        this.certificates.update((list) =>
          this.includeRevoked()
            ? list.map((c) => (c.id === updated.id ? updated : c))
            : list.filter((c) => c.id !== updated.id)
        );
        this.revokingId.set(null);
        this.toastTriggered.emit({
          text: this.langService.isArabic() ? 'تم إلغاء اعتماد الشهادة' : 'Certificate revoked',
          type: 'warning'
        });
      },
      error: () => {
        this.revokingId.set(null);
      }
    });
  }

  formatDate(iso: string): string {
    return formatLocalizedDate(iso, this.langService.isArabic(), 'short');
  }
}
