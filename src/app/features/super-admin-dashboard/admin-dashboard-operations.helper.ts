import { WritableSignal } from '@angular/core';
import { Subscription } from 'rxjs';
import { SwrCacheService } from '../../core/services/swr-cache.service';
import { PublicDiscoveryService } from '../../core/services/public-discovery.service';
import { AcademicTermCode, CurriculumCode } from '../../core/constants/curriculum-tree.constant';
import { ICurriculumTrack } from '@core/models';
import { AdminDashboardDataService } from './services/admin-dashboard-data.service';
import {
  mergeSavedAssessmentIntoUnits,
  resolveDefaultGradeForCurriculum
} from './admin-shell-navigation.helper';
import { extractAdminErrorMessage } from './admin-dashboard-state.helper';
import {
  AssessmentAdminItem,
  CmsConfigAdminItem,
  LeadAdminItem,
  PendingDeviceRequest,
  PendingEssayGrading,
  StudentAdminSummary,
  UnitPackageAdminItem
} from './super-admin-dashboard.models';

export interface AdminUnitsLoadContext {
  curriculum: CurriculumCode;
  grade: string;
  term: AcademicTermCode;
  unitsKey: string;
  generation: number;
  getCurrentGeneration: () => number;
  unitsList: WritableSignal<UnitPackageAdminItem[]>;
  swrCache: SwrCacheService;
  dataService: AdminDashboardDataService;
  registerContentSub: (sub: Subscription) => void;
}

export function loadAdminActiveGradesFlow(params: {
  dataService: AdminDashboardDataService;
  swrCache: SwrCacheService;
  activeGrades: WritableSignal<string[]>;
  selectedCurriculum: WritableSignal<CurriculumCode>;
  selectedGrade: WritableSignal<string>;
  tracks: () => readonly ICurriculumTrack[];
  savedGrade?: string;
  hasUserSelectedGrade: () => boolean;
  onGradeResolved: () => void;
}): void {
  params.dataService.fetchActiveGrades().subscribe((active) => {
    if (active.length === 0) return;
    params.activeGrades.set(active);
    params.swrCache.set('admin_active_grades', active);
    if (!params.savedGrade && !params.hasUserSelectedGrade()) {
      const matched = resolveDefaultGradeForCurriculum(
        params.selectedCurriculum(),
        params.tracks(),
        active
      );
      params.selectedGrade.set(matched);
      params.onGradeResolved();
    }
  });
}

export function loadAdminAtlasDataFlow(params: {
  dataService: AdminDashboardDataService;
  swrCache: SwrCacheService;
  isLoading: WritableSignal<boolean>;
  studentsList: WritableSignal<StudentAdminSummary[]>;
  pendingDevices: WritableSignal<PendingDeviceRequest[]>;
  pendingGrading: WritableSignal<PendingEssayGrading[]>;
}): void {
  if (params.studentsList().length === 0) {
    params.isLoading.set(true);
  }

  params.dataService.fetchStudents().subscribe((mapped) => {
    if (mapped) {
      params.studentsList.set(mapped);
      params.swrCache.set('admin_students_list', mapped);
    }
    params.isLoading.set(false);
  });

  params.dataService.fetchPendingDevices().subscribe((mappedDevices) => {
    if (mappedDevices) {
      params.pendingDevices.set(mappedDevices);
      params.swrCache.set('admin_pending_devices', mappedDevices);
    }
  });

  params.dataService.fetchPendingGradingQueue().subscribe((mappedSubmissions) => {
    params.pendingGrading.set(mappedSubmissions);
    params.swrCache.set('admin_pending_grading', mappedSubmissions);
  });
}

export function loadAdminUnitsFlow(ctx: AdminUnitsLoadContext): Subscription | null {
  if (!ctx.grade) {
    ctx.unitsList.set([]);
    return null;
  }
  const cached = ctx.swrCache.get<UnitPackageAdminItem[]>(ctx.unitsKey);
  if (cached && cached.length > 0) {
    ctx.unitsList.set(cached);
  }

  return ctx.dataService
    .fetchUnits(ctx.curriculum, ctx.grade, ctx.term, ctx.unitsList(), cached)
    .subscribe((mapped) => {
      if (ctx.generation !== ctx.getCurrentGeneration()) return;
      ctx.unitsList.set(mapped);
      if (mapped.length === 0) return;

      ctx.swrCache.set(ctx.unitsKey, mapped);
      mapped.forEach((unit) => {
        const sub = ctx.dataService.fetchUnitCurriculumContents(unit.id).subscribe((hydrated) => {
          if (ctx.generation !== ctx.getCurrentGeneration() || !hydrated) return;
          ctx.unitsList.update((curr) =>
            curr.map((item) =>
              item.id === unit.id
                ? { ...item, lectures: hydrated.lectures, assessments: hydrated.assessments }
                : item
            )
          );
          ctx.swrCache.set(ctx.unitsKey, ctx.unitsList());
        });
        ctx.registerContentSub(sub);
      });
    });
}

export function executeAdminDeviceDecision(params: {
  action: 'approve' | 'reject';
  dev: PendingDeviceRequest;
  alreadyHandled: boolean;
  dataService: AdminDashboardDataService;
  pendingDevices: WritableSignal<PendingDeviceRequest[]>;
  onRefreshAtlas: () => void;
  triggerToast: (text: string, type: 'success' | 'warning' | 'error') => void;
}): void {
  if (params.alreadyHandled) {
    params.pendingDevices.update((list) => list.filter((d) => d.id !== params.dev.id));
    params.onRefreshAtlas();
    return;
  }

  const request$ =
    params.action === 'approve'
      ? params.dataService.approveDevice(params.dev.id)
      : params.dataService.rejectDevice(params.dev.id);

  request$.subscribe({
    next: () => {
      params.pendingDevices.update((list) => list.filter((d) => d.id !== params.dev.id));
      params.onRefreshAtlas();
      params.triggerToast(
        params.action === 'approve'
          ? `تم اعتماد جهاز الطالب ${params.dev.studentName}`
          : `تم رفض جهاز الطالب ${params.dev.studentName}`,
        params.action === 'approve' ? 'success' : 'warning'
      );
    },
    error: (err) => {
      const fallback =
        params.action === 'approve'
          ? 'تعذر اعتماد جهاز الطالب. يرجى المحاولة مرة أخرى.'
          : 'تعذر رفض جهاز الطالب. يرجى المحاولة مرة أخرى.';
      params.triggerToast(extractAdminErrorMessage(err, fallback), 'error');
    }
  });
}

export function applyUnitMutationAndCache(
  unitsList: WritableSignal<UnitPackageAdminItem[]>,
  swrCache: SwrCacheService,
  unitsCacheKey: string,
  updater: (curr: UnitPackageAdminItem[]) => UnitPackageAdminItem[]
): void {
  unitsList.update((curr) => {
    const next = updater(curr);
    swrCache.set(unitsCacheKey, next);
    return next;
  });
}

export function applyAssessmentSavedMutation(
  unitsList: WritableSignal<UnitPackageAdminItem[]>,
  swrCache: SwrCacheService,
  unitsCacheKey: string,
  asm: AssessmentAdminItem
): void {
  applyUnitMutationAndCache(unitsList, swrCache, unitsCacheKey, (curr) =>
    mergeSavedAssessmentIntoUnits(curr, asm)
  );
}

export function applyLeadStatusMutation(
  leadsList: WritableSignal<LeadAdminItem[]>,
  swrCache: SwrCacheService,
  update: { leadId: string; status: 'NEW' | 'CONTACTED' | 'REGISTERED' }
): void {
  leadsList.update((list) =>
    list.map((l) => (l.id === update.leadId ? { ...l, status: update.status } : l))
  );
  swrCache.set('admin_leads', leadsList());
}

export function syncCmsSocialProofFlag(
  cmsConfig: WritableSignal<CmsConfigAdminItem>,
  swrCache: SwrCacheService,
  discoveryService: PublicDiscoveryService,
  showPublicSocialProof: boolean
): void {
  cmsConfig.update((curr) => {
    const updated = { ...curr, showPublicSocialProof };
    swrCache.set('admin_cms_config', updated);
    return updated;
  });
  discoveryService.invalidateLandingCache();
}
