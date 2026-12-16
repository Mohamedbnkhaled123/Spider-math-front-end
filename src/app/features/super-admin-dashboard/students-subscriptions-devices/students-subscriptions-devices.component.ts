import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
  inject,
  OnInit
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import {
  PendingDeviceRequest,
  PromoteStudentsResponse,
  PromotionMode,
  StudentAdminSummary
} from './students-subscriptions-devices.models';
import { isNonAdminStudentRecord } from '../shared/admin-math-answer.util';
import { AdminConfirmDialogComponent } from '../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import { AdminPaginationComponent } from '../shared/admin-pagination/admin-pagination.component';
import {
  StudentsAdminApiService,
  filterMatchingUnitsForStudent
} from './services/students-admin-api.service';
import { StudentsDirectoryListComponent } from './students-directory-list/students-directory-list.component';
import { StudentSubscriptionsModalComponent } from './student-subscriptions-modal/student-subscriptions-modal.component';
import { StudentPromotionModalComponent } from './student-promotion-modal/student-promotion-modal.component';
import { StudentAccountModalsComponent } from './student-account-modals/student-account-modals.component';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { bindStudentsDirectoryReloadState } from './students-reload-state.helper';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14: Students, Subscriptions, Devices & XP Coordinator
 */
@Component({
  selector: 'app-students-subscriptions-devices',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    AdminPaginationComponent,
    AdminConfirmDialogComponent,
    StudentsDirectoryListComponent,
    StudentSubscriptionsModalComponent,
    StudentPromotionModalComponent,
    StudentAccountModalsComponent
  ],
  templateUrl: './students-subscriptions-devices.component.html',
  styleUrl: './students-subscriptions-devices.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentsSubscriptionsDevicesComponent implements OnInit {
  readonly langService = inject(LangService);
  private readonly api = inject(StudentsAdminApiService);
  private readonly reloadState = inject(UiReloadStateService);
  private readonly scrollRestoration = inject(ScrollRestorationService);

  // Inputs
  readonly studentsList = input.required<StudentAdminSummary[]>();
  readonly pendingDevices = input.required<PendingDeviceRequest[]>();
  readonly availableUnits = input<any[]>([]);
  readonly isLoading = input<boolean>(false);

  // Outputs
  readonly studentUpdated = output<StudentAdminSummary>();
  readonly studentsDeleted = output<string[]>();
  readonly studentsReloadRequested = output<void>();
  readonly deviceApproved = output<PendingDeviceRequest>();
  readonly deviceRejected = output<PendingDeviceRequest>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  // Search & Category State
  readonly searchQuery = signal<string>('');
  readonly activeCategory = signal<'ALL' | 'ACTIVE_STUDENTS' | 'INACTIVE_STUDENTS' | 'ARCHIVED' | 'PARENTS'>('ALL');

  // Exclude Admin / Teacher accounts
  readonly sanitizedStudents = computed(() =>
    this.studentsList().filter((s) => isNonAdminStudentRecord(s))
  );

  readonly nonArchivedStudentCandidates = computed(() =>
    this.sanitizedStudents().filter((s) => (s.role === 'STUDENT' || !s.role) && !s.isArchived)
  );

  readonly userCounts = computed(() => {
    const list = this.sanitizedStudents();
    const isActiveStudent = (s: StudentAdminSummary) =>
      (s.role === 'STUDENT' || !s.role) && !s.isArchived;
    return {
      all: list.filter((s) => !s.isArchived).length,
      activeStudents: list.filter((s) => isActiveStudent(s) && s.hasActiveSubscription).length,
      inactiveStudents: list.filter((s) => isActiveStudent(s) && !s.hasActiveSubscription).length,
      archived: list.filter((s) => (s.role === 'STUDENT' || !s.role) && !!s.isArchived).length,
      parents: list.filter((s) => s.role === 'PARENT').length
    };
  });

  readonly filteredStudents = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const cat = this.activeCategory();
    let list = this.sanitizedStudents();

    if (cat === 'ARCHIVED') {
      list = list.filter((s) => (s.role === 'STUDENT' || !s.role) && !!s.isArchived);
    } else if (cat === 'PARENTS') {
      list = list.filter((s) => s.role === 'PARENT');
    } else if (cat === 'ACTIVE_STUDENTS') {
      list = list.filter(
        (s) => (s.role === 'STUDENT' || !s.role) && !s.isArchived && s.hasActiveSubscription
      );
    } else if (cat === 'INACTIVE_STUDENTS') {
      list = list.filter(
        (s) => (s.role === 'STUDENT' || !s.role) && !s.isArchived && !s.hasActiveSubscription
      );
    } else {
      list = list.filter((s) => !s.isArchived);
    }

    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.haCode.toLowerCase().includes(q) ||
        (s.phone && s.phone.includes(q)) ||
        (s.parentPhone && s.parentPhone.includes(q)) ||
        (s.email && s.email.toLowerCase().includes(q))
    );
  });

  // Pagination (15 items / page)
  readonly pageSize = 15;
  readonly currentPage = signal<number>(1);
  readonly totalItems = computed(() => this.filteredStudents().length);
  readonly totalPages = computed(() => Math.ceil(this.totalItems() / this.pageSize) || 1);
  readonly paginatedStudents = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredStudents().slice(start, start + this.pageSize);
  });

  // Units & Unified Subscriptions Modal State (unified signal aliases for spec compatibility)
  readonly realUnits = signal<any[]>([]);
  readonly isSubscriptionsModalOpen = signal<boolean>(false);
  readonly isActivateModalOpen = this.isSubscriptionsModalOpen;
  readonly studentForSubscriptions = signal<StudentAdminSummary | null>(null);
  readonly studentToActivate = this.studentForSubscriptions;
  readonly studentActiveSubscriptions = signal<any[]>([]);
  readonly isLoadingSubscriptions = signal<boolean>(false);
  readonly isRevokingSubscription = signal<string | null>(null);
  readonly isActivatingUnit = signal<boolean>(false);
  readonly activationUnitId = signal<string>('');
  readonly activationScope = signal<'FULL' | 'ASSESSMENTS_ONLY'>('FULL');

  // Device Queue, XP, Devices & Archive/Delete Modals State
  readonly processingDeviceId = signal<string | null>(null);
  readonly studentForXp = signal<StudentAdminSummary | null>(null);
  readonly xpDefaultAmount = signal<number>(50);
  readonly selectedStudentForDevices = signal<StudentAdminSummary | null>(null);
  readonly studentPendingPermanentDelete = signal<StudentAdminSummary | null>(null);
  readonly isDeletingStudent = signal<boolean>(false);
  readonly isUpdatingArchiveStudentId = signal<string | null>(null);

  // Promotion Modal Controlled State
  readonly isPromotionModalOpen = signal<boolean>(false);
  readonly promotionMode = signal<PromotionMode>('GRADE');
  readonly promotionSelectedIds = signal<Set<string>>(new Set());
  readonly promotionExcludedIds = signal<Set<string>>(new Set());

  readonly activeSubscriptionsCount = computed(() =>
    this.studentActiveSubscriptions().filter(
      (s) => (s.subscriptionStatus === 'ACTIVE' || s.subscriptionStatus === 'FROZEN') && !s.isExpired
    ).length
  );

  readonly allAvailableUnits = computed(() => {
    const merged = new Map<string, any>();
    for (const u of this.realUnits() || []) {
      const uid = String(u?.id || u?._id || '');
      if (uid) merged.set(uid, u);
    }
    for (const u of this.availableUnits() || []) {
      const uid = String(u?.id || u?._id || '');
      if (!uid) continue;
      merged.set(uid, merged.has(uid) ? { ...merged.get(uid), ...u } : u);
    }
    return Array.from(merged.values());
  });

  readonly studentMatchingUnits = computed(() =>
    filterMatchingUnitsForStudent(this.studentForSubscriptions(), this.allAvailableUnits())
  );

  constructor() {
    bindStudentsDirectoryReloadState(this, this.reloadState, this.scrollRestoration);
  }

  ngOnInit(): void {
    this.fetchDatabaseUnits();
  }

  fetchDatabaseUnits(): void {
    this.api.fetchDatabaseUnits().subscribe((units) => {
      if (units) {
        this.realUnits.set(units);
        this.syncSelectedActivationUnit();
      }
    });
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  onSearchChange(q: string): void {
    this.searchQuery.set(q);
    this.currentPage.set(1);
  }

  setCategory(cat: 'ALL' | 'ACTIVE_STUDENTS' | 'INACTIVE_STUDENTS' | 'ARCHIVED' | 'PARENTS'): void {
    this.activeCategory.set(cat);
    this.currentPage.set(1);
  }

  isUnitActiveForStudent(unitId: string): boolean {
    if (!unitId) return false;
    return this.studentActiveSubscriptions().some((s) => {
      const sUnitId = s.unitPackageId || s.unit_package_id || s.unitId;
      const isActiveOrFrozen =
        (s.subscriptionStatus === 'ACTIVE' || s.subscriptionStatus === 'FROZEN') && !s.isExpired;
      return isActiveOrFrozen && sUnitId === unitId;
    });
  }

  syncSelectedActivationUnit(): void {
    const matching = this.studentMatchingUnits();
    if (matching && matching.length > 0) {
      const currentId = this.activationUnitId();
      const stillValid = matching.some((u) => (u.id || u._id) === currentId);
      if (!currentId || !stillValid) {
        const notYetEnrolled = matching.find((u) => !this.isUnitActiveForStudent(u.id || u._id));
        this.activationUnitId.set(
          notYetEnrolled
            ? notYetEnrolled.id || notYetEnrolled._id
            : matching[0].id || matching[0]._id
        );
      }
    } else {
      this.activationUnitId.set('');
    }
  }

  // Additive Device Approval Queue
  approveDevice(dev: PendingDeviceRequest): void {
    if (this.processingDeviceId() === dev.id) return;
    this.processingDeviceId.set(dev.id);
    this.api.approveDevice(dev.id).subscribe({
      next: () => {
        this.processingDeviceId.set(null);
        this.deviceApproved.emit(dev);
        this.toastTriggered.emit({ text: `تم اعتماد جهاز ${dev.studentName}`, type: 'success' });
      },
      error: (err) => {
        this.processingDeviceId.set(null);
        this.toastTriggered.emit({
          text: err?.error?.error?.message || `تعذر اعتماد جهاز ${dev.studentName}`,
          type: 'error'
        });
      }
    });
  }

  rejectDevice(dev: PendingDeviceRequest): void {
    if (this.processingDeviceId() === dev.id) return;
    this.processingDeviceId.set(dev.id);
    this.api.rejectDevice(dev.id).subscribe({
      next: () => {
        this.processingDeviceId.set(null);
        this.deviceRejected.emit(dev);
        this.toastTriggered.emit({ text: `تم رفض جهاز ${dev.studentName}`, type: 'warning' });
      },
      error: (err) => {
        this.processingDeviceId.set(null);
        this.toastTriggered.emit({
          text: err?.error?.error?.message || `تعذر رفض جهاز ${dev.studentName}`,
          type: 'error'
        });
      }
    });
  }

  // Unified Subscriptions & Unit Activation Modal
  openSubscriptionsModal(student: StudentAdminSummary): void {
    this.studentForSubscriptions.set(student);
    this.studentActiveSubscriptions.set([]);
    this.fetchDatabaseUnits();
    this.isSubscriptionsModalOpen.set(true);
    this.loadStudentSubscriptions(student.id);
    this.syncSelectedActivationUnit();
    setTimeout(() => this.syncSelectedActivationUnit(), 0);
  }

  closeUnitsModal(): void {
    this.isSubscriptionsModalOpen.set(false);
    this.studentForSubscriptions.set(null);
    this.studentActiveSubscriptions.set([]);
    this.activationUnitId.set('');
  }

  loadStudentSubscriptions(studentId: string): void {
    this.isLoadingSubscriptions.set(true);
    this.api.fetchStudentSubscriptions(studentId).subscribe((data) => {
      this.studentActiveSubscriptions.set(data);
      this.isLoadingSubscriptions.set(false);
      this.syncSelectedActivationUnit();
    });
  }

  revokeStudentSubscription(sub: any): void {
    const student = this.studentForSubscriptions();
    if (!student) return;

    const subId = sub._id || sub.id;
    this.isRevokingSubscription.set(subId);

    this.api
      .revokeSubscription({
        student_id: student.id,
        subscription_id: subId,
        unit_id: sub.unitPackageId || sub.unit_package_id || sub.unitId
      })
      .subscribe({
        next: (res) => {
          this.isRevokingSubscription.set(null);
          this.studentActiveSubscriptions.update((list) =>
            list.map((s) =>
              (s._id || s.id) === subId ? { ...s, subscriptionStatus: 'CANCELLED' } : s
            )
          );
          const hasActive = res?.hasActiveSubscription ?? res?.remainingActiveCount > 0;
          const updatedStudent: StudentAdminSummary = {
            ...student,
            hasActiveSubscription: hasActive,
            subscriptionStatus: hasActive ? 'ACTIVE' : 'CANCELLED'
          };
          this.studentForSubscriptions.set(updatedStudent);
          this.studentUpdated.emit(updatedStudent);
          this.toastTriggered.emit({
            text: `تم إلغاء اشتراك "${sub.unitTitleAr || sub.titleAr || sub.titleEn || 'الوحدة'}"`,
            type: 'success'
          });
        },
        error: (err) => {
          this.isRevokingSubscription.set(null);
          const errMsg =
            err?.error?.error?.message || err?.error?.message || 'تعذر إلغاء اشتراك الوحدة.';
          this.toastTriggered.emit({ text: errMsg, type: 'error' });
        }
      });
  }

  confirmUnitActivation(): void {
    const student = this.studentForSubscriptions();
    const unitId = this.activationUnitId();
    if (!student) return;
    if (!unitId) {
      this.toastTriggered.emit({ text: 'اختر وحدة دراسية', type: 'warning' });
      return;
    }

    this.isActivatingUnit.set(true);
    this.api
      .activateSubscription({
        student_id: student.id,
        unit_id: unitId,
        access_scope: this.activationScope()
      })
      .subscribe({
        next: () => {
          this.isActivatingUnit.set(false);
          const updated: StudentAdminSummary = {
            ...student,
            hasActiveSubscription: true,
            subscriptionStatus: 'ACTIVE'
          };
          this.studentForSubscriptions.set(updated);
          this.studentUpdated.emit(updated);
          this.loadStudentSubscriptions(student.id);
          const scopeLabel =
            this.activationScope() === 'ASSESSMENTS_ONLY' ? 'اختبارات فقط' : 'الوحدة كاملة';
          this.toastTriggered.emit({
            text: `تم تفعيل ${scopeLabel} لـ ${student.name}`,
            type: 'success'
          });
        },
        error: (err) => {
          this.isActivatingUnit.set(false);
          const errMsg =
            err?.error?.error?.message || err?.error?.message || 'فشل تفعيل الوحدة.';
          this.toastTriggered.emit({ text: errMsg, type: 'error' });
        }
      });
  }

  // Subscription Status, XP, Leaderboard & Devices
  updateStatus(student: StudentAdminSummary, status: 'ACTIVE' | 'FROZEN' | 'CANCELLED'): void {
    this.api.updateSubscriptionStatus(student.id, status).subscribe({
      next: () => {
        const updated: StudentAdminSummary = {
          ...student,
          subscriptionStatus: status,
          hasActiveSubscription: status === 'ACTIVE'
        };
        this.studentUpdated.emit(updated);
        this.toastTriggered.emit({
          text: `تم تحديث حالة اشتراك ${student.name} إلى ${status}`,
          type: 'success'
        });
      },
      error: (err) => {
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر تحديث حالة اشتراك الطالب.'
            : 'Failed to update student subscription status.');
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }

  openXpModal(student: StudentAdminSummary, defaultAmount: number): void {
    this.xpDefaultAmount.set(defaultAmount);
    this.studentForXp.set(student);
  }

  toggleLeaderboard(student: StudentAdminSummary): void {
    const nextState = !student.isLeaderboardHidden;
    this.api.toggleLeaderboardVisibility(student.id, nextState).subscribe({
      next: () => {
        this.studentUpdated.emit({ ...student, isLeaderboardHidden: nextState });
        this.toastTriggered.emit({
          text: `تم ${nextState ? 'إخفاء' : 'إظهار'} الطالب في لوحة الشرف`,
          type: 'success'
        });
      },
      error: (err) => {
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر تحديث ظهور الطالب في لوحة الشرف.'
            : 'Failed to update leaderboard visibility.');
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }

  openApprovedDevicesModal(student: StudentAdminSummary): void {
    if (student.role === 'PARENT') return;
    this.selectedStudentForDevices.set(student);
  }

  // Promotion Flow Coordinator
  openPromotionModal(defaultMode: PromotionMode = 'GRADE'): void {
    this.promotionMode.set(defaultMode);
    this.promotionSelectedIds.set(new Set());
    this.promotionExcludedIds.set(new Set());
    this.isPromotionModalOpen.set(true);
  }

  onPromotionCompleted(result: PromoteStudentsResponse): void {
    const currentById = new Map(this.sanitizedStudents().map((s) => [s.id, s]));

    for (const item of result.promoted || []) {
      const existing = currentById.get(item.studentId);
      if (!existing) continue;
      const isGradeReset = result.mode === 'GRADE';
      this.studentUpdated.emit({
        ...existing,
        gradeLevel: item.toGrade || existing.gradeLevel,
        academicTerm: (item.toTerm ?? existing.academicTerm ?? null) as 'TERM_1' | 'TERM_2' | null,
        ...(isGradeReset
          ? {
              totalXp: 0,
              hasActiveSubscription: false,
              subscriptionStatus: 'CANCELLED' as const
            }
          : {})
      });
    }

    const nowIso = new Date().toISOString();
    for (const item of result.archived || []) {
      const existing = currentById.get(item.studentId);
      if (!existing) continue;
      this.studentUpdated.emit({
        ...existing,
        isArchived: true,
        archivedAt: nowIso,
        graduationStatus: 'GRADUATED',
        graduatedFromGrade: item.fromGrade || existing.gradeLevel,
        graduatedAt: nowIso,
        isLeaderboardHidden: true
      });
    }

    if ((result.deleted || []).length > 0) {
      this.studentsDeleted.emit(result.deleted.map((d) => d.studentId));
    }
    this.studentsReloadRequested.emit();
  }

  // Archive & Permanent Delete
  toggleArchiveStudent(student: StudentAdminSummary, archived: boolean): void {
    if (student.role === 'PARENT' || this.isUpdatingArchiveStudentId() === student.id) return;
    this.isUpdatingArchiveStudentId.set(student.id);

    this.api.toggleArchiveStudent(student.id, archived).subscribe({
      next: () => {
        this.isUpdatingArchiveStudentId.set(null);
        const nowIso = new Date().toISOString();
        this.studentUpdated.emit({
          ...student,
          isArchived: archived,
          archivedAt: archived ? nowIso : null,
          graduationStatus: archived ? 'GRADUATED' : 'ACTIVE',
          graduatedFromGrade: archived
            ? student.graduatedFromGrade || student.gradeLevel
            : student.graduatedFromGrade,
          isLeaderboardHidden: archived
        });
        this.studentsReloadRequested.emit();
        this.toastTriggered.emit({
          text: archived
            ? this.langService.isArabic()
              ? `تم وضع ${student.name} في الأرشيف`
              : `Archived ${student.name}`
            : this.langService.isArabic()
              ? `تمت استعادة ${student.name} من الأرشيف`
              : `Restored ${student.name} from archive`,
          type: 'success'
        });
      },
      error: (err) => {
        this.isUpdatingArchiveStudentId.set(null);
        const errMsg =
          err?.error?.error?.message || err?.error?.message || 'تعذر تحديث حالة الأرشفة.';
        this.toastTriggered.emit({ text: errMsg, type: 'error' });
      }
    });
  }

  openPermanentDeleteModal(student: StudentAdminSummary): void {
    if (student.role === 'PARENT') return;
    this.studentPendingPermanentDelete.set(student);
  }

  closePermanentDeleteModal(): void {
    if (this.isDeletingStudent()) return;
    this.studentPendingPermanentDelete.set(null);
  }

  confirmPermanentDelete(): void {
    const target = this.studentPendingPermanentDelete();
    if (!target || this.isDeletingStudent()) return;

    this.isDeletingStudent.set(true);
    this.api.permanentlyDeleteStudent(target.id).subscribe({
      next: () => {
        this.isDeletingStudent.set(false);
        this.studentPendingPermanentDelete.set(null);
        this.studentsDeleted.emit([target.id]);
        this.studentsReloadRequested.emit();
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم حذف سجل الطالب ${target.name} نهائياً`
            : `Permanently deleted student ${target.name}`,
          type: 'warning'
        });
      },
      error: (err) => {
        this.isDeletingStudent.set(false);
        const errMsg =
          err?.error?.error?.message || err?.error?.message || 'تعذر حذف سجل الطالب.';
        this.toastTriggered.emit({ text: errMsg, type: 'error' });
      }
    });
  }
}
