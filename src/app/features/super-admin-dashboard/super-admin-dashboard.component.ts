import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  inject,
  OnInit,
  DestroyRef,
  PLATFORM_ID
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { AuthService } from '../../core/auth/auth.service';
import { LangService } from '../../core/seo-theme-i18n/lang.service';
import { SwrCacheService } from '../../core/services/swr-cache.service';
import { PublicDiscoveryService } from '../../core/services/public-discovery.service';
import { NotificationsService } from '../../core/services/notifications.service';
import { ViewTransitionService } from '../../core/services/view-transition.service';
import { AdminUiTriggerService } from '../../core/services/admin-ui-trigger.service';
import {
  CurriculumCode,
  AcademicTermCode
} from '../../core/constants/curriculum-tree.constant';
import { AdminCurriculumCatalogService } from './shared/admin-curriculum-catalog.service';

import { AdminAnalyticsShellComponent } from './admin-analytics-shell/admin-analytics-shell.component';
import { CurriculumStudioComponent } from './curriculum-studio/curriculum-studio.component';
import { AssessmentStudioComponent } from './assessment-studio/assessment-studio.component';
import { InteractiveGradingStudioComponent } from './interactive-grading-studio/interactive-grading-studio.component';
import { StudentsSubscriptionsDevicesComponent } from './students-subscriptions-devices/students-subscriptions-devices.component';
import { LeadsAndLandingCmsComponent } from './leads-and-landing-cms/leads-and-landing-cms.component';
import { AdminConfirmDialogComponent } from './shared/admin-confirm-dialog/admin-confirm-dialog.component';
import { AdminDesktopHeaderComponent } from './components/admin-desktop-header/admin-desktop-header.component';
import { AdminAnalyticsOverviewComponent } from './components/admin-analytics-overview/admin-analytics-overview.component';
import { AdminSecuritySettingsModalComponent } from './components/admin-security-settings-modal/admin-security-settings-modal.component';
import {
  AdminDashboardDataService,
  DEFAULT_ADMIN_CMS_CONFIG
} from './services/admin-dashboard-data.service';
import {
  VALID_ADMIN_TABS,
  dispatchAdminQueryFocus,
  downloadAdminBackupFile,
  mapAdminBatchedNotifications,
  mergeSavedAssessmentIntoUnits,
  persistAdminStorageKey,
  readPersistedAdminPrefs,
  resolveAdminNotificationTarget,
  resolveDefaultGradeForCurriculum
} from './admin-shell-navigation.helper';

import {
  AdminTab,
  AnalyticsSnapshot,
  BatchedNotificationItem,
  CmsConfigAdminItem,
  LeadAdminItem,
  PendingDeviceRequest,
  PendingEssayGrading,
  StudentAdminSummary,
  UnitPackageAdminItem,
  AssessmentAdminItem
} from './super-admin-dashboard.models';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14: Super Admin Studio Coordinator Shell
 */
@Component({
  selector: 'app-super-admin-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    AdminAnalyticsShellComponent,
    AdminDesktopHeaderComponent,
    AdminAnalyticsOverviewComponent,
    AdminSecuritySettingsModalComponent,
    AdminConfirmDialogComponent,
    CurriculumStudioComponent,
    AssessmentStudioComponent,
    InteractiveGradingStudioComponent,
    StudentsSubscriptionsDevicesComponent,
    LeadsAndLandingCmsComponent
  ],
  templateUrl: './super-admin-dashboard.component.html',
  styleUrl: './super-admin-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SuperAdminDashboardComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly dataService = inject(AdminDashboardDataService);
  private readonly curriculumCatalog = inject(AdminCurriculumCatalogService);
  private readonly swrCache = inject(SwrCacheService);
  private readonly discoveryService = inject(PublicDiscoveryService);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  readonly notificationsService = inject(NotificationsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewTransition = inject(ViewTransitionService);
  private readonly adminUiTrigger = inject(AdminUiTriggerService);

  // Active navigation tab (defaults directly to assessments per teacher workflow)
  readonly activeTab = signal<AdminTab>('assessments');
  readonly isSidebarCollapsed = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly toastMessage = signal<{ text: string; type: 'success' | 'warning' | 'error' } | null>(null);

  // Maintenance & Flyout States
  private toastTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private unitsFetchSub: Subscription | null = null;
  private unitContentSubs: Subscription[] = [];
  private unitsLoadGeneration = 0;
  private hasUserSelectedGrade = false;
  readonly isExportingBackup = signal<boolean>(false);
  readonly isPurgingHomework = signal<boolean>(false);
  readonly showPurgeConfirmModal = signal<boolean>(false);
  readonly isDesktopToolsOpen = signal<boolean>(false);
  readonly isDesktopNotificationsOpen = signal<boolean>(false);
  readonly isSecuritySettingsModalOpen = signal<boolean>(false);

  // Curriculum State
  readonly selectedCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly selectedGrade = signal<string>('');
  readonly selectedTerm = signal<AcademicTermCode>('TERM_1');
  readonly activeGrades = signal<string[]>([]);
  readonly unitsList = signal<UnitPackageAdminItem[]>([]);

  // Grading, Students, Devices, Leads & CMS State
  readonly pendingGrading = signal<PendingEssayGrading[]>([]);
  readonly studentsList = signal<StudentAdminSummary[]>([]);
  readonly pendingDevices = signal<PendingDeviceRequest[]>([]);
  readonly leadsList = signal<LeadAdminItem[]>([]);
  readonly cmsConfig = signal<CmsConfigAdminItem>({ ...DEFAULT_ADMIN_CMS_CONFIG });

  // Batched Notifications Center
  readonly batchedNotifications = computed<BatchedNotificationItem[]>(() =>
    mapAdminBatchedNotifications(this.notificationsService.notifications(), this.langService.isArabic())
  );

  // Dynamic Analytics KPI Snapshot
  readonly analyticsSnapshot = computed<AnalyticsSnapshot>(() => ({
    registeredStudents: this.studentsList().filter((s) => s.role !== 'PARENT' && !s.isArchived).length,
    activeSubscriptions: this.studentsList().filter(
      (s) => s.role !== 'PARENT' && !s.isArchived && s.hasActiveSubscription
    ).length,
    pendingGradingCount: this.pendingGrading().filter((g) => g.status === 'PENDING').length,
    pendingDevicesCount: this.pendingDevices().length,
    newLeadsCount: this.leadsList().length
  }));

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      if (this.toastTimeoutId !== null) { clearTimeout(this.toastTimeoutId); this.toastTimeoutId = null; }
      this.unitsFetchSub?.unsubscribe();
      this.unitContentSubs.forEach((s) => s.unsubscribe());
      this.unitContentSubs = [];
    });

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const prefs = readPersistedAdminPrefs();
    if (prefs.tab) this.activeTab.set(prefs.tab);
    if (prefs.curriculum) this.selectedCurriculum.set(prefs.curriculum);
    if (prefs.grade) this.selectedGrade.set(prefs.grade);
    if (prefs.term) this.selectedTerm.set(prefs.term);

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const tabParam = params.get('tab') as AdminTab | null;
        if (tabParam && VALID_ADMIN_TABS.includes(tabParam)) {
          this.activeTab.set(tabParam);
          dispatchAdminQueryFocus(this.adminUiTrigger, tabParam, params.get('student'));
        }
      });

    this.hydrateFromSwrCache();
    this.curriculumCatalog.loadTracksMetadata().subscribe();
    this.fetchActiveGrades(prefs.grade);
    this.fetchRealAtlasData();
    this.fetchCurriculumUnits();
    this.fetchLeads();
    this.fetchCmsConfig();
    this.notificationsService.fetchNotifications();
  }

  private hydrateFromSwrCache(): void {
    const cachedActiveGrades = this.swrCache.get<string[]>('admin_active_grades');
    if (cachedActiveGrades && cachedActiveGrades.length > 0) this.activeGrades.set(cachedActiveGrades);

    const cachedStudents = this.swrCache.get<StudentAdminSummary[]>('admin_students_list');
    if (cachedStudents && cachedStudents.length > 0) this.studentsList.set(cachedStudents);

    const cachedDevices = this.swrCache.get<PendingDeviceRequest[]>('admin_pending_devices');
    if (cachedDevices) this.pendingDevices.set(cachedDevices);

    const cachedGrading = this.swrCache.get<PendingEssayGrading[]>('admin_pending_grading');
    if (cachedGrading) this.pendingGrading.set(cachedGrading);

    const cachedLeads = this.swrCache.get<LeadAdminItem[]>('admin_leads_list');
    if (cachedLeads && cachedLeads.length > 0) this.leadsList.set(cachedLeads);

    const cachedCms = this.swrCache.get<CmsConfigAdminItem>('admin_cms_config');
    if (cachedCms) this.cmsConfig.set(cachedCms);

    const cachedUnits = this.swrCache.get<UnitPackageAdminItem[]>(this.currentUnitsCacheKey());
    if (cachedUnits && cachedUnits.length > 0) this.unitsList.set(cachedUnits);
  }

  private currentUnitsCacheKey(): string {
    return `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
  }

  fetchActiveGrades(savedGrade?: string): void {
    this.dataService.fetchActiveGrades().subscribe((active) => {
      if (active.length === 0) return;
      this.activeGrades.set(active);
      this.swrCache.set('admin_active_grades', active);
      if (!savedGrade && !this.hasUserSelectedGrade) {
        const curr = this.selectedCurriculum();
        const matchedActive = resolveDefaultGradeForCurriculum(curr, this.curriculumCatalog.curriculaTracks(), active);
        this.selectedGrade.set(matchedActive);
        this.fetchCurriculumUnits();
      }
    });
  }

  fetchRealAtlasData(): void {
    if (this.studentsList().length === 0) {
      this.isLoading.set(true);
    }

    this.dataService.fetchStudents().subscribe((mapped) => {
      if (mapped) {
        this.studentsList.set(mapped);
        this.swrCache.set('admin_students_list', mapped);
      }
      this.isLoading.set(false);
    });

    this.dataService.fetchPendingDevices().subscribe((mappedDevices) => {
      if (mappedDevices) {
        this.pendingDevices.set(mappedDevices);
        this.swrCache.set('admin_pending_devices', mappedDevices);
      }
    });

    this.refreshPendingGradingQueue();
  }

  refreshPendingGradingQueue(): void {
    this.dataService.fetchPendingGradingQueue().subscribe((mappedSubmissions) => {
      this.pendingGrading.set(mappedSubmissions);
      this.swrCache.set('admin_pending_grading', mappedSubmissions);
    });
  }

  fetchCurriculumUnits(): void {
    if (!this.selectedGrade()) return;
    this.unitsFetchSub?.unsubscribe();
    this.unitContentSubs.forEach((s) => s.unsubscribe());
    this.unitContentSubs = [];
    const generation = ++this.unitsLoadGeneration;
    const unitsKey = this.currentUnitsCacheKey();
    const cached = this.swrCache.get<UnitPackageAdminItem[]>(unitsKey);
    if (cached && cached.length > 0) this.unitsList.set(cached);

    this.unitsFetchSub = this.dataService
      .fetchUnits(this.selectedCurriculum(), this.selectedGrade(), this.selectedTerm(), this.unitsList(), cached)
      .subscribe((mapped) => {
        if (generation !== this.unitsLoadGeneration) return;
        this.unitsList.set(mapped);
        if (mapped.length > 0) {
          this.swrCache.set(unitsKey, mapped);
          mapped.forEach((unit) => {
            const sub = this.dataService.fetchUnitCurriculumContents(unit.id).subscribe((hydrated) => {
              if (generation !== this.unitsLoadGeneration || !hydrated) return;
              this.unitsList.update((curr) =>
                curr.map((item) =>
                  item.id === unit.id ? { ...item, lectures: hydrated.lectures, assessments: hydrated.assessments } : item
                )
              );
              this.swrCache.set(unitsKey, this.unitsList());
            });
            this.unitContentSubs.push(sub);
          });
        }
      });
  }

  fetchLeads(): void {
    this.dataService.fetchLeads().subscribe((mapped) => {
      this.leadsList.set(mapped);
      if (mapped.length > 0) {
        this.swrCache.set('admin_leads_list', mapped);
      }
    });
  }

  fetchCmsConfig(): void {
    this.dataService.fetchCmsConfig(this.cmsConfig()).subscribe((normalized) => {
      if (!normalized) return;
      this.cmsConfig.set(normalized);
      this.swrCache.set('admin_cms_config', normalized);
    });
  }

  // Navigation & Feedback
  setTab(tab: AdminTab): void {
    this.viewTransition.run(() => {
      this.activeTab.set(tab);
      if (isPlatformBrowser(this.platformId)) {
        persistAdminStorageKey('spider_admin_active_tab', tab);
        try {
          window.scrollTo({ top: 0, behavior: 'instant' });
        } catch {}
      }
    });
  }

  triggerToast(text: string, type: 'success' | 'warning' | 'error' = 'success'): void {
    if (this.toastTimeoutId !== null) {
      clearTimeout(this.toastTimeoutId);
    }
    this.toastMessage.set({ text, type });
    this.toastTimeoutId = setTimeout(() => {
      this.toastMessage.set(null);
      this.toastTimeoutId = null;
    }, 4000);
  }

  // Maintenance Actions
  exportPlatformBackup(): void {
    this.isExportingBackup.set(true);
    this.dataService.exportPlatformBackup().subscribe({
      next: (data) => {
        this.isExportingBackup.set(false);
        downloadAdminBackupFile(data);
        this.triggerToast('تم تصدير النسخة الاحتياطية', 'success');
      },
      error: () => {
        this.isExportingBackup.set(false);
        this.triggerToast('تعذر التحميل. أعد المحاولة.', 'error');
      }
    });
  }

  purgeFinishedTermHomework(): void {
    this.isPurgingHomework.set(true);
    this.dataService.purgeFinishedTermHomework().subscribe({
      next: () => {
        this.isPurgingHomework.set(false);
        this.showPurgeConfirmModal.set(false);
        this.triggerToast('تم تفريغ صور الواجبات', 'success');
      },
      error: (err) => {
        this.isPurgingHomework.set(false);
        this.showPurgeConfirmModal.set(false);
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          'تعذر تفريغ صور الواجبات. يرجى المحاولة لاحقاً.';
        this.triggerToast(msg, 'error');
      }
    });
  }

  // Desktop Header Flyout Controls
  toggleDesktopTools(): void {
    this.viewTransition.run(() => {
      this.isDesktopToolsOpen.update((open) => !open);
      if (this.isDesktopToolsOpen()) {
        this.isDesktopNotificationsOpen.set(false);
      }
    });
  }

  toggleDesktopNotifications(): void {
    this.viewTransition.run(() => {
      this.isDesktopNotificationsOpen.update((open) => !open);
      if (this.isDesktopNotificationsOpen()) {
        this.isDesktopToolsOpen.set(false);
        this.notificationsService.fetchNotifications();
      }
    });
  }

  closeDesktopFlyouts(): void {
    if (!this.isDesktopToolsOpen() && !this.isDesktopNotificationsOpen()) return;
    this.viewTransition.run(() => {
      this.isDesktopToolsOpen.set(false);
      this.isDesktopNotificationsOpen.set(false);
    });
  }

  openSecuritySettingsModal(): void {
    this.viewTransition.run(() => {
      this.isDesktopToolsOpen.set(false);
      this.isSecuritySettingsModalOpen.set(true);
    });
  }

  markNotificationAsRead(id: string): void {
    this.notificationsService.markAsRead(id).subscribe();
  }

  markAllNotificationsAsRead(): void {
    this.notificationsService.markAllAsRead().subscribe();
  }

  handleNotificationClick(item: BatchedNotificationItem): void {
    if (!item.isRead) {
      this.markNotificationAsRead(item.id);
    }
    this.isDesktopNotificationsOpen.set(false);
    const target = resolveAdminNotificationTarget(item);
    if (target?.type === 'tab') {
      dispatchAdminQueryFocus(this.adminUiTrigger, target.tab, target.studentCode, target.focusDevices);
      this.setTab(target.tab);
    } else if (target?.type === 'url') {
      this.router.navigateByUrl(target.url);
    }
  }

  // Child Studio Event Handlers
  onCurriculumChanged(curr: CurriculumCode): void {
    this.hasUserSelectedGrade = true;
    this.selectedCurriculum.set(curr);
    if (isPlatformBrowser(this.platformId)) {
      persistAdminStorageKey('spider_admin_selected_curriculum', curr);
    }
    const newGrade = resolveDefaultGradeForCurriculum(
      curr,
      this.curriculumCatalog.curriculaTracks(),
      this.activeGrades()
    );
    if (newGrade) {
      this.selectedGrade.set(newGrade);
      if (isPlatformBrowser(this.platformId)) {
        persistAdminStorageKey('spider_admin_selected_grade', newGrade);
      }
    }
    this.fetchCurriculumUnits();
  }

  onGradeChanged(grade: string): void {
    this.hasUserSelectedGrade = true;
    this.selectedGrade.set(grade);
    if (isPlatformBrowser(this.platformId)) {
      persistAdminStorageKey('spider_admin_selected_grade', grade);
    }
    this.fetchCurriculumUnits();
  }

  onTermChanged(term: AcademicTermCode): void {
    this.selectedTerm.set(term);
    if (isPlatformBrowser(this.platformId)) {
      persistAdminStorageKey('spider_admin_selected_term', term);
    }
    this.fetchCurriculumUnits();
  }

  onUnitUpdated(updated: UnitPackageAdminItem): void {
    const updatedList = this.unitsList().map((u) => (u.id === updated.id ? updated : u));
    this.unitsList.set(updatedList);
    this.swrCache.set(this.currentUnitsCacheKey(), updatedList);
  }

  onUnitsReordered(reordered: UnitPackageAdminItem[]): void {
    this.unitsList.set(reordered);
    this.swrCache.set(this.currentUnitsCacheKey(), reordered);
  }

  onUnitDeleted(unitId: string): void {
    const remaining = this.unitsList().filter((u) => u.id !== unitId);
    this.unitsList.set(remaining);
    this.swrCache.set(this.currentUnitsCacheKey(), remaining);
  }

  onUnitCreated(newUnit: any): void {
    const list = [...this.unitsList()];
    const order = newUnit.order ?? list.length + 1;
    const nextList = [...list, { ...newUnit, order }].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );
    this.unitsList.set(nextList);
    this.swrCache.set(this.currentUnitsCacheKey(), nextList);
  }

  onAssessmentSaved(asm: AssessmentAdminItem): void {
    this.unitsList.update((list) => {
      const updated = mergeSavedAssessmentIntoUnits(list, asm);
      this.swrCache.set(this.currentUnitsCacheKey(), updated);
      return updated;
    });
  }

  onGradingSubmitted(item: PendingEssayGrading): void {
    this.pendingGrading.update((list) => {
      const updated =
        item.status === 'PUBLISHED'
          ? list.filter((g) => g.id !== item.id)
          : list.map((g) => (g.id === item.id ? item : g));
      this.swrCache.set('admin_pending_grading', updated);
      return updated;
    });
  }

  onStudentUpdated(student: StudentAdminSummary): void {
    this.studentsList.update((list) => {
      const updated = list.map((s) => (s.id === student.id ? student : s));
      this.swrCache.set('admin_students_list', updated);
      return updated;
    });
  }

  onStudentsDeleted(deletedIds: string[]): void {
    if (!deletedIds || deletedIds.length === 0) return;
    const deletedSet = new Set(deletedIds);
    this.studentsList.update((list) => {
      const remaining = list.filter((s) => !deletedSet.has(s.id));
      this.swrCache.set('admin_students_list', remaining);
      return remaining;
    });
  }

  onStudentsReloadRequested(): void {
    this.fetchRealAtlasData();
  }

  onDeviceApproved(dev: PendingDeviceRequest, alreadyHandled = false): void {
    if (alreadyHandled) {
      this.pendingDevices.update((list) => list.filter((d) => d.id !== dev.id));
      this.fetchRealAtlasData();
      return;
    }
    this.dataService.approveDevice(dev.id).subscribe({
      next: () => {
        this.pendingDevices.update((list) => list.filter((d) => d.id !== dev.id));
        this.fetchRealAtlasData();
        this.triggerToast(`تم اعتماد جهاز الطالب ${dev.studentName}`, 'success');
      },
      error: (err) => {
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          'تعذر اعتماد جهاز الطالب. يرجى المحاولة مرة أخرى.';
        this.triggerToast(msg, 'error');
      }
    });
  }

  onDeviceRejected(dev: PendingDeviceRequest, alreadyHandled = false): void {
    if (alreadyHandled) {
      this.pendingDevices.update((list) => list.filter((d) => d.id !== dev.id));
      this.fetchRealAtlasData();
      return;
    }
    this.dataService.rejectDevice(dev.id).subscribe({
      next: () => {
        this.pendingDevices.update((list) => list.filter((d) => d.id !== dev.id));
        this.fetchRealAtlasData();
        this.triggerToast(`تم رفض جهاز الطالب ${dev.studentName}`, 'warning');
      },
      error: (err) => {
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          'تعذر رفض جهاز الطالب. يرجى المحاولة مرة أخرى.';
        this.triggerToast(msg, 'error');
      }
    });
  }

  onLeadStatusUpdated(update: {
    leadId: string;
    status: 'NEW' | 'CONTACTED' | 'REGISTERED';
  }): void {
    this.leadsList.update((list) =>
      list.map((l) => (l.id === update.leadId ? { ...l, status: update.status } : l))
    );
    this.swrCache.set('admin_leads', this.leadsList());
  }

  onCmsConfigSaved(saved: CmsConfigAdminItem): void {
    this.cmsConfig.set(saved);
    this.swrCache.set('admin_cms_config', saved);
    this.discoveryService.invalidateLandingCache();
  }
}
