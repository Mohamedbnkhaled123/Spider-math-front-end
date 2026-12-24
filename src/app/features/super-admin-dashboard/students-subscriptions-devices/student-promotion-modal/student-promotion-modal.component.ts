import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  AdminCurriculumCatalogService,
  AdminGulfCountryCode,
  AdminIntlDivisionCode,
  normalizeCountryCode
} from '../../shared/admin-curriculum-catalog.service';
import { AdminCurriculumGradePickerComponent } from '../../shared/admin-curriculum-grade-picker/admin-curriculum-grade-picker.component';
import {
  GraduationDecision,
  PromoteStudentsResponse,
  PromotionMode,
  StudentAdminSummary
} from '../students-subscriptions-devices.models';
import {
  evaluateStudentForPromotion,
  getCurriculumDisplayLabel,
  getGradeDisplayLabel,
  getTermDisplayLabel,
  normalizePromotionCurriculum
} from '../student-promotion.util';
import { StudentsAdminApiService } from '../services/students-admin-api.service';

@Component({
  selector: 'app-student-promotion-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, AdminCurriculumGradePickerComponent],
  templateUrl: './student-promotion-modal.component.html',
  styleUrl: './student-promotion-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentPromotionModalComponent {
  readonly langService = inject(LangService);
  private readonly api = inject(StudentsAdminApiService);
  private readonly curriculumCatalog = inject(AdminCurriculumCatalogService);

  readonly isOpen = input<boolean>(false);
  readonly candidates = input.required<StudentAdminSummary[]>();

  readonly promotionMode = model<PromotionMode>('GRADE');
  readonly promotionSelectedIds = model<Set<string>>(new Set());
  readonly promotionExcludedIds = model<Set<string>>(new Set());

  readonly promotionCompleted = output<PromoteStudentsResponse>();
  readonly closed = output<void>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly promotionStage = signal<'SELECT' | 'GRADUATION_REVIEW'>('SELECT');
  readonly promotionCurriculumFilter = signal<string>('ALL');
  readonly promotionGulfCountryFilter = signal<'ALL' | AdminGulfCountryCode>('ALL');
  readonly promotionIntlDivisionFilter = signal<'ALL' | AdminIntlDivisionCode>('ALL');
  readonly promotionGradeFilter = signal<string>('ALL');
  readonly promotionSearchQuery = signal<string>('');
  readonly graduationDecisions = signal<Record<string, GraduationDecision>>({});
  readonly isExecutingPromotion = signal<boolean>(false);

  constructor() {
    effect(() => {
      const open = this.isOpen();
      untracked(() => {
        if (open) {
          this.promotionStage.set('SELECT');
          this.promotionCurriculumFilter.set('ALL');
          this.promotionGulfCountryFilter.set('ALL');
          this.promotionIntlDivisionFilter.set('ALL');
          this.promotionGradeFilter.set('ALL');
          this.promotionSearchQuery.set('');
          this.graduationDecisions.set({});
        }
      });
    });
  }

  readonly promotionRows = computed(() => {
    const mode = this.promotionMode();
    const currFilter = this.promotionCurriculumFilter();
    const gulfFilter = this.promotionGulfCountryFilter();
    const intlFilter = this.promotionIntlDivisionFilter();
    const gradeFilter = this.promotionGradeFilter();
    const q = this.promotionSearchQuery().trim().toLowerCase();

    return this.candidates()
      .filter((s) => {
        const effCurr = normalizePromotionCurriculum(s.curriculum, s.gradeLevel);
        if (currFilter !== 'ALL' && effCurr !== currFilter) return false;
        if (currFilter === 'GULF' && gulfFilter !== 'ALL') {
          if (normalizeCountryCode(s.country) !== gulfFilter) return false;
        }
        if (currFilter === 'INTERNATIONAL' && intlFilter !== 'ALL') {
          const detectedDiv = this.curriculumCatalog.detectIntlDivisionForGrade(s.gradeLevel || '');
          if (detectedDiv && detectedDiv !== intlFilter) return false;
        }
        const normGrade = (s.gradeLevel || '').trim().toUpperCase();
        if (gradeFilter !== 'ALL' && normGrade !== gradeFilter) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.haCode.toLowerCase().includes(q) ||
          (s.email && s.email.toLowerCase().includes(q))
        );
      })
      .map((student) => ({
        student,
        eval: evaluateStudentForPromotion(student, mode)
      }));
  });

  readonly eligiblePromotionRows = computed(() =>
    this.promotionRows().filter((r) => r.eval.eligible)
  );

  readonly selectedEligibleRows = computed(() => {
    const mode = this.promotionMode();
    const selectedSet = this.promotionSelectedIds();
    return this.candidates()
      .map((student) => ({
        student,
        eval: evaluateStudentForPromotion(student, mode)
      }))
      .filter((r) => r.eval.eligible && selectedSet.has(r.student.id));
  });

  readonly selectedGraduatingRows = computed(() =>
    this.selectedEligibleRows().filter((r) => r.eval.isGraduating)
  );

  readonly selectedGraduatingDeleteCount = computed(() => {
    const decisions = this.graduationDecisions();
    return this.selectedGraduatingRows().filter((r) => decisions[r.student.id] === 'DELETE').length;
  });

  readonly isAllEligibleInViewSelected = computed(() => {
    const eligible = this.eligiblePromotionRows();
    const selected = this.promotionSelectedIds();
    return eligible.length > 0 && eligible.every((r) => selected.has(r.student.id));
  });

  readonly promotionStats = computed(() => {
    const rows = this.promotionRows();
    const eligibleInView = rows.filter((r) => r.eval.eligible);
    const selected = this.selectedEligibleRows();
    const selectedGraduating = selected.filter((r) => r.eval.isGraduating);
    const inactiveInSelected = selected.filter((r) => r.student.subscriptionStatus !== 'ACTIVE').length;

    return {
      totalInView: rows.length,
      eligibleInView: eligibleInView.length,
      ineligibleInView: rows.length - eligibleInView.length,
      selectedTotal: selected.length,
      selectedPromotable: selected.length - selectedGraduating.length,
      selectedGraduating: selectedGraduating.length,
      excludedCount: this.promotionExcludedIds().size,
      inactiveInSelected
    };
  });

  closeModal(): void {
    if (this.isExecutingPromotion()) return;
    this.promotionStage.set('SELECT');
    this.closed.emit();
  }

  setPromotionMode(mode: PromotionMode): void {
    this.promotionMode.set(mode);
    this.promotionStage.set('SELECT');
    this.graduationDecisions.set({});

    const validSelected = new Set<string>();
    const prevSelected = this.promotionSelectedIds();
    for (const s of this.candidates()) {
      if (prevSelected.has(s.id) && evaluateStudentForPromotion(s, mode).eligible) {
        validSelected.add(s.id);
      }
    }
    this.promotionSelectedIds.set(validSelected);
  }

  setPromotionCurriculumFilter(curr: string): void {
    this.promotionCurriculumFilter.set(curr);
    this.promotionGulfCountryFilter.set('ALL');
    this.promotionIntlDivisionFilter.set('ALL');
    this.promotionGradeFilter.set('ALL');
  }

  toggleSelectAll(): void {
    const visibleEligibleIds = this.eligiblePromotionRows().map((r) => r.student.id);
    if (visibleEligibleIds.length === 0) return;

    const nextSelected = new Set(this.promotionSelectedIds());
    const nextExcluded = new Set(this.promotionExcludedIds());

    if (this.isAllEligibleInViewSelected()) {
      for (const id of visibleEligibleIds) nextSelected.delete(id);
    } else {
      for (const id of visibleEligibleIds) {
        nextSelected.add(id);
        nextExcluded.delete(id);
      }
    }

    this.promotionSelectedIds.set(nextSelected);
    this.promotionExcludedIds.set(nextExcluded);
  }

  toggleStudentSelection(studentId: string): void {
    const student = this.candidates().find((s) => s.id === studentId);
    if (!student || !evaluateStudentForPromotion(student, this.promotionMode()).eligible) return;

    const nextSelected = new Set(this.promotionSelectedIds());
    const nextExcluded = new Set(this.promotionExcludedIds());

    if (nextSelected.has(studentId)) {
      nextSelected.delete(studentId);
      nextExcluded.add(studentId);
    } else {
      nextSelected.add(studentId);
      nextExcluded.delete(studentId);
    }

    this.promotionSelectedIds.set(nextSelected);
    this.promotionExcludedIds.set(nextExcluded);
  }

  excludeInactiveFromSelection(): void {
    const nextSelected = new Set(this.promotionSelectedIds());
    const nextExcluded = new Set(this.promotionExcludedIds());

    for (const r of this.selectedEligibleRows()) {
      if (r.student.subscriptionStatus !== 'ACTIVE') {
        nextSelected.delete(r.student.id);
        nextExcluded.add(r.student.id);
      }
    }

    this.promotionSelectedIds.set(nextSelected);
    this.promotionExcludedIds.set(nextExcluded);
  }

  proceedFromSelection(): void {
    const selected = this.selectedEligibleRows();
    if (selected.length === 0) {
      this.toastTriggered.emit({
        text: this.langService.isArabic()
          ? 'يرجى تحديد طالب واحد على الأقل للترقية'
          : 'Please select at least one eligible student',
        type: 'warning'
      });
      return;
    }

    const graduating = selected.filter((r) => r.eval.isGraduating);
    if (graduating.length > 0) {
      const decisions = { ...this.graduationDecisions() };
      for (const r of graduating) {
        if (!decisions[r.student.id]) decisions[r.student.id] = 'ARCHIVE';
      }
      this.graduationDecisions.set(decisions);
      this.promotionStage.set('GRADUATION_REVIEW');
      return;
    }

    this.executePromotion();
  }

  setGraduationDecision(studentId: string, decision: GraduationDecision): void {
    this.graduationDecisions.update((prev) => ({
      ...prev,
      [studentId]: decision
    }));
  }

  setAllGraduationDecisions(decision: GraduationDecision): void {
    const next: Record<string, GraduationDecision> = {};
    for (const r of this.selectedGraduatingRows()) {
      next[r.student.id] = decision;
    }
    this.graduationDecisions.set(next);
  }

  executePromotion(): void {
    const selected = this.selectedEligibleRows();
    if (selected.length === 0 || this.isExecutingPromotion()) return;

    const studentIds = selected.map((r) => r.student.id);
    const excludedStudentIds = Array.from(this.promotionExcludedIds());
    const gradMap: Record<string, GraduationDecision> = {};
    const currentDecisions = this.graduationDecisions();

    for (const r of selected) {
      if (r.eval.isGraduating) {
        gradMap[r.student.id] = currentDecisions[r.student.id] || 'ARCHIVE';
      }
    }

    this.isExecutingPromotion.set(true);
    this.api
      .promoteStudents({
        mode: this.promotionMode(),
        studentIds,
        excludedStudentIds,
        graduationDecisions: gradMap
      })
      .subscribe({
        next: (res) => {
          this.isExecutingPromotion.set(false);
          const result = res?.data;
          if (result) {
            this.promotionCompleted.emit(result);
            this.toastTriggered.emit({
              text: this.formatSummaryToast(result),
              type: 'success'
            });
          }
          this.promotionStage.set('SELECT');
          this.closed.emit();
        },
        error: (err) => {
          this.isExecutingPromotion.set(false);
          if (err?.status === 409 && err?.error?.error?.details?.requiresGraduationDecision) {
            const decisions = { ...this.graduationDecisions() };
            for (const g of err.error.error.details.graduatingStudents || []) {
              if (!decisions[g.studentId]) decisions[g.studentId] = 'ARCHIVE';
            }
            this.graduationDecisions.set(decisions);
            this.promotionStage.set('GRADUATION_REVIEW');
            return;
          }
          const errMsg =
            err?.error?.error?.message || err?.error?.message || 'تعذر تنفيذ عملية الترقية.';
          this.toastTriggered.emit({ text: errMsg, type: 'error' });
        }
      });
  }

  private formatSummaryToast(result: PromoteStudentsResponse): string {
    const isAr = this.langService.isArabic();
    const parts: string[] = [];
    if (result.promotedCount > 0) {
      parts.push(isAr ? `ترقية ${result.promotedCount}` : `Promoted ${result.promotedCount}`);
    }
    if (result.archivedCount > 0) {
      parts.push(isAr ? `أرشفة ${result.archivedCount}` : `Archived ${result.archivedCount}`);
    }
    if (result.deletedCount > 0) {
      parts.push(isAr ? `حذف ${result.deletedCount}` : `Deleted ${result.deletedCount}`);
    }
    if (result.skippedCount > 0) {
      parts.push(isAr ? `تخطي ${result.skippedCount}` : `Skipped ${result.skippedCount}`);
    }
    return parts.length > 0
      ? isAr
        ? `اكتملت العملية: ${parts.join(' • ')}`
        : `Completed: ${parts.join(' | ')}`
      : isAr
        ? 'لم يتم تعديل أي طالب'
        : 'No students updated';
  }

  formatCurriculumLabel(student: StudentAdminSummary): string {
    return getCurriculumDisplayLabel(student.curriculum, student.gradeLevel, this.langService.isArabic());
  }

  formatGradeLabel(student: StudentAdminSummary): string {
    return getGradeDisplayLabel(
      student.curriculum,
      student.gradeLevel,
      this.langService.isArabic(),
      this.curriculumCatalog.curriculaTracks()
    );
  }

  formatTermLabel(student: StudentAdminSummary): string {
    return getTermDisplayLabel(
      student.curriculum,
      student.gradeLevel,
      student.academicTerm,
      this.langService.isArabic(),
      this.curriculumCatalog.curriculaTracks()
    );
  }

  formatGradeCodeLabel(curriculum: string | null | undefined, gradeCode: string | null | undefined): string {
    return getGradeDisplayLabel(
      curriculum,
      gradeCode,
      this.langService.isArabic(),
      this.curriculumCatalog.curriculaTracks()
    );
  }
}
