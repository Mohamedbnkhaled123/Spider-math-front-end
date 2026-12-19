import { effect } from '@angular/core';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { ScrollRestorationService } from '../../../core/services/scroll-restoration.service';
import { AdminUiTriggerService } from '../../../core/services/admin-ui-trigger.service';
import { PromotionMode, StudentAdminSummary } from './students-subscriptions-devices.models';

export type StudentsCategoryTab =
  | 'ALL'
  | 'ACTIVE_STUDENTS'
  | 'INACTIVE_STUDENTS'
  | 'ARCHIVED'
  | 'PARENTS';

export interface IStudentsReloadSnapshot {
  readonly category: StudentsCategoryTab;
  readonly curriculumFilter: string;
  readonly gulfCountryFilter?: string;
  readonly intlDivisionFilter?: string;
  readonly gradeFilter: string;
  readonly searchQuery: string;
  readonly currentPage: number;
  readonly detailsModalStudentId: string | null;
  readonly subscriptionsModalStudentId: string | null;
  readonly activationUnitId: string;
  readonly activationScope: 'FULL' | 'ASSESSMENTS_ONLY';
  readonly devicesModalStudentId: string | null;
  readonly xpModalStudentId: string | null;
  readonly xpDefaultAmount: number;
  readonly isPromotionModalOpen: boolean;
  readonly promotionMode: PromotionMode;
}

export interface IStudentsReloadHost {
  readonly sanitizedStudents: () => StudentAdminSummary[];
  readonly activeCategory: { (): StudentsCategoryTab; set: (v: StudentsCategoryTab) => void };
  readonly selectedCurriculumFilter: { (): string; set: (v: string) => void };
  readonly selectedGulfCountryFilter: { (): string; set: (v: string) => void };
  readonly selectedIntlDivisionFilter: { (): string; set: (v: string) => void };
  readonly selectedGradeFilter: { (): string; set: (v: string) => void };
  readonly searchQuery: { (): string; set: (v: string) => void };
  readonly currentPage: { (): number; set: (v: number) => void };
  readonly selectedStudentDetailsId: { (): string | null; set: (v: string | null) => void };
  readonly isSubscriptionsModalOpen: () => boolean;
  readonly studentForSubscriptions: () => StudentAdminSummary | null;
  readonly activationUnitId: { (): string; set: (v: string) => void };
  readonly activationScope: { (): 'FULL' | 'ASSESSMENTS_ONLY'; set: (v: 'FULL' | 'ASSESSMENTS_ONLY') => void };
  readonly selectedStudentForDevices: { (): StudentAdminSummary | null; set: (v: StudentAdminSummary | null) => void };
  readonly studentForXp: { (): StudentAdminSummary | null; set: (v: StudentAdminSummary | null) => void };
  readonly xpDefaultAmount: { (): number; set: (v: number) => void };
  readonly isPromotionModalOpen: () => boolean;
  readonly promotionMode: () => PromotionMode;
  openSubscriptionsModal: (student: StudentAdminSummary) => void;
  openPromotionModal: (mode?: PromotionMode) => void;
}

const VIEW_KEY = 'admin_students_directory';

/**
 * Connects StudentsSubscriptionsDevicesComponent to UiReloadStateService so active filters,
 * curriculum/grade selections, pagination, and open non-destructive modals restore cleanly
 * across browser reloads. Never restores destructive delete dialogs.
 */
export function bindStudentsDirectoryReloadState(
  host: IStudentsReloadHost,
  reloadState: UiReloadStateService,
  scrollRestoration: ScrollRestorationService
): void {
  const saved = reloadState.readReloadViewState<IStudentsReloadSnapshot>(VIEW_KEY);
  let pendingDetailsId = saved?.detailsModalStudentId ?? null;
  let pendingSubsId = saved?.subscriptionsModalStudentId ?? null;
  let pendingDevicesId = saved?.devicesModalStudentId ?? null;
  let pendingXpId = saved?.xpModalStudentId ?? null;
  let initialized = false;

  if (saved) {
    if (saved.category) host.activeCategory.set(saved.category);
    if (typeof saved.curriculumFilter === 'string') {
      host.selectedCurriculumFilter.set(saved.curriculumFilter);
    }
    if (typeof saved.gulfCountryFilter === 'string') {
      host.selectedGulfCountryFilter.set(saved.gulfCountryFilter);
    }
    if (typeof saved.intlDivisionFilter === 'string') {
      host.selectedIntlDivisionFilter.set(saved.intlDivisionFilter);
    }
    if (typeof saved.gradeFilter === 'string') {
      host.selectedGradeFilter.set(saved.gradeFilter);
    }
    if (typeof saved.searchQuery === 'string') host.searchQuery.set(saved.searchQuery);
    if (typeof saved.currentPage === 'number' && saved.currentPage >= 1) {
      host.currentPage.set(saved.currentPage);
    }
    if (saved.activationScope === 'FULL' || saved.activationScope === 'ASSESSMENTS_ONLY') {
      host.activationScope.set(saved.activationScope);
    }
    if (typeof saved.xpDefaultAmount === 'number') {
      host.xpDefaultAmount.set(saved.xpDefaultAmount);
    }
    if (saved.isPromotionModalOpen) {
      host.openPromotionModal(saved.promotionMode || 'GRADE');
      scrollRestoration.notifyDynamicViewRestored();
    }
  }
  initialized = true;

  effect(() => {
    const category = host.activeCategory();
    const curriculumFilter = host.selectedCurriculumFilter();
    const gulfCountryFilter = host.selectedGulfCountryFilter();
    const intlDivisionFilter = host.selectedIntlDivisionFilter();
    const gradeFilter = host.selectedGradeFilter();
    const searchQuery = host.searchQuery();
    const currentPage = host.currentPage();
    const detailsStudentId = host.selectedStudentDetailsId();
    const subsOpen = host.isSubscriptionsModalOpen();
    const subsStudentId = subsOpen ? (host.studentForSubscriptions()?.id ?? null) : null;
    const activationUnitId = host.activationUnitId();
    const activationScope = host.activationScope();
    const devicesStudentId = host.selectedStudentForDevices()?.id ?? null;
    const xpStudentId = host.studentForXp()?.id ?? null;
    const xpDefaultAmount = host.xpDefaultAmount();
    const promoOpen = host.isPromotionModalOpen();
    const promoMode = host.promotionMode();

    if (!initialized) return;

    reloadState.saveViewState<IStudentsReloadSnapshot>(VIEW_KEY, {
      category,
      curriculumFilter,
      gulfCountryFilter,
      intlDivisionFilter,
      gradeFilter,
      searchQuery,
      currentPage,
      detailsModalStudentId: detailsStudentId ?? pendingDetailsId,
      subscriptionsModalStudentId: subsStudentId ?? pendingSubsId,
      activationUnitId,
      activationScope,
      devicesModalStudentId: devicesStudentId ?? pendingDevicesId,
      xpModalStudentId: xpStudentId ?? pendingXpId,
      xpDefaultAmount,
      isPromotionModalOpen: promoOpen,
      promotionMode: promoMode
    });
  });

  effect(() => {
    const list = host.sanitizedStudents();
    if (!list.length) return;

    if (pendingDetailsId) {
      const target = list.find((s) => s.id === pendingDetailsId);
      if (target) {
        pendingDetailsId = null;
        host.selectedStudentDetailsId.set(target.id);
        scrollRestoration.notifyDynamicViewRestored();
      }
    }

    if (pendingSubsId) {
      const target = list.find((s) => s.id === pendingSubsId);
      if (target) {
        pendingSubsId = null;
        host.openSubscriptionsModal(target);
        if (saved?.activationUnitId) {
          host.activationUnitId.set(saved.activationUnitId);
        }
        scrollRestoration.notifyDynamicViewRestored();
      }
    }

    if (pendingDevicesId) {
      const target = list.find((s) => s.id === pendingDevicesId);
      if (target) {
        pendingDevicesId = null;
        host.selectedStudentForDevices.set(target);
        scrollRestoration.notifyDynamicViewRestored();
      }
    }

    if (pendingXpId) {
      const target = list.find((s) => s.id === pendingXpId);
      if (target) {
        pendingXpId = null;
        host.studentForXp.set(target);
        scrollRestoration.notifyDynamicViewRestored();
      }
    }
  });
}

/**
 * Reacts to notification deep-links routed to the Students tab:
 * - Device approval alerts scroll smoothly to the pending device approval queue.
 * - Student alerts reset hiding filters, search by HA code, and open the student's details modal.
 */
export function bindStudentsNotificationFocus(
  host: IStudentsReloadHost,
  adminUiTrigger: AdminUiTriggerService
): void {
  effect(() => {
    const req = adminUiTrigger.pendingStudentFocus();
    if (!req) return;

    if (req.focusDevices) {
      adminUiTrigger.consumeStudentFocus();
      if (req.studentCode) {
        host.activeCategory.set('ALL');
        host.selectedCurriculumFilter.set('ALL');
        host.selectedGulfCountryFilter.set('ALL');
        host.selectedIntlDivisionFilter.set('ALL');
        host.selectedGradeFilter.set('ALL');
        host.currentPage.set(1);
        host.searchQuery.set(req.studentCode);
      }
      if (typeof document !== 'undefined') {
        setTimeout(() => {
          const queueEl = document.querySelector('[data-testid="device-approval-queue"]');
          if (queueEl) {
            queueEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 120);
      }
      return;
    }

    if (!req.studentCode) {
      adminUiTrigger.consumeStudentFocus();
      return;
    }

    const list = host.sanitizedStudents();
    if (!list.length) return;

    adminUiTrigger.consumeStudentFocus();
    const codeUpper = req.studentCode.toUpperCase();
    host.activeCategory.set('ALL');
    host.selectedCurriculumFilter.set('ALL');
    host.selectedGulfCountryFilter.set('ALL');
    host.selectedIntlDivisionFilter.set('ALL');
    host.selectedGradeFilter.set('ALL');
    host.currentPage.set(1);
    host.searchQuery.set(req.studentCode);

    const match = list.find((s) => (s.haCode || '').trim().toUpperCase() === codeUpper);
    if (match) {
      host.selectedStudentDetailsId.set(match.id);
    }
  });
}
