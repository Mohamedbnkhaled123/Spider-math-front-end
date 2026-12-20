import { WritableSignal } from '@angular/core';
import { SwrCacheService } from '../../core/services/swr-cache.service';
import {
  CmsConfigAdminItem,
  LeadAdminItem,
  PendingDeviceRequest,
  PendingEssayGrading,
  StudentAdminSummary,
  UnitPackageAdminItem
} from './super-admin-dashboard.models';

export interface AdminShellHydrationTargets {
  activeGrades: WritableSignal<string[]>;
  studentsList: WritableSignal<StudentAdminSummary[]>;
  pendingDevices: WritableSignal<PendingDeviceRequest[]>;
  pendingGrading: WritableSignal<PendingEssayGrading[]>;
  leadsList: WritableSignal<LeadAdminItem[]>;
  cmsConfig: WritableSignal<CmsConfigAdminItem>;
  unitsList: WritableSignal<UnitPackageAdminItem[]>;
}

/**
 * Hydrates Super Admin dashboard signals synchronously from SWR localStorage cache on init.
 */
export function hydrateAdminDashboardFromSwr(
  swrCache: SwrCacheService,
  unitsCacheKey: string,
  targets: AdminShellHydrationTargets
): void {
  const cachedActiveGrades = swrCache.get<string[]>('admin_active_grades');
  if (cachedActiveGrades && cachedActiveGrades.length > 0) {
    targets.activeGrades.set(cachedActiveGrades);
  }

  const cachedStudents = swrCache.get<StudentAdminSummary[]>('admin_students_list');
  if (cachedStudents && cachedStudents.length > 0) {
    targets.studentsList.set(cachedStudents);
  }

  const cachedDevices = swrCache.get<PendingDeviceRequest[]>('admin_pending_devices');
  if (cachedDevices) {
    targets.pendingDevices.set(cachedDevices);
  }

  const cachedGrading = swrCache.get<PendingEssayGrading[]>('admin_pending_grading');
  if (cachedGrading) {
    targets.pendingGrading.set(cachedGrading);
  }

  const cachedLeads = swrCache.get<LeadAdminItem[]>('admin_leads_list');
  if (cachedLeads && cachedLeads.length > 0) {
    targets.leadsList.set(cachedLeads);
  }

  const cachedCms = swrCache.get<CmsConfigAdminItem>('admin_cms_config');
  if (cachedCms) {
    targets.cmsConfig.set(cachedCms);
  }

  const cachedUnits = swrCache.get<UnitPackageAdminItem[]>(unitsCacheKey);
  if (cachedUnits && cachedUnits.length > 0) {
    targets.unitsList.set(cachedUnits);
  }
}

export function extractAdminErrorMessage(err: any, fallback: string): string {
  return err?.error?.error?.message || err?.error?.message || fallback;
}
