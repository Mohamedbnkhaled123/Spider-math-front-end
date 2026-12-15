import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

export interface AdminSecurityAccessState {
  teacherCodeSet: boolean;
  teacherGoogleEmail: string;
  devCodeSet: boolean;
  trustedDevDevicesCount?: number;
}

@Component({
  selector: 'app-admin-security-settings-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './admin-security-settings-modal.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminSecuritySettingsModalComponent {
  private readonly http = inject(HttpClient);
  readonly langService = inject(LangService);

  readonly isOpen = input<boolean>(false);

  readonly closed = output<void>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly securitySettings = signal<AdminSecurityAccessState>({
    teacherCodeSet: false,
    teacherGoogleEmail: '',
    devCodeSet: false,
    trustedDevDevicesCount: 0
  });

  readonly teacherGoogleEmail = signal<string>('');
  readonly currentCode = signal<string>('');
  readonly newTeacherCode = signal<string>('');
  readonly currentDevCode = signal<string>('');
  readonly newDevCode = signal<string>('');

  constructor() {
    effect(() => {
      const open = this.isOpen();
      untracked(() => {
        if (open) {
          this.loadSecuritySettings();
        }
      });
    });
  }

  private loadSecuritySettings(): void {
    this.currentCode.set('');
    this.newTeacherCode.set('');
    this.currentDevCode.set('');
    this.newDevCode.set('');
    this.isLoading.set(true);

    this.http
      .get<{ success: boolean; data: AdminSecurityAccessState }>(
        '/api/v1/admin/users/security-access'
      )
      .subscribe({
        next: (res) => {
          this.isLoading.set(false);
          if (res?.data) {
            this.securitySettings.set(res.data);
            this.teacherGoogleEmail.set(res.data.teacherGoogleEmail || '');
          }
        },
        error: () => {
          this.isLoading.set(false);
        }
      });
  }

  saveSettings(): void {
    const payload: Record<string, any> = {};
    const emailTrimmed = this.teacherGoogleEmail().trim();
    const isUpdatingEmail = emailTrimmed !== (this.securitySettings().teacherGoogleEmail || '');
    if (isUpdatingEmail) {
      payload['teacherGoogleEmail'] = emailTrimmed;
    }
    const nextTeacherCode = this.newTeacherCode().trim();
    if (nextTeacherCode) {
      if (nextTeacherCode.length < 12) {
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? 'كود المعلمة الجديد يجب أن لا يقل عن 12 حرفاً.'
            : 'New teacher code must be at least 12 characters.',
          type: 'error'
        });
        return;
      }
      payload['newTeacherCode'] = nextTeacherCode;
    }
    if (isUpdatingEmail || nextTeacherCode) {
      const currentAdminCode = this.currentCode().trim() || this.currentDevCode().trim();
      if (
        (this.securitySettings().teacherCodeSet || this.securitySettings().devCodeSet) &&
        !currentAdminCode
      ) {
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? 'يرجى إدخال الكود السري الحالي لتأكيد التعديل.'
            : 'Please enter your current access code to confirm this change.',
          type: 'error'
        });
        return;
      }
      if (currentAdminCode) {
        payload['currentCode'] = currentAdminCode;
      }
    }
    const nextDevCode = this.newDevCode().trim();
    if (nextDevCode) {
      if (nextDevCode.length < 12) {
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? 'كود المطور الجديد يجب أن لا يقل عن 12 حرفاً.'
            : 'New developer code must be at least 12 characters.',
          type: 'error'
        });
        return;
      }
      payload['newDevCode'] = nextDevCode;
      if (this.currentDevCode().trim()) {
        payload['currentDevCode'] = this.currentDevCode().trim();
      }
    }

    if (Object.keys(payload).length === 0) {
      this.closed.emit();
      return;
    }

    this.isSaving.set(true);
    this.http
      .patch<{ success: boolean; data: AdminSecurityAccessState }>(
        '/api/v1/admin/users/security-access',
        payload
      )
      .subscribe({
        next: (res) => {
          this.isSaving.set(false);
          if (res?.data) {
            this.securitySettings.set(res.data);
            this.teacherGoogleEmail.set(res.data.teacherGoogleEmail || '');
          }
          if (nextDevCode) {
            try {
              localStorage.removeItem('spider_math_dev_trust_token');
            } catch {}
          }
          this.currentCode.set('');
          this.newTeacherCode.set('');
          this.currentDevCode.set('');
          this.newDevCode.set('');
          this.closed.emit();
          this.toastTriggered.emit({
            text: 'تم تحديث إعدادات أمان الدخول بنجاح',
            type: 'success'
          });
        },
        error: (err) => {
          this.isSaving.set(false);
          const msg =
            err?.error?.error?.message || err?.error?.message || 'تعذر حفظ إعدادات الأمان.';
          this.toastTriggered.emit({ text: msg, type: 'error' });
        }
      });
  }

  revokeTrustedDevDevices(): void {
    this.isSaving.set(true);
    this.http
      .patch<{ success: boolean; data: AdminSecurityAccessState }>(
        '/api/v1/admin/users/security-access',
        { revokeDevDevices: true }
      )
      .subscribe({
        next: (res) => {
          this.isSaving.set(false);
          if (res?.data) {
            this.securitySettings.set(res.data);
          }
          try {
            localStorage.removeItem('spider_math_dev_trust_token');
          } catch {}
          this.toastTriggered.emit({
            text: 'تم إلغاء ثقة جميع أجهزة المطور بنجاح',
            type: 'success'
          });
        },
        error: (err) => {
          this.isSaving.set(false);
          const msg =
            err?.error?.error?.message || err?.error?.message || 'تعذر إلغاء الأجهزة الموثوقة.';
          this.toastTriggered.emit({ text: msg, type: 'error' });
        }
      });
  }
}
