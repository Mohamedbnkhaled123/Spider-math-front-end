import { Component, ChangeDetectionStrategy, effect, input, output, signal, computed, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { PendingDeviceRequest, PromoteStudentsResponse, PromotionMode, StudentAdminSummary } from './students-subscriptions-devices.models';
import { isNonAdminStudentRecord } from '../shared/admin-math-answer.util';
import { AdminConfirmDialogComponent } from '../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import { AdminPaginationComponent } from '../shared/admin-pagination/admin-pagination.component';
import { StudentsAdminApiService, filterMatchingUnitsForStudent } from './services/students-admin-api.service';
import { StudentsDirectoryListComponent } from './students-directory-list/students-directory-list.component';
import { AdminGradeLeaderboardComponent } from './admin-grade-leaderboard/admin-grade-leaderboard.component';
import { StudentDetailsModalComponent } from './student-details-modal/student-details-modal.component';
import { StudentSubscriptionsModalComponent } from './student-subscriptions-modal/student-subscriptions-modal.component';
import { StudentPromotionModalComponent } from './student-promotion-modal/student-promotion-modal.component';
import { StudentAccountModalsComponent } from './student-account-modals/student-account-modals.component';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { AdminUiTriggerService } from '../../../core/services/admin-ui-trigger.service';
import { AdminCurriculumCatalogService } from '../shared/admin-curriculum-catalog.service';
import { bindStudentsDirectoryReloadState, bindStudentsNotificationFocus } from './students-reload-state.helper';
import {
  buildArchivedStudentPatch, buildCurriculumFilterOptions, buildGradeFilterOptions,
  buildGulfCountryFilterOptions, buildIntlDivisionFilterOptions, buildPermanentDeleteDialogCopy,
  buildPromotionStudentPatches, computeStudentsUserCounts, filterStudentsByCategory,
  filterStudentsDirectory, mergeAvailableUnitsLists
} from './students-grouping.util';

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
    AdminGradeLeaderboardComponent,
    StudentDetailsModalComponent,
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
  private readonly adminUiTrigger = inject(AdminUiTriggerService);
  private readonly catalog = inject(AdminCurriculumCatalogService);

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

  // Search, Category, Curriculum & Grade Filter State
  readonly searchQuery = signal<string>('');
  readonly activeCategory = signal<'ALL' | 'ACTIVE_STUDENTS' | 'INACTIVE_STUDENTS' | 'ARCHIVED' | 'PARENTS'>('ALL');
  readonly selectedCurriculumFilter = signal<string>('ALL');
  readonly selectedGulfCountryFilter = signal<string>('ALL');
  readonly selectedIntlDivisionFilter = signal<string>('ALL');
  readonly selectedGradeFilter = signal<string>('ALL');
  readonly selectedStudentDetailsId = signal<string | null>(null);

  // Exclude Admin / Teacher accounts
  readonly sanitizedStudents = computed(() =>
    this.studentsList().filter((s) => isNonAdminStudentRecord(s))
  );

  readonly nonArchivedStudentCandidates = computed(() =>
    this.sanitizedStudents().filter((s) => (s.role === 'STUDENT' || !s.role) && !s.isArchived)
  );

  readonly userCounts = computed(() => computeStudentsUserCounts(this.sanitizedStudents()));

  readonly categoryScopedStudents = computed(() =>
    filterStudentsByCategory(this.sanitizedStudents(), this.activeCategory())
  );

  readonly curriculumFilterOptions = computed(() =>
    buildCurriculumFilterOptions(this.categoryScopedStudents(), this.langService.isArabic())
  );

  readonly gulfCountryFilterOptions = computed(() =>
    buildGulfCountryFilterOptions(this.categoryScopedStudents(), this.langService.isArabic())
  );

  readonly intlDivisionFilterOptions = computed(() =>
    buildIntlDivisionFilterOptions(this.categoryScopedStudents(), this.langService.isArabic())
  );

  readonly gradeFilterOptions = computed(() =>
    buildGradeFilterOptions(
      this.categoryScopedStudents(),
      this.selectedCurriculumFilter(),
      this.langService.isArabic(),
      this.selectedGulfCountryFilter(),
      this.selectedIntlDivisionFilter(),
      this.catalog.curriculaTracks()
    )
  );

  readonly selectedStudentForDetails = computed<StudentAdminSummary | null>(() => {
    const id = this.selectedStudentDetailsId();
    return id ? (this.sanitizedStudents().find((s) => s.id === id) ?? null) : null;
  });

  readonly filteredStudents = computed(() =>
    filterStudentsDirectory({
      students: this.sanitizedStudents(),
      category: this.activeCategory(),
      curriculumFilter: this.selectedCurriculumFilter(),
      gulfCountryFilter: this.selectedGulfCountryFilter(),
      intlDivisionFilter: this.selectedIntlDivisionFilter(),
      gradeFilter: this.selectedGradeFilter(),
      searchQuery: this.searchQuery()
    })
  );

  readonly leaderboardScopedStudents = computed(() =>
    filterStudentsDirectory({
      students: this.nonArchivedStudentCandidates(),
      category: 'ALL',
      curriculumFilter: this.selectedCurriculumFilter(),
      gulfCountryFilter: this.selectedGulfCountryFilter(),
      intlDivisionFilter: this.selectedIntlDivisionFilter(),
      gradeFilter: this.selectedGradeFilter(),
      searchQuery: ''
    })
  );

  readonly selectedGradeFilterLabel = computed(() => {
    const key = this.selectedGradeFilter();
    if (key === 'ALL') return '';
    return this.gradeFilterOptions().find((g) => g.key === key)?.label || '';
  });

  // Pagination (24 items / page — balanced for 3-column curriculum/grade cards)
  readonly pageSize = 24;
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
  readonly activationUnitIds = signal<string[]>([]);
  readonly activationScope = signal<'FULL' | 'ASSESSMENTS_ONLY'>('FULL');

  // Device Queue, XP, Devices & Archive/Delete Modals State
  readonly processingDeviceId = signal<string | null>(null);
  readonly studentForXp = signal<StudentAdminSummary | null>(null);
  readonly xpDefaultAmount = signal<number>(50);
  readonly selectedStudentForDevices = signal<StudentAdminSummary | null>(null);
  readonly studentPendingPermanentDelete = signal<StudentAdminSummary | null>(null);
  readonly permanentDeleteCopy = computed(() =>
    buildPermanentDeleteDialogCopy(this.studentPendingPermanentDelete(), this.langService.isArabic())
  );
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

  readonly allAvailableUnits = computed(() =>
    mergeAvailableUnitsLists(this.realUnits(), this.availableUnits())
  );

  readonly studentMatchingUnits = computed(() =>
    filterMatchingUnitsForStudent(this.studentForSubscriptions(), this.allAvailableUnits())
  );

  constructor() {
    bindStudentsDirectoryReloadState(this, this.reloadState, this.scrollRestoration);
    bindStudentsNotificationFocus(this, this.adminUiTrigger);
    effect(() => {
      if (this.adminUiTrigger.promoteRequestPending() && this.adminUiTrigger.consumeStudentPromotionRequest()) {
        this.openPromotionModal('GRADE');
      }
    });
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
    if (page >= 1 && page <= this.totalPages()) this.currentPage.set(page);
  }

  onSearchChange(q: string): void {
    this.searchQuery.set(q);
    this.currentPage.set(1);
  }

  setCategory(cat: 'ALL' | 'ACTIVE_STUDENTS' | 'INACTIVE_STUDENTS' | 'ARCHIVED' | 'PARENTS'): void {
    this.activeCategory.set(cat);
    this.setCurriculumFilter('ALL');
  }

  setCurriculumFilter(curriculumKey: string): void {
    this.selectedCurriculumFilter.set(curriculumKey);
    this.selectedGulfCountryFilter.set('ALL');
    this.selectedIntlDivisionFilter.set('ALL');
    this.selectedGradeFilter.set('ALL');
    this.currentPage.set(1);
  }

  setGulfCountryFilter(countryCode: string): void {
    this.selectedGulfCountryFilter.set(countryCode);
    this.selectedGradeFilter.set('ALL');
    this.currentPage.set(1);
  }

  setIntlDivisionFilter(divisionCode: string): void {
    this.selectedIntlDivisionFilter.set(divisionCode);
    this.selectedGradeFilter.set('ALL');
    this.currentPage.set(1);
  }

  setGradeFilter(gradeKey: string): void {
    this.selectedGradeFilter.set(gradeKey);
    this.currentPage.set(1);
  }

  openStudentDetails(student: StudentAdminSummary): void {
    this.selectedStudentDetailsId.set(student.id);
  }

  closeStudentDetails(): void {
    this.selectedStudentDetailsId.set(null);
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
    const validIds = new Set(matching.map((u) => String(u.id || u._id || '')));
    const filteredSelected = this.activationUnitIds().filter((id) => validIds.has(id));
    if (matching.length > 0) {
      const currentId = this.activationUnitId();
      if (filteredSelected.length > 0) {
        this.activationUnitIds.set(filteredSelected);
        this.activationUnitId.set(filteredSelected[0]);
      } else if (!currentId || !validIds.has(currentId)) {
        const notYetEnrolled = matching.find((u) => !this.isUnitActiveForStudent(u.id || u._id));
        const nextId = notYetEnrolled ? notYetEnrolled.id || notYetEnrolled._id : matching[0].id || matching[0]._id;
        this.activationUnitId.set(nextId);
        this.activationUnitIds.set(nextId ? [nextId] : []);
      }
    } else {
      this.activationUnitId.set('');
      this.activationUnitIds.set([]);
    }
  }

  private emitError(err: any, fallback: string): void {
    this.toastTriggered.emit({
      text: err?.error?.error?.message || err?.error?.message || fallback,
      type: 'error'
    });
  }

  // Additive Device Approval Queue
  approveDevice(dev: PendingDeviceRequest): void {
    this.handleDeviceDecision(dev, true);
  }

  rejectDevice(dev: PendingDeviceRequest): void {
    this.handleDeviceDecision(dev, false);
  }

  private handleDeviceDecision(dev: PendingDeviceRequest, approve: boolean): void {
    if (this.processingDeviceId() === dev.id) return;
    this.processingDeviceId.set(dev.id);
    const req$ = approve ? this.api.approveDevice(dev.id) : this.api.rejectDevice(dev.id);
    req$.subscribe({
      next: () => {
        this.processingDeviceId.set(null);
        (approve ? this.deviceApproved : this.deviceRejected).emit(dev);
        this.toastTriggered.emit({
          text: approve ? `تم اعتماد جهاز ${dev.studentName}` : `تم رفض جهاز ${dev.studentName}`,
          type: approve ? 'success' : 'warning'
        });
      },
      error: (err) => {
        this.processingDeviceId.set(null);
        this.emitError(err, approve ? `تعذر اعتماد جهاز ${dev.studentName}` : `تعذر رفض جهاز ${dev.studentName}`);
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
    this.activationUnitIds.set([]);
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
          this.emitError(err, 'تعذر إلغاء اشتراك الوحدة.');
        }
      });
  }

  confirmUnitActivation(): void {
    const student = this.studentForSubscriptions();
    const unitIds = this.activationUnitIds().length > 0
      ? this.activationUnitIds()
      : (this.activationUnitId() ? [this.activationUnitId()] : []);
    if (!student) return;
    if (unitIds.length === 0) {
      this.toastTriggered.emit({ text: 'اختر وحدة دراسية واحدة على الأقل', type: 'warning' });
      return;
    }

    this.isActivatingUnit.set(true);
    this.api.activateMultipleSubscriptions(student.id, unitIds, this.activationScope()).subscribe({
      next: ({ succeeded, failed, lastError }) => {
        this.isActivatingUnit.set(false);
        if (succeeded > 0) {
          const updated: StudentAdminSummary = { ...student, hasActiveSubscription: true, subscriptionStatus: 'ACTIVE' };
          this.studentForSubscriptions.set(updated);
          this.studentUpdated.emit(updated);
          this.loadStudentSubscriptions(student.id);
          const scopeLabel = this.activationScope() === 'ASSESSMENTS_ONLY' ? 'اختبارات فقط' : 'الوحدة كاملة';
          const text = succeeded > 1
            ? `تم تفعيل ${succeeded} وحدات (${scopeLabel}) لـ ${student.name}${failed > 0 ? ` (تعذر ${failed})` : ''}`
            : `تم تفعيل ${scopeLabel} لـ ${student.name}`;
          this.toastTriggered.emit({ text, type: failed > 0 ? 'warning' : 'success' });
        } else {
          this.emitError(lastError, 'فشل تفعيل الوحدة.');
        }
      },
      error: (err) => {
        this.isActivatingUnit.set(false);
        this.emitError(err, 'فشل تفعيل الوحدة.');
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
      error: (err) =>
        this.emitError(
          err,
          this.langService.isArabic()
            ? 'تعذر تحديث حالة اشتراك الطالب.'
            : 'Failed to update student subscription status.'
        )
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
      error: (err) =>
        this.emitError(
          err,
          this.langService.isArabic()
            ? 'تعذر تحديث ظهور الطالب في لوحة الشرف.'
            : 'Failed to update leaderboard visibility.'
        )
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
    for (const patch of buildPromotionStudentPatches(this.sanitizedStudents(), result)) {
      this.studentUpdated.emit(patch);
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
        this.studentUpdated.emit(buildArchivedStudentPatch(student, archived));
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
        this.emitError(err, 'تعذر تحديث حالة الأرشفة.');
      }
    });
  }

  openPermanentDeleteModal(student: StudentAdminSummary): void {
    this.studentPendingPermanentDelete.set(student);
  }

  closePermanentDeleteModal(): void {
    if (this.isDeletingStudent()) return;
    this.studentPendingPermanentDelete.set(null);
  }

  confirmPermanentDelete(): void {
    const target = this.studentPendingPermanentDelete();
    if (!target || this.isDeletingStudent()) return;
    const copy = buildPermanentDeleteDialogCopy(target, this.langService.isArabic());
    this.isDeletingStudent.set(true);
    const delete$ = target.role === 'PARENT' ? this.api.permanentlyDeleteUser(target.id) : this.api.permanentlyDeleteStudent(target.id);
    delete$.subscribe({
      next: () => {
        this.isDeletingStudent.set(false);
        this.studentPendingPermanentDelete.set(null);
        if (this.selectedStudentDetailsId() === target.id) this.selectedStudentDetailsId.set(null);
        this.studentsDeleted.emit([target.id]);
        this.studentsReloadRequested.emit();
        this.toastTriggered.emit({ text: copy.successToast, type: 'warning' });
      },
      error: (err) => {
        this.isDeletingStudent.set(false);
        this.emitError(err, copy.errorToast);
      }
    });
  }

  onParentPhoneUpdated(e: { student: StudentAdminSummary; parentPhone: string }): void {
    this.studentUpdated.emit({ ...e.student, parentPhone: e.parentPhone });
    this.toastTriggered.emit({ text: 'تم تحديث رقم هاتف ولي الأمر بنجاح', type: 'success' });
  }
}
