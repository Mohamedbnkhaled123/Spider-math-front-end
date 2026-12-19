import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { SwrCacheService } from '../../../../core/services/swr-cache.service';
import {
  AssessmentAdminItem,
  LectureAdminItem,
  UnitPackageAdminItem
} from '../curriculum-studio.models';
import { emptyLectureForm, validateAndSanitizeLectureForm } from '../curriculum-studio.mappers';
import { LectureFormValue } from '../unit-and-lecture-modals/unit-and-lecture-modals.component';

export interface CurriculumLecturesCallbacks {
  onUnitUpdated: (unit: UnitPackageAdminItem) => void;
  onToast: (toast: { text: string; type: 'success' | 'warning' | 'error' }) => void;
  onConfirm: (
    title: string,
    message: string,
    action: () => void,
    isDestructive?: boolean,
    confirmLabel?: string,
    cancelLabel?: string
  ) => void;
}

@Injectable()
export class CurriculumLecturesStore {
  private readonly http = inject(HttpClient);
  private readonly langService = inject(LangService);
  private readonly swrCache = inject(SwrCacheService);
  private cb: CurriculumLecturesCallbacks | null = null;

  readonly isReorderingLecture = signal<boolean>(false);
  readonly lecturesPageStep = 5;
  readonly visibleLecturesByUnit = signal<Record<string, number>>({});
  readonly assessmentsPageStep = 4;
  readonly visibleAssessmentsByUnit = signal<Record<string, number>>({});

  readonly isLectureModalOpen = signal<boolean>(false);
  readonly isEditLectureModalOpen = signal<boolean>(false);
  readonly isSavingLecture = signal<boolean>(false);
  readonly dismissedMissingPdfLectureIds = signal<Set<string>>(new Set());
  readonly editingLectureId = signal<string>('');
  readonly activeUnitForLecture = signal<UnitPackageAdminItem | null>(null);
  readonly lectureForm = signal<LectureFormValue>(emptyLectureForm());
  readonly editLectureForm = signal<LectureFormValue>(emptyLectureForm());

  bindCallbacks(callbacks: CurriculumLecturesCallbacks): void {
    this.cb = callbacks;
  }

  openLectureModal(unit: UnitPackageAdminItem): void {
    if (!unit.id || unit.id.startsWith('unit_')) {
      this.cb?.onToast({ text: 'أنشئ وحدة صالحة أولاً', type: 'error' });
      return;
    }
    this.activeUnitForLecture.set(unit);
    this.lectureForm.set(emptyLectureForm());
    this.isLectureModalOpen.set(true);
  }

  openEditLectureModal(unit: UnitPackageAdminItem, lec: LectureAdminItem): void {
    this.activeUnitForLecture.set(unit);
    this.editingLectureId.set(lec.id);
    const existingPdfs =
      Array.isArray(lec.pdfMaterials) && lec.pdfMaterials.length > 0
        ? lec.pdfMaterials.map((p) => ({ title: p.title || '', fileId: p.fileId || '' }))
        : [{ title: '', fileId: lec.googleDrivePdfFileId || '' }];
    this.editLectureForm.set({
      titleAr: lec.titleAr,
      youtubeUrl: lec.youtubeUrl || '',
      googleDrivePdfFileId: lec.googleDrivePdfFileId || existingPdfs[0]?.fileId || '',
      pdfMaterials: existingPdfs,
      isPrintAllowed: lec.isPrintAllowed ?? true,
      durationMinutes: lec.durationMinutes || 0,
      isFreeTrial: !!lec.isFreeTrial,
      xpReward: lec.xpReward !== undefined ? lec.xpReward : null
    });
    this.isEditLectureModalOpen.set(true);
  }

  saveLecture(): void {
    if (this.isSavingLecture()) return;
    const unit = this.activeUnitForLecture();
    const form = this.lectureForm();
    if (!unit || !form.titleAr.trim()) return;
    if (!unit.id || unit.id.startsWith('unit_')) {
      this.cb?.onToast({ text: 'أنشئ وحدة صالحة أولاً', type: 'error' });
      return;
    }
    const validation = validateAndSanitizeLectureForm(form);
    if (!validation.ok) {
      this.cb?.onToast({ text: validation.text, type: validation.type });
      return;
    }

    const payload = {
      unitId: unit.id,
      titleAr: form.titleAr.trim(),
      titleEn: form.titleAr.trim(),
      youtubeUrl: (form.youtubeUrl || '').trim(),
      googleDrivePdfFileId: validation.driveId,
      pdfMaterials: validation.pdfMaterials.map((p) => ({
        title: p.title,
        storage_file_id: p.fileId,
        is_print_allowed: p.isPrintAllowed
      })),
      isPrintAllowed: form.isPrintAllowed,
      isFreeTrial: !!form.isFreeTrial,
      xpReward:
        form.xpReward === null || form.xpReward === undefined || (form.xpReward as any) === ''
          ? 0
          : Math.max(0, Number(form.xpReward))
    };

    this.isSavingLecture.set(true);
    this.http.post<{ success: boolean; data: any }>('/api/v1/admin/lectures', payload).subscribe({
      next: (res) => {
        this.isSavingLecture.set(false);
        const c = res?.data;
        const resolvedDurationMinutes = validation.hasVideo
          ? c?.video_duration_sec
            ? Math.max(1, Math.round(Number(c.video_duration_sec) / 60))
            : 0
          : 0;
        const newId = c?._id || c?.id;
        const existingIdx = unit.lectures.findIndex((l) => l.id === newId);
        const savedMaterials =
          Array.isArray(c?.pdf_materials) && c.pdf_materials.length > 0
            ? c.pdf_materials.map((p: any) => ({
                id: p._id?.toString(),
                title: p.title || '',
                fileId: p.storage_file_id || '',
                isPrintAllowed: !!p.is_print_allowed
              }))
            : validation.pdfMaterials;
        const newLec: LectureAdminItem = {
          id: newId,
          order: unit.lectures.length + 1,
          titleAr: form.titleAr.trim(),
          titleEn: c?.lecture_title_en || form.titleAr.trim(),
          youtubeUrl: (form.youtubeUrl || '').trim(),
          encryptedVideoId: c?.youtube_encrypted_id || '',
          googleDrivePdfFileId: validation.driveId,
          pdfMaterials: savedMaterials,
          isPrintAllowed: form.isPrintAllowed,
          durationMinutes: resolvedDurationMinutes,
          isFreeTrial: !!form.isFreeTrial,
          xpReward: payload.xpReward
        };
        const nextLectures =
          existingIdx >= 0
            ? unit.lectures
            : [...unit.lectures, newLec].map((l, idx) => ({ ...l, order: idx + 1 }));
        this.cb?.onUnitUpdated({ ...unit, lectures: nextLectures });
        if (nextLectures.length > this.getVisibleLecturesLimit(unit.id)) {
          this.visibleLecturesByUnit.update((map) => ({ ...map, [unit.id]: nextLectures.length }));
        }
        this.isLectureModalOpen.set(false);
        this.cb?.onToast({ text: 'تمت إضافة المحاضرة', type: 'success' });
      },
      error: (err) => {
        this.isSavingLecture.set(false);
        this.cb?.onToast({
          text: err?.error?.error?.message || err?.error?.message || 'تعذر إضافة المحاضرة.',
          type: 'error'
        });
      }
    });
  }

  saveEditedLecture(): void {
    if (this.isSavingLecture()) return;
    const unit = this.activeUnitForLecture();
    const lectureId = this.editingLectureId();
    const form = this.editLectureForm();
    if (!unit || !lectureId || !form.titleAr.trim()) return;
    const validation = validateAndSanitizeLectureForm(form);
    if (!validation.ok) {
      this.cb?.onToast({ text: validation.text, type: validation.type });
      return;
    }

    const payload = {
      titleAr: form.titleAr.trim(),
      titleEn: form.titleAr.trim(),
      youtubeUrl: (form.youtubeUrl || '').trim(),
      googleDrivePdfFileId: validation.driveId,
      pdfMaterials: validation.pdfMaterials.map((p) => ({
        title: p.title,
        storage_file_id: p.fileId,
        is_print_allowed: p.isPrintAllowed
      })),
      isPrintAllowed: form.isPrintAllowed,
      isFreeTrial: !!form.isFreeTrial,
      xpReward:
        form.xpReward === null || form.xpReward === undefined || (form.xpReward as any) === ''
          ? 0
          : Math.max(0, Number(form.xpReward))
    };

    this.isSavingLecture.set(true);
    this.http.patch<{ success: boolean; data: any }>(`/api/v1/admin/lectures/${lectureId}`, payload).subscribe({
      next: (res) => {
        this.isSavingLecture.set(false);
        const d = res?.data;
        const savedMaterials =
          Array.isArray(d?.pdf_materials)
            ? d.pdf_materials.map((p: any) => ({
                id: p._id?.toString(),
                title: p.title || '',
                fileId: p.storage_file_id || '',
                isPrintAllowed: !!p.is_print_allowed
              }))
            : validation.pdfMaterials;
        const updatedLectures = unit.lectures.map((l) =>
          l.id === lectureId
            ? {
                ...l,
                titleAr: form.titleAr.trim(),
                titleEn: d?.lecture_title_en || form.titleAr.trim(),
                youtubeUrl: (form.youtubeUrl || '').trim(),
                googleDrivePdfFileId: validation.driveId,
                pdfMaterials: savedMaterials,
                isPrintAllowed: form.isPrintAllowed,
                durationMinutes: validation.hasVideo
                  ? d?.video_duration_sec
                    ? Math.max(1, Math.round(Number(d.video_duration_sec) / 60))
                    : l.durationMinutes || 0
                  : 0,
                isFreeTrial: !!form.isFreeTrial,
                xpReward: payload.xpReward,
                encryptedVideoId:
                  d?.youtube_encrypted_id || (form.youtubeUrl?.trim() ? l.encryptedVideoId : '')
              }
            : l
        );
        this.cb?.onUnitUpdated({ ...unit, lectures: updatedLectures });
        this.isEditLectureModalOpen.set(false);
        this.cb?.onToast({ text: 'تم تحديث المحاضرة', type: 'success' });
      },
      error: (err) => {
        this.isSavingLecture.set(false);
        this.cb?.onToast({
          text: err?.error?.error?.message || err?.error?.message || 'تعذر تحديث المحاضرة.',
          type: 'error'
        });
      }
    });
  }

  moveLectureUp(unit: UnitPackageAdminItem, index: number): void {
    if (index <= 0 || this.isReorderingLecture()) return;
    this.reorderLecturesByIndex(unit, index, index - 1);
  }

  moveLectureDown(unit: UnitPackageAdminItem, index: number): void {
    if (index >= (unit.lectures || []).length - 1 || this.isReorderingLecture()) return;
    this.reorderLecturesByIndex(unit, index, index + 1);
  }

  private reorderLecturesByIndex(unit: UnitPackageAdminItem, fromIndex: number, toIndex: number): void {
    const originalLectures = [...(unit.lectures || [])];
    const list = [...originalLectures];
    const temp = list[fromIndex];
    const target = list[toIndex];
    if (!temp || !target) return;
    list[fromIndex] = target;
    list[toIndex] = temp;
    const reindexed = list.map((l, i) => ({ ...l, order: i + 1 }));
    this.cb?.onUnitUpdated({ ...unit, lectures: reindexed });

    this.isReorderingLecture.set(true);
    const payload = {
      unitId: unit.id,
      lectureIds: reindexed.map((l) => l.id),
      items: reindexed.map((l, idx) => ({ id: l.id, order_index: idx + 1, order: idx + 1 }))
    };

    this.http.put<{ success: boolean }>('/api/v1/admin/lectures/reorder', payload).subscribe({
      next: () => {
        this.isReorderingLecture.set(false);
        this.swrCache.remove(`unit_contents_${unit.id}`);
        this.swrCache.removeByPrefix('student_units_');
        this.swrCache.removeByPrefix('child_report_');
        this.cb?.onToast({
          text: this.langService.isArabic()
            ? 'تم حفظ ترتيب المحاضرات والملفات بنجاح'
            : 'Lectures & files order saved successfully',
          type: 'success'
        });
      },
      error: (err) => {
        this.isReorderingLecture.set(false);
        this.cb?.onUnitUpdated({ ...unit, lectures: originalLectures });
        this.cb?.onToast({
          text:
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر حفظ ترتيب المحاضرات' : 'Failed to save lecture order'),
          type: 'error'
        });
      }
    });
  }

  deleteLecture(unit: UnitPackageAdminItem, lectureId: string): void {
    const lec = unit.lectures.find((l) => l.id === lectureId);
    const lecTitle = lec
      ? (this.langService.isArabic() ? lec.titleAr || lec.titleEn : lec.titleEn || lec.titleAr) ||
        `محاضرة ${lec.order || 1}`
      : '';
    this.cb?.onConfirm(
      this.langService.isArabic() ? 'حذف المحاضرة' : 'Delete Lecture',
      this.langService.isArabic()
        ? `هل أنتِ متأكدة من حذف المحاضرة "${lecTitle}" نهائياً؟ سيتم فك ارتباط أي كويز أو واجب مرتبط بها.`
        : `Are you sure you want to permanently delete lecture "${lecTitle}"?`,
      () => {
        this.http.delete(`/api/v1/admin/lectures/${lectureId}`).subscribe({
          next: () => {
            const updatedAssessments = (unit.assessments || []).map((a) =>
              a.lectureId === lectureId ? { ...a, lectureId: null } : a
            );
            this.cb?.onUnitUpdated({
              ...unit,
              lectures: unit.lectures
                .filter((l) => l.id !== lectureId)
                .map((l, idx) => ({ ...l, order: idx + 1 })),
              assessments: updatedAssessments
            });
            this.cb?.onToast({
              text: this.langService.isArabic() ? 'تم حذف المحاضرة بنجاح' : 'Lecture deleted successfully',
              type: 'warning'
            });
          },
          error: (err) => {
            this.cb?.onToast({
              text: err?.error?.error?.message || err?.error?.message || 'تعذر حذف المحاضرة',
              type: 'error'
            });
          }
        });
      },
      true,
      this.langService.isArabic() ? 'نعم، احذف المحاضرة' : 'Yes, Delete',
      this.langService.isArabic() ? 'إلغاء' : 'Cancel'
    );
  }

  toggleLectureFree(unit: UnitPackageAdminItem, lec: LectureAdminItem, event?: Event): void {
    event?.stopPropagation();
    const prev = !!(lec.isFree || lec.isFreeTrial);
    const next = !prev;
    lec.isFree = next;
    lec.isFreeTrial = next;

    this.http
      .patch<{ success: boolean; data: any; message?: string }>(
        `/api/v1/admin/lectures/${lec.id}/toggle-free`,
        {}
      )
      .subscribe({
        next: (res) => {
          this.cb?.onToast({
            text:
              res?.message ||
              (next
                ? this.langService.isArabic()
                  ? 'المحاضرة متاحة مجاناً'
                  : 'Lecture is free'
                : this.langService.isArabic()
                  ? 'المحاضرة للمشتركين فقط'
                  : 'Lecture is private'),
            type: 'success'
          });
        },
        error: (err) => {
          lec.isFree = prev;
          lec.isFreeTrial = prev;
          this.cb?.onToast({
            text: err?.error?.error?.message || err?.error?.message || 'تعذر تعديل الحالة',
            type: 'error'
          });
        }
      });
  }

  getAssessmentForLecture = (unit: UnitPackageAdminItem, lectureId: string): AssessmentAdminItem | undefined =>
    (unit.assessments || []).find((a) => a.lectureId === lectureId);
  getVisibleLecturesLimit = (unitId: string): number =>
    this.visibleLecturesByUnit()[unitId] ?? this.lecturesPageStep;
  getVisibleLectures = (unit: UnitPackageAdminItem): LectureAdminItem[] =>
    (unit.lectures || []).slice(0, this.getVisibleLecturesLimit(unit.id));
  getRemainingLecturesCount = (unit: UnitPackageAdminItem): number =>
    Math.max(0, (unit.lectures || []).length - this.getVisibleLecturesLimit(unit.id));
  getNextLecturesBatchCount = (unit: UnitPackageAdminItem): number =>
    Math.min(this.lecturesPageStep, this.getRemainingLecturesCount(unit));
  canShowLessLectures = (unit: UnitPackageAdminItem): boolean =>
    (unit.lectures || []).length > this.lecturesPageStep &&
    this.getVisibleLecturesLimit(unit.id) > this.lecturesPageStep;
  showMoreUnitLectures(unitId: string): void {
    this.visibleLecturesByUnit.update((map) => ({
      ...map,
      [unitId]: (map[unitId] ?? this.lecturesPageStep) + this.lecturesPageStep
    }));
  }
  showLessUnitLectures(unitId: string): void {
    this.visibleLecturesByUnit.update((map) => {
      const next = { ...map };
      delete next[unitId];
      return next;
    });
  }

  getVisibleAssessmentsLimit = (unitId: string): number =>
    this.visibleAssessmentsByUnit()[unitId] ?? this.assessmentsPageStep;
  getVisibleAssessments = (unit: UnitPackageAdminItem): AssessmentAdminItem[] =>
    (unit.assessments || []).slice(0, this.getVisibleAssessmentsLimit(unit.id));
  getRemainingAssessmentsCount = (unit: UnitPackageAdminItem): number =>
    Math.max(0, (unit.assessments || []).length - this.getVisibleAssessmentsLimit(unit.id));
  getNextAssessmentsBatchCount = (unit: UnitPackageAdminItem): number =>
    Math.min(this.assessmentsPageStep, this.getRemainingAssessmentsCount(unit));
  canShowLessAssessments = (unit: UnitPackageAdminItem): boolean =>
    (unit.assessments || []).length > this.assessmentsPageStep &&
    this.getVisibleAssessmentsLimit(unit.id) > this.assessmentsPageStep;
  showMoreUnitAssessments(unitId: string): void {
    this.visibleAssessmentsByUnit.update((map) => ({
      ...map,
      [unitId]: (map[unitId] ?? this.assessmentsPageStep) + this.assessmentsPageStep
    }));
  }
  showLessUnitAssessments(unitId: string): void {
    this.visibleAssessmentsByUnit.update((map) => {
      const next = { ...map };
      delete next[unitId];
      return next;
    });
  }

  shouldShowMissingPdfWarning = (lec: LectureAdminItem): boolean => {
    const hasPdf =
      Boolean(lec.googleDrivePdfFileId?.trim()) ||
      (Array.isArray(lec.pdfMaterials) && lec.pdfMaterials.some((p) => Boolean(p.fileId?.trim())));
    return !hasPdf && !this.dismissedMissingPdfLectureIds().has(lec.id);
  };

  dismissMissingPdfWarning(lectureId: string): void {
    this.dismissedMissingPdfLectureIds.update((prev) => {
      const next = new Set(prev);
      next.add(lectureId);
      return next;
    });
  }
}
