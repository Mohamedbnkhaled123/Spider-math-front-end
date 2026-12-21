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
import { LiveGroupsStudioComponent } from './live-groups-studio/live-groups-studio.component';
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
  persistAdminStorageKey,
  readPersistedAdminPrefs,
  resolveAdminNotificationTarget,
  resolveDefaultGradeForCurriculum
} from './admin-shell-navigation.helper';
import {
  extractAdminErrorMessage,
  hydrateAdminDashboardFromSwr
} from './admin-dashboard-state.helper';
import {
  applyAssessmentSavedMutation,
  applyLeadStatusMutation,
  applyUnitMutationAndCache,
  executeAdminDeviceDecision,
  loadAdminActiveGradesFlow,
  loadAdminAtlasDataFlow,
  loadAdminUnitsFlow,
  syncCmsSocialProofFlag
} from './admin-dashboard-operations.helper';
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
    LiveGroupsStudioComponent,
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

  readonly activeTab = signal<AdminTab>('assessments');
  readonly isSidebarCollapsed = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly toastMessage = signal<{ text: string; type: 'success' | 'warning' | 'error' } | null>(null);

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

  readonly selectedCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly selectedGrade = signal<string>('');
  readonly selectedTerm = signal<AcademicTermCode>('TERM_1');
  readonly activeGrades = signal<string[]>([]);
  readonly unitsList = signal<UnitPackageAdminItem[]>([]);

  readonly pendingGrading = signal<PendingEssayGrading[]>([]);
  readonly studentsList = signal<StudentAdminSummary[]>([]);
  readonly pendingDevices = signal<PendingDeviceRequest[]>([]);
  readonly leadsList = signal<LeadAdminItem[]>([]);
  readonly cmsConfig = signal<CmsConfigAdminItem>({ ...DEFAULT_ADMIN_CMS_CONFIG });

  readonly batchedNotifications = computed<BatchedNotificationItem[]>(() =>
    mapAdminBatchedNotifications(this.notificationsService.notifications(), this.langService.isArabic())
  );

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
      if (this.toastTimeoutId !== null) {
        clearTimeout(this.toastTimeoutId);
        this.toastTimeoutId = null;
      }
      this.unitsFetchSub?.unsubscribe();
      this.unitContentSubs.forEach((s) => s.unsubscribe());
      this.unitContentSubs = [];
    });

    if (!isPlatformBrowser(this.platformId)) return;

    const prefs = readPersistedAdminPrefs();
    if (prefs.tab) this.activeTab.set(prefs.tab);
    if (prefs.curriculum) this.selectedCurriculum.set(prefs.curriculum);
    if (prefs.grade) this.selectedGrade.set(prefs.grade);
    if (prefs.term) this.selectedTerm.set(prefs.term);

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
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
    hydrateAdminDashboardFromSwr(this.swrCache, this.currentUnitsCacheKey(), {
      activeGrades: this.activeGrades,
      studentsList: this.studentsList,
      pendingDevices: this.pendingDevices,
      pendingGrading: this.pendingGrading,
      leadsList: this.leadsList,
      cmsConfig: this.cmsConfig,
      unitsList: this.unitsList
    });
  }

  private currentUnitsCacheKey(): string {
    return `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
  }

  fetchActiveGrades(savedGrade?: string): void {
    loadAdminActiveGradesFlow({
      dataService: this.dataService,
      swrCache: this.swrCache,
      activeGrades: this.activeGrades,
      selectedCurriculum: this.selectedCurriculum,
      selectedGrade: this.selectedGrade,
      tracks: () => this.curriculumCatalog.curriculaTracks(),
      savedGrade,
      hasUserSelectedGrade: () => this.hasUserSelectedGrade,
      onGradeResolved: () => this.fetchCurriculumUnits()
    });
  }

  fetchRealAtlasData(): void {
    loadAdminAtlasDataFlow({
      dataService: this.dataService,
      swrCache: this.swrCache,
      isLoading: this.isLoading,
      studentsList: this.studentsList,
      pendingDevices: this.pendingDevices,
      pendingGrading: this.pendingGrading
    });
  }

  refreshPendingGradingQueue(): void {
    this.dataService.fetchPendingGradingQueue().subscribe((mappedSubmissions) => {
      this.pendingGrading.set(mappedSubmissions);
      this.swrCache.set('admin_pending_grading', mappedSubmissions);
    });
  }

  fetchCurriculumUnits(): void {
    this.unitsFetchSub?.unsubscribe();
    this.unitContentSubs.forEach((s) => s.unsubscribe());
    this.unitContentSubs = [];
    const generation = ++this.unitsLoadGeneration;
    this.unitsFetchSub = loadAdminUnitsFlow({
      curriculum: this.selectedCurriculum(),
      grade: this.selectedGrade(),
      term: this.selectedTerm(),
      unitsKey: this.currentUnitsCacheKey(),
      generation,
      getCurrentGeneration: () => this.unitsLoadGeneration,
      unitsList: this.unitsList,
      swrCache: this.swrCache,
      dataService: this.dataService,
      registerContentSub: (sub) => this.unitContentSubs.push(sub)
    });
  }

  fetchLeads(): void {
    this.dataService.fetchLeads().subscribe((mapped) => {
      this.leadsList.set(mapped);
      if (mapped.length > 0) this.swrCache.set('admin_leads_list', mapped);
    });
  }

  fetchCmsConfig(): void {
    this.dataService.fetchCmsConfig(this.cmsConfig()).subscribe((normalized) => {
      if (!normalized) return;
      this.cmsConfig.set(normalized);
      this.swrCache.set('admin_cms_config', normalized);
    });
  }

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
    if (this.toastTimeoutId !== null) clearTimeout(this.toastTimeoutId);
    this.toastMessage.set({ text, type });
    this.toastTimeoutId = setTimeout(() => {
      this.toastMessage.set(null);
      this.toastTimeoutId = null;
    }, 4000);
  }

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
        this.triggerToast(extractAdminErrorMessage(err, 'تعذر تفريغ صور الواجبات. يرجى المحاولة لاحقاً.'), 'error');
      }
    });
  }

  toggleDesktopTools(): void {
    this.viewTransition.run(() => {
      this.isDesktopToolsOpen.update((open) => !open);
      if (this.isDesktopToolsOpen()) this.isDesktopNotificationsOpen.set(false);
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
    if (!item.isRead) this.markNotificationAsRead(item.id);
    this.isDesktopNotificationsOpen.set(false);
    const target = resolveAdminNotificationTarget(item);
    if (target?.type === 'tab') {
      dispatchAdminQueryFocus(this.adminUiTrigger, target.tab, target.studentCode, target.focusDevices);
      this.setTab(target.tab);
    } else if (target?.type === 'url') {
      this.router.navigateByUrl(target.url);
    }
  }

  onCurriculumChanged(curr: CurriculumCode): void {
    this.hasUserSelectedGrade = true;
    this.selectedCurriculum.set(curr);
    if (isPlatformBrowser(this.platformId)) persistAdminStorageKey('spider_admin_selected_curriculum', curr);
    const liveActive = this.curriculumCatalog.activeGrades();
    const newGrade = resolveDefaultGradeForCurriculum(
      curr,
      this.curriculumCatalog.curriculaTracks(),
      liveActive.length > 0 ? liveActive : this.activeGrades()
    );
    if (newGrade) {
      this.selectedGrade.set(newGrade);
      if (isPlatformBrowser(this.platformId)) persistAdminStorageKey('spider_admin_selected_grade', newGrade);
    }
    this.fetchCurriculumUnits();
  }

  onGradeChanged(grade: string): void {
    this.hasUserSelectedGrade = true;
    this.selectedGrade.set(grade);
    if (isPlatformBrowser(this.platformId)) persistAdminStorageKey('spider_admin_selected_grade', grade);
    this.fetchCurriculumUnits();
  }

  onTermChanged(term: AcademicTermCode): void {
    this.selectedTerm.set(term);
    if (isPlatformBrowser(this.platformId)) persistAdminStorageKey('spider_admin_selected_term', term);
    this.fetchCurriculumUnits();
  }

  onUnitUpdated(updated: UnitPackageAdminItem): void {
    applyUnitMutationAndCache(this.unitsList, this.swrCache, this.currentUnitsCacheKey(), (curr) =>
      curr.map((u) => (u.id === updated.id ? updated : u))
    );
  }

  onUnitsReordered(reordered: UnitPackageAdminItem[]): void {
    this.unitsList.set(reordered);
    this.swrCache.set(this.currentUnitsCacheKey(), reordered);
  }

  onUnitDeleted(unitId: string): void {
    applyUnitMutationAndCache(this.unitsList, this.swrCache, this.currentUnitsCacheKey(), (curr) =>
      curr.filter((u) => u.id !== unitId)
    );
  }

  onUnitCreated(newUnit: any): void {
    applyUnitMutationAndCache(this.unitsList, this.swrCache, this.currentUnitsCacheKey(), (list) =>
      [...list, { ...newUnit, order: newUnit.order ?? list.length + 1 }].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    );
  }

  onAssessmentSaved(asm: AssessmentAdminItem): void {
    applyAssessmentSavedMutation(this.unitsList, this.swrCache, this.currentUnitsCacheKey(), asm);
  }

  onGradingSubmitted(item: PendingEssayGrading): void {
    this.pendingGrading.update((list) => {
      const updated = item.status === 'PUBLISHED' ? list.filter((g) => g.id !== item.id) : list.map((g) => (g.id === item.id ? item : g));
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
    executeAdminDeviceDecision({
      action: 'approve',
      dev,
      alreadyHandled,
      dataService: this.dataService,
      pendingDevices: this.pendingDevices,
      onRefreshAtlas: () => this.fetchRealAtlasData(),
      triggerToast: (t, type) => this.triggerToast(t, type)
    });
  }

  onDeviceRejected(dev: PendingDeviceRequest, alreadyHandled = false): void {
    executeAdminDeviceDecision({
      action: 'reject',
      dev,
      alreadyHandled,
      dataService: this.dataService,
      pendingDevices: this.pendingDevices,
      onRefreshAtlas: () => this.fetchRealAtlasData(),
      triggerToast: (t, type) => this.triggerToast(t, type)
    });
  }

  onLeadStatusUpdated(update: { leadId: string; status: 'NEW' | 'CONTACTED' | 'REGISTERED' }): void {
    applyLeadStatusMutation(this.leadsList, this.swrCache, update);
  }

  onCmsConfigSaved(saved: CmsConfigAdminItem): void {
    this.cmsConfig.set(saved);
    this.swrCache.set('admin_cms_config', saved);
    this.discoveryService.invalidateLandingCache();
  }

  onSocialProofToggled(showPublicSocialProof: boolean): void {
    syncCmsSocialProofFlag(this.cmsConfig, this.swrCache, this.discoveryService, showPublicSocialProof);
  }
}
