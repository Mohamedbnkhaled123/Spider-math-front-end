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
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  ApprovedDeviceEntry,
  StudentAdminSummary
} from '../students-subscriptions-devices.models';
import { StudentsAdminApiService } from '../services/students-admin-api.service';

@Component({
  selector: 'app-student-account-modals',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './student-account-modals.component.html',
  styleUrl: './student-account-modals.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentAccountModalsComponent {
  readonly langService = inject(LangService);
  private readonly api = inject(StudentsAdminApiService);

  // XP Modal Inputs
  readonly xpStudent = input<StudentAdminSummary | null>(null);
  readonly defaultXpAmount = input<number>(50);

  // Approved Devices Modal Inputs
  readonly devicesStudent = input<StudentAdminSummary | null>(null);

  // Outputs
  readonly xpClosed = output<void>();
  readonly devicesClosed = output<void>();
  readonly studentUpdated = output<StudentAdminSummary>();
  readonly devicesStudentUpdated = output<StudentAdminSummary>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly xpDeltaAmount = signal<number>(50);
  readonly xpAdjustmentReason = signal<string>('تميز في حل أسئلة التحدي');
  readonly isSubmittingXp = signal<boolean>(false);
  readonly isRevokingDeviceUuid = signal<string | null>(null);
  readonly isRevokingAllDevices = signal<boolean>(false);
  readonly isResettingStudentPin = signal<boolean>(false);
  readonly isResettingParentPin = signal<boolean>(false);

  constructor() {
    effect(() => {
      const student = this.xpStudent();
      const amount = this.defaultXpAmount();
      untracked(() => {
        if (student) {
          this.xpDeltaAmount.set(amount);
          this.xpAdjustmentReason.set(amount > 0 ? 'مكافأة تميز' : 'خصم لعدم تسليم الواجب');
        }
      });
    });
  }

  submitXpAdjustment(): void {
    const student = this.xpStudent();
    if (!student || this.isSubmittingXp()) return;

    const delta = this.xpDeltaAmount();
    this.isSubmittingXp.set(true);

    this.api.adjustXp(student.id, delta, this.xpAdjustmentReason()).subscribe({
      next: () => {
        this.isSubmittingXp.set(false);
        const updated: StudentAdminSummary = {
          ...student,
          totalXp: Math.max(0, student.totalXp + delta)
        };
        this.studentUpdated.emit(updated);
        this.xpClosed.emit();
        this.toastTriggered.emit({
          text: `تم ${delta >= 0 ? 'إضافة' : 'خصم'} ${Math.abs(delta)} XP لـ ${student.name}`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isSubmittingXp.set(false);
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر تعديل نقاط التميز (XP) للطالب.'
            : 'Failed to adjust student XP.');
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }

  closeDevicesModal(): void {
    if (
      this.isRevokingDeviceUuid() ||
      this.isRevokingAllDevices() ||
      this.isResettingStudentPin() ||
      this.isResettingParentPin()
    ) {
      return;
    }
    this.devicesClosed.emit();
  }

  resetStudentPin(student: StudentAdminSummary): void {
    if (this.isResettingStudentPin() || this.isResettingParentPin()) return;
    this.isResettingStudentPin.set(true);

    this.api.resetStudentPin(student.id).subscribe({
      next: () => {
        this.isResettingStudentPin.set(false);
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم إعادة تعيين رمز دخول الطالب (${student.name}). سيُطلب منه تعيين رمز جديد عند الدخول القادم.`
            : `Reset student PIN for ${student.name}. They will set a new PIN on next login.`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isResettingStudentPin.set(false);
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر إعادة تعيين رمز دخول الطالب حالياً.'
            : 'Failed to reset student PIN.');
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }

  resetParentPin(student: StudentAdminSummary): void {
    if (this.isResettingParentPin() || this.isResettingStudentPin()) return;
    this.isResettingParentPin.set(true);

    this.api.resetParentPin(student.id).subscribe({
      next: () => {
        this.isResettingParentPin.set(false);
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم إعادة تعيين رمز دخول ولي أمر الطالب (${student.name}). سيتمكن من تعيين رمز جديد عند الدخول القادم.`
            : `Reset parent PIN for ${student.name}. Parent can set a new PIN on next login.`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isResettingParentPin.set(false);
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر إعادة تعيين رمز دخول ولي الأمر حالياً.'
            : 'Failed to reset parent PIN.');
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }

  revokeSingleDevice(student: StudentAdminSummary, device: ApprovedDeviceEntry): void {
    if (!device.deviceUuid || this.isRevokingDeviceUuid() || this.isRevokingAllDevices()) return;
    this.isRevokingDeviceUuid.set(device.deviceUuid);

    this.api.revokeSingleApprovedDevice(student.id, device.deviceUuid).subscribe({
      next: (remaining) => {
        this.isRevokingDeviceUuid.set(null);
        const updated: StudentAdminSummary = {
          ...student,
          approvedDevices: remaining.length,
          approvedDevicesList: remaining
        };
        this.devicesStudentUpdated.emit(updated);
        this.studentUpdated.emit(updated);
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم سحب صلاحية الجهاز بنجاح لـ ${student.name}`
            : `Device revoked for ${student.name}`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isRevokingDeviceUuid.set(null);
        const msg = err?.error?.error?.message || err?.error?.message || 'تعذر سحب الجهاز حالياً.';
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }

  revokeAllDevices(student: StudentAdminSummary): void {
    if (this.isRevokingDeviceUuid() || this.isRevokingAllDevices()) return;
    this.isRevokingAllDevices.set(true);

    this.api.revokeAllApprovedDevices(student.id).subscribe({
      next: () => {
        this.isRevokingAllDevices.set(false);
        const updated: StudentAdminSummary = {
          ...student,
          approvedDevices: 0,
          approvedDevicesList: []
        };
        this.devicesStudentUpdated.emit(updated);
        this.studentUpdated.emit(updated);
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم سحب جميع الأجهزة المعتمدة لـ ${student.name}`
            : `Revoked all approved devices for ${student.name}`,
          type: 'warning'
        });
      },
      error: (err) => {
        this.isRevokingAllDevices.set(false);
        const msg = err?.error?.error?.message || err?.error?.message || 'تعذر سحب الأجهزة حالياً.';
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }
}
