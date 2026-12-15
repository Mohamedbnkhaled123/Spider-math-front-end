import { Component, ChangeDetectionStrategy, model, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { AuthService } from '../../../core/auth/auth.service';
import { DeviceFingerprintService } from '../../../core/auth/device-fingerprint.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { RolePreset } from './auth-role-modal.models';

/**
 * Spider Math Educational Platform (v2.2)
 * Auth & Role Simulator Modal Component
 * Enables 1-click exploration of the 5 platform roles and genuine login.
 */
@Component({
  selector: 'app-auth-role-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './auth-role-modal.component.html',
  styleUrl: './auth-role-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AuthRoleModalComponent {
  readonly isOpen = model<boolean>(false);

  private readonly authService = inject(AuthService);
  private readonly fingerprintService = inject(DeviceFingerprintService);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  readonly langService = inject(LangService);

  readonly activeTab = signal<'presets' | 'student-login' | 'parent-login'>('presets');
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly infoMessage = signal<string | null>(null);

  // Student login form (C-03)
  readonly studentHaCode = signal<string>('');
  readonly studentPin = signal<string>('');
  readonly studentPinConfirm = signal<string>('');
  readonly studentPhone = signal<string>('');
  readonly studentRequiresPinSetup = signal<boolean>(false);
  readonly studentRequiresPhoneVerification = signal<boolean>(false);

  // Parent login form (C-02)
  readonly parentPhone = signal<string>('');
  readonly parentChildCode = signal<string>('');
  readonly parentPin = signal<string>('');
  readonly parentPinConfirm = signal<string>('');
  readonly parentRequiresPinSetup = signal<boolean>(false);

  readonly rolePresets: RolePreset[] = [
    {
      id: 'student-subscribed-01',
      role: 'STUDENT',
      titleAr: 'طالب مشترك (أحمد — HA4920)',
      titleEn: 'Active Student (Ahmed — HA4920)',
      subtitleAr: 'محاضرات، امتحانات، لوحة الشرف',
      subtitleEn: 'Lectures, exams, leaderboard',
      badgeText: 'كامل الصلاحيات',
      icon: 'graduation-cap',
      targetRoute: '/student',
      hasActiveSubscription: true,
      studentHaCode: 'HA4920',
      fullName: 'أحمد محمد علي'
    },
    {
      id: 'parent-01',
      role: 'PARENT',
      titleAr: 'ولي أمر (محمد علي)',
      titleEn: 'Parent (Mohamed Ali)',
      subtitleAr: 'متابعة الأبناء والحضور',
      subtitleEn: 'Child monitoring & attendance',
      badgeText: 'متابعة الأبناء',
      icon: 'shield',
      targetRoute: '/parent',
      fullName: 'محمد علي (ولي الأمر)'
    },
    {
      id: 'student-inactive-01',
      role: 'STUDENT',
      titleAr: 'طالب غير مشترك (سارة)',
      titleEn: 'Inactive Student (Sara)',
      subtitleAr: 'المواعيد، الباقات والاشتراك',
      subtitleEn: 'Schedule, plans & subscription',
      badgeText: 'بانتظار الاشتراك',
      icon: 'clock',
      targetRoute: '/inactive-student-portal',
      hasActiveSubscription: false,
      fullName: 'سارة أحمد محمود'
    },
    {
      id: 'device-pending-01',
      role: 'STUDENT',
      titleAr: 'جهاز معلق (HTTP 423)',
      titleEn: 'Pending Device (HTTP 423)',
      subtitleAr: 'جهاز جديد بانتظار الاعتماد',
      subtitleEn: 'New device pending approval',
      badgeText: 'حظر أمني مؤقت',
      icon: 'sparkles',
      targetRoute: '/pending-device-approval',
      isPendingDevice: true,
      fullName: 'عمر خالد'
    }
  ];

  setTab(tab: 'presets' | 'student-login' | 'parent-login'): void {
    this.activeTab.set(tab);
    this.errorMessage.set(null);
    this.infoMessage.set(null);
    this.studentRequiresPinSetup.set(false);
    this.studentRequiresPhoneVerification.set(false);
    this.parentRequiresPinSetup.set(false);
  }

  close(): void {
    this.isOpen.set(false);
    this.errorMessage.set(null);
    this.infoMessage.set(null);
  }

  activatePreset(preset: RolePreset): void {
    this.authService.setPendingDeviceApproval(!!preset.isPendingDevice);

    if (preset.studentHaCode && !preset.isPendingDevice) {
      this.http.post<any>('/api/v1/auth/student-code-login', { student_ha_code: preset.studentHaCode }).subscribe({
        next: (res) => {
          this.authService.setSession(res.token, res.user);
          this.close();
          this.router.navigateByUrl(preset.targetRoute);
        },
        error: () => {
          this.authService.setSession('mock_jwt_token_' + preset.id, {
            _id: preset.id,
            full_name: preset.fullName,
            email: preset.id + '@spidermath.com',
            role: preset.role,
            student_ha_code: preset.studentHaCode,
            total_xp: preset.hasActiveSubscription ? 1450 : 0,
            has_active_subscription: !!preset.hasActiveSubscription,
            curriculum: 'EGYPTIAN',
            grade_level: 'SEC_3'
          });
          this.close();
          this.router.navigateByUrl(preset.targetRoute);
        }
      });
      return;
    }

    this.authService.setSession('mock_jwt_token_' + preset.id, {
      _id: preset.id,
      full_name: preset.fullName,
      email: preset.id + '@spidermath.com',
      role: preset.role,
      student_ha_code: preset.studentHaCode,
      total_xp: preset.hasActiveSubscription ? 1450 : 0,
      has_active_subscription: !!preset.hasActiveSubscription,
      curriculum: 'EGYPTIAN',
      grade_level: 'SEC_3'
    });

    this.close();
    this.router.navigateByUrl(preset.targetRoute);
  }

  switchToGuest(): void {
    this.close();
    this.authService.clearSession('/');
  }

  async submitStudentLogin(): Promise<void> {
    const code = this.studentHaCode().toUpperCase().trim();
    const pin = this.studentPin().trim();
    if (!code) {
      this.errorMessage.set('أدخل كود الطالب (HAxxxx)');
      return;
    }
    if (this.studentRequiresPinSetup()) {
      if (pin.length < 6) {
        this.errorMessage.set('كلمة مرور الطالب يجب أن لا تقل عن 6 أحرف أو أرقام.');
        return;
      }
      if (pin !== this.studentPinConfirm().trim()) {
        this.errorMessage.set('تأكيد كلمة مرور الطالب غير متطابق.');
        return;
      }
      if (this.studentRequiresPhoneVerification() && !this.studentPhone().trim()) {
        this.errorMessage.set('أدخل رقم هاتف الطالب المسجل لتأكيد الهوية.');
        return;
      }
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.infoMessage.set(null);
    const deviceIdentity = await this.fingerprintService.getOrCreateDeviceIdentity();

    this.http.post<any>('/api/v1/auth/student-code-login', {
      student_ha_code: code,
      ...(pin ? { studentPin: pin } : {}),
      ...(this.studentRequiresPhoneVerification() && this.studentPhone().trim()
        ? { studentPhone: this.studentPhone().trim() }
        : {}),
      deviceUuid: deviceIdentity.deviceUuid
    }).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        const data = res?.data ?? res;
        if (data?.requiresPinSetup) {
          this.studentRequiresPinSetup.set(true);
          this.studentRequiresPhoneVerification.set(Boolean(data.requiresPhoneVerification));
          this.studentPin.set('');
          this.studentPinConfirm.set('');
          this.infoMessage.set('يرجى تعيين كلمة مرور للطالب (6 أحرف أو أرقام على الأقل).');
          return;
        }
        if (data?.token && data?.user) {
          this.authService.setSession(data.token, data.user);
          this.close();
          this.router.navigateByUrl('/student');
        } else {
          this.errorMessage.set('كود الطالب أو كلمة المرور غير صحيحة.');
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        if (err?.status === 423) {
          const details = err?.error?.error?.details;
          this.authService.setPendingDeviceApproval(true, {
            deviceUuid: deviceIdentity.deviceUuid,
            studentId: details?.studentId,
            studentCode: details?.studentCode || code,
            pollToken: details?.pollToken
          });
          this.close();
          this.router.navigate(['/pending-device-approval']);
          return;
        }
        this.errorMessage.set(err?.error?.error?.message || 'كود الطالب أو كلمة المرور غير صحيحة.');
      }
    });
  }

  async submitParentLogin(): Promise<void> {
    const phone = this.parentPhone().trim();
    const code = this.parentChildCode().toUpperCase().trim();
    const pin = this.parentPin().trim();

    if (!phone || !code) {
      this.errorMessage.set('أدخل الهاتف وكود الطالب');
      return;
    }
    if (this.parentRequiresPinSetup()) {
      if (pin.length < 6) {
        this.errorMessage.set('رمز دخول ولي الأمر يجب أن لا يقل عن 6 أحرف أو أرقام.');
        return;
      }
      if (pin !== this.parentPinConfirm().trim()) {
        this.errorMessage.set('تأكيد رمز دخول ولي الأمر غير متطابق.');
        return;
      }
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.infoMessage.set(null);
    const deviceIdentity = await this.fingerprintService.getOrCreateDeviceIdentity();

    this.http.post<any>('/api/v1/auth/parent-activate-login', {
      parentPhone: phone,
      studentCode: code,
      ...(pin ? { parentPin: pin } : {}),
      deviceUuid: deviceIdentity.deviceUuid
    }).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        const data = res?.data ?? res;
        if (data?.requiresPinSetup) {
          this.parentRequiresPinSetup.set(true);
          this.parentPin.set('');
          this.parentPinConfirm.set('');
          this.infoMessage.set('تفعيل لأول مرة: يرجى تعيين رمز دخول سري لولي الأمر (6+ أحرف/أرقام).');
          return;
        }
        if (data?.token) {
          this.authService.setSession(data.token, {
            _id: data.parent?.id || 'parent_user',
            full_name: data.parent?.fullName || 'ولي أمر الطالب',
            email: 'parent@spidermath.com',
            role: 'PARENT'
          });
          this.close();
          this.router.navigateByUrl('/parent');
        } else {
          this.errorMessage.set('بيانات ولي الأمر غير صحيحة.');
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'بيانات ولي الأمر غير صحيحة.');
      }
    });
  }
}
