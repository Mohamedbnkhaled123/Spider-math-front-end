import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { curriculumHasTerms } from '../../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';
import { UnitPackageAdminItem } from '../curriculum-studio.models';
import { CurriculumScope, computeUnitDiscount, emptyUnitForm } from '../curriculum-studio.mappers';
import { UnitFormValue } from '../unit-and-lecture-modals/unit-and-lecture-modals.component';
import { CurriculumLecturesStore } from './curriculum-lectures.store';

export interface CurriculumContentCallbacks {
  getUnits: () => UnitPackageAdminItem[];
  getScope: () => CurriculumScope;
  onUnitUpdated: (unit: UnitPackageAdminItem) => void;
  onUnitsReordered: (units: UnitPackageAdminItem[]) => void;
  onUnitDeleted: (unitId: string) => void;
  onUnitCreated: (unit: Partial<UnitPackageAdminItem>) => void;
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
export class CurriculumContentStore {
  private readonly http = inject(HttpClient);
  private readonly langService = inject(LangService);
  private readonly catalog = inject(AdminCurriculumCatalogService);
  readonly lectures = inject(CurriculumLecturesStore);
  private cb: CurriculumContentCallbacks | null = null;

  readonly isReorderingUnit = signal<boolean>(false);
  readonly isUnitModalOpen = signal<boolean>(false);
  readonly isEditUnitModalOpen = signal<boolean>(false);
  readonly isSavingUnit = signal<boolean>(false);
  readonly editingUnitId = signal<string>('');
  readonly unitForm = signal<UnitFormValue>(emptyUnitForm(300));
  readonly editUnitForm = signal<UnitFormValue>(emptyUnitForm(300));

  bindCallbacks(callbacks: CurriculumContentCallbacks): void {
    this.cb = callbacks;
    this.lectures.bindCallbacks({
      onUnitUpdated: callbacks.onUnitUpdated,
      onToast: callbacks.onToast,
      onConfirm: callbacks.onConfirm
    });
  }

  togglePublish(unit: UnitPackageAdminItem): void {
    const nextState = !unit.isPublished;
    this.http.patch(`/api/v1/admin/units/${unit.id}`, { is_published: nextState }).subscribe({
      next: () => {
        this.cb?.onUnitUpdated({ ...unit, isPublished: nextState });
        this.cb?.onToast({
          text: `تم ${nextState ? 'نشر' : 'إلغاء نشر'} الوحدة`,
          type: 'success'
        });
      },
      error: (err) => {
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر تحديث حالة نشر الوحدة.'
            : 'Failed to update unit publish status.');
        this.cb?.onToast({ text: msg, type: 'error' });
      }
    });
  }

  moveUnitUp(index: number): void {
    if (index <= 0 || this.isReorderingUnit()) return;
    this.reorderUnitsByIndex(index, index - 1);
  }

  moveUnitDown(index: number): void {
    const units = this.cb?.getUnits() || [];
    if (index >= units.length - 1 || this.isReorderingUnit()) return;
    this.reorderUnitsByIndex(index, index + 1);
  }

  private reorderUnitsByIndex(fromIndex: number, toIndex: number): void {
    const originalList = [...(this.cb?.getUnits() || [])];
    const currentList = [...originalList];
    const temp = currentList[fromIndex];
    const target = currentList[toIndex];
    if (!temp || !target) return;
    currentList[fromIndex] = target;
    currentList[toIndex] = temp;
    const reindexed = currentList.map((u, i) => ({ ...u, order: i + 1 }));
    this.cb?.onUnitsReordered(reindexed);

    this.isReorderingUnit.set(true);
    const payload = {
      unitIds: reindexed.map((u) => u.id),
      items: reindexed.map((u, idx) => ({ id: u.id, order_index: idx + 1, order: idx + 1 }))
    };

    this.http.put<{ success: boolean }>('/api/v1/admin/curriculum-units/reorder', payload).subscribe({
      next: () => {
        this.isReorderingUnit.set(false);
        this.cb?.onToast({
          text: this.langService.isArabic()
            ? 'تم تحديث وترتيب الوحدات بنجاح'
            : 'Units order updated successfully',
          type: 'success'
        });
      },
      error: (err) => {
        this.isReorderingUnit.set(false);
        this.cb?.onUnitsReordered(originalList);
        this.cb?.onToast({
          text:
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر حفظ ترتيب الوحدات' : 'Failed to save unit order'),
          type: 'error'
        });
      }
    });
  }

  deleteUnit(unit: UnitPackageAdminItem): void {
    this.cb?.onConfirm(
      'حذف الوحدة',
      `حذف الوحدة "${unit.titleAr}" نهائياً؟`,
      () => {
        this.http.delete(`/api/v1/admin/units/${unit.id}`).subscribe({
          next: () => {
            this.cb?.onUnitDeleted(unit.id);
            this.cb?.onToast({ text: 'تم حذف الوحدة', type: 'warning' });
          },
          error: (err) => {
            const msg =
              err?.error?.error?.message ||
              err?.error?.message ||
              (this.langService.isArabic() ? 'تعذر حذف الوحدة.' : 'Failed to delete unit.');
            this.cb?.onToast({ text: msg, type: 'error' });
          }
        });
      },
      true,
      'نعم، احذف',
      'إلغاء'
    );
  }

  hasDiscount = (unit: UnitPackageAdminItem): boolean =>
    !!(unit.isDiscounted || (unit.originalPriceEgp && unit.originalPriceEgp > unit.priceEgp));

  getDiscountPercentage(unit: UnitPackageAdminItem): number {
    if (unit.discountPercentage && unit.discountPercentage > 0) return unit.discountPercentage;
    if (unit.originalPriceEgp && unit.originalPriceEgp > unit.priceEgp) {
      return Math.round(((unit.originalPriceEgp - unit.priceEgp) / unit.originalPriceEgp) * 100);
    }
    return 0;
  }

  onDiscountToggle(isEdit: boolean): void {
    const formSignal = isEdit ? this.editUnitForm : this.unitForm;
    const cur = formSignal();
    if (!cur.isDiscounted) {
      const orig = cur.originalPriceEgp || Math.round(cur.priceEgp * 1.25) || 500;
      const pct = cur.discountPercentage || 20;
      formSignal.set({
        ...cur,
        isDiscounted: true,
        originalPriceEgp: orig,
        discountPercentage: pct,
        priceEgp: Math.round(orig * (1 - pct / 100))
      });
    } else {
      formSignal.set({ ...cur, isDiscounted: false, originalPriceEgp: null, discountPercentage: null });
    }
  }

  onOriginalPriceChange(isEdit: boolean, rawVal: any): void {
    const orig = Number(rawVal) || 0;
    const formSignal = isEdit ? this.editUnitForm : this.unitForm;
    const cur = formSignal();
    if (orig > 0 && cur.discountPercentage && cur.discountPercentage > 0) {
      formSignal.set({
        ...cur,
        originalPriceEgp: orig,
        priceEgp: Math.round(orig * (1 - cur.discountPercentage / 100))
      });
    } else if (orig > cur.priceEgp && cur.priceEgp > 0) {
      formSignal.set({
        ...cur,
        originalPriceEgp: orig,
        discountPercentage: Math.round(((orig - cur.priceEgp) / orig) * 100)
      });
    } else {
      formSignal.set({ ...cur, originalPriceEgp: orig });
    }
  }

  onDiscountPercentageChange(isEdit: boolean, rawVal: any): void {
    const pct = Math.min(99, Math.max(1, Number(rawVal) || 0));
    const formSignal = isEdit ? this.editUnitForm : this.unitForm;
    const cur = formSignal();
    formSignal.set({
      ...cur,
      discountPercentage: pct,
      priceEgp:
        cur.originalPriceEgp && cur.originalPriceEgp > 0
          ? Math.round(cur.originalPriceEgp * (1 - pct / 100))
          : cur.priceEgp
    });
  }

  onFinalPriceChange(isEdit: boolean, rawVal: any): void {
    const price = Math.max(0, Number(rawVal) || 0);
    const formSignal = isEdit ? this.editUnitForm : this.unitForm;
    const cur = formSignal();
    const pct =
      cur.originalPriceEgp && cur.originalPriceEgp > price
        ? Math.round(((cur.originalPriceEgp - price) / cur.originalPriceEgp) * 100)
        : cur.discountPercentage;
    formSignal.set({ ...cur, priceEgp: price, discountPercentage: pct });
  }

  openCreateUnitModal(): void {
    this.unitForm.set(emptyUnitForm(350));
    this.isUnitModalOpen.set(true);
  }

  openEditUnitModal(unit: UnitPackageAdminItem): void {
    const origPrice = unit.originalPriceEgp || null;
    const hasDiscount = !!(unit.isDiscounted || (origPrice && origPrice > unit.priceEgp));
    const pct =
      unit.discountPercentage ||
      (hasDiscount && origPrice && origPrice > unit.priceEgp
        ? Math.round(((origPrice - unit.priceEgp) / origPrice) * 100)
        : null);
    this.editingUnitId.set(unit.id);
    this.editUnitForm.set({
      titleAr: unit.titleAr,
      titleEn: unit.titleEn || '',
      priceEgp: unit.priceEgp || 350,
      originalPriceEgp: origPrice,
      discountPercentage: pct,
      isDiscounted: hasDiscount,
      type: unit.type || 'STUDY_UNIT'
    });
    this.isEditUnitModalOpen.set(true);
  }

  saveUnitPackage(): void {
    if (this.isSavingUnit() || !this.cb) return;
    const form = this.unitForm();
    if (!form.titleAr.trim()) {
      this.cb.onToast({ text: 'أدخل عنوان الوحدة', type: 'error' });
      return;
    }
    const scope = this.cb.getScope();
    const titleEn = form.titleEn?.trim() || form.titleAr.trim();
    const cleanSlug =
      titleEn
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'unit';
    const { isDiscountActive, originalPrice, discountPct } = computeUnitDiscount(form);
    const hasTerms = curriculumHasTerms(
      scope.curriculum,
      scope.gradeLevel,
      this.catalog.curriculaTracks()
    );
    const resolvedTerm = hasTerms ? scope.term : null;

    const payload = {
      title_ar: form.titleAr.trim(),
      title_en: titleEn,
      slug: `${cleanSlug}-${Date.now().toString(36)}`,
      curriculum: scope.curriculum,
      grade_level: scope.gradeLevel,
      academic_term: resolvedTerm,
      package_type: form.type,
      price_egp: form.priceEgp,
      original_price_egp: originalPrice,
      discount_percentage: discountPct,
      is_discounted: isDiscountActive,
      is_published: true
    };

    this.isSavingUnit.set(true);
    this.http.post<{ success: boolean; data: any }>('/api/v1/admin/units', payload).subscribe({
      next: (res) => {
        this.isSavingUnit.set(false);
        const c = res?.data;
        this.cb?.onUnitCreated({
          id: c?._id || c?.id,
          order: c?.order_index ?? (this.cb?.getUnits().length || 0) + 1,
          titleAr: c?.title_ar || form.titleAr.trim(),
          titleEn: c?.title_en || titleEn,
          curriculum: c?.curriculum || scope.curriculum,
          gradeLevel: c?.grade_level || scope.gradeLevel,
          term: hasTerms ? (c?.academic_term ?? resolvedTerm) : null,
          type: c?.package_type || form.type,
          isPublished: c?.is_published ?? true,
          priceEgp: c?.price_egp ?? form.priceEgp,
          originalPriceEgp: c?.original_price_egp ?? originalPrice,
          discountPercentage: c?.discount_percentage ?? discountPct,
          isDiscounted: c?.is_discounted ?? isDiscountActive,
          lectures: [],
          assessments: []
        });
        this.isUnitModalOpen.set(false);
        this.cb?.onToast({ text: 'تم إنشاء الوحدة', type: 'success' });
      },
      error: (err) => {
        this.isSavingUnit.set(false);
        this.cb?.onToast({
          text: err?.error?.error?.message || err?.error?.message || 'تعذر الإنشاء. راجع البيانات.',
          type: 'error'
        });
      }
    });
  }

  saveEditedUnit(): void {
    if (this.isSavingUnit() || !this.cb) return;
    const unitId = this.editingUnitId();
    const form = this.editUnitForm();
    if (!unitId || !form.titleAr.trim()) {
      this.cb.onToast({ text: 'أدخل عنوان الوحدة', type: 'error' });
      return;
    }
    const { isDiscountActive, originalPrice, discountPct } = computeUnitDiscount(form);
    const payload = {
      title_ar: form.titleAr.trim(),
      title_en: form.titleEn?.trim() || form.titleAr.trim(),
      package_type: form.type,
      price_egp: form.priceEgp,
      original_price_egp: originalPrice,
      discount_percentage: discountPct,
      is_discounted: isDiscountActive
    };

    this.isSavingUnit.set(true);
    this.http.patch<{ success: boolean; data: any }>(`/api/v1/admin/units/${unitId}`, payload).subscribe({
      next: (res) => {
        this.isSavingUnit.set(false);
        const u = res?.data;
        const target = this.cb?.getUnits().find((item) => item.id === unitId);
        if (target) {
          this.cb?.onUnitUpdated({
            ...target,
            titleAr: u?.title_ar || form.titleAr.trim(),
            titleEn: u?.title_en || form.titleEn?.trim() || target.titleEn,
            priceEgp: u?.price_egp ?? form.priceEgp,
            originalPriceEgp: u?.original_price_egp !== undefined ? u.original_price_egp : originalPrice,
            discountPercentage: u?.discount_percentage !== undefined ? u.discount_percentage : discountPct,
            isDiscounted: u?.is_discounted !== undefined ? u.is_discounted : isDiscountActive,
            type: u?.package_type || form.type
          });
        }
        this.isEditUnitModalOpen.set(false);
        this.cb?.onToast({ text: 'تم تحديث الوحدة', type: 'success' });
      },
      error: (err) => {
        this.isSavingUnit.set(false);
        this.cb?.onToast({
          text: err?.error?.error?.message || err?.error?.message || 'تعذر تحديث الوحدة.',
          type: 'error'
        });
      }
    });
  }
}
