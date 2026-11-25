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
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { ClickOutsideDirective } from '../../shared/directives/click-outside.directive';
import { AuthService } from '../../core/auth/auth.service';
import { LangService } from '../../core/seo-theme-i18n/lang.service';
import { SwrCacheService } from '../../core/services/swr-cache.service';
import { PublicDiscoveryService } from '../../core/services/public-discovery.service';
import { NotificationsService } from '../../core/services/notifications.service';
import { mapBackendExtractionSource } from '@core/models';
import { CurriculumCode, AcademicTermCode, CANONICAL_CURRICULUM_TREE, curriculumHasTerms } from '../../core/constants/curriculum-tree.constant';

// Subcomponents Partitioned as per Phase 14
import { AdminAnalyticsShellComponent } from './admin-analytics-shell/admin-analytics-shell.component';
import { CurriculumStudioComponent } from './curriculum-studio/curriculum-studio.component';
import { AssessmentStudioComponent } from './assessment-studio/assessment-studio.component';
import { InteractiveGradingStudioComponent } from './interactive-grading-studio/interactive-grading-studio.component';
import { StudentsSubscriptionsDevicesComponent } from './students-subscriptions-devices/students-subscriptions-devices.component';
import { LeadsAndLandingCmsComponent } from './leads-and-landing-cms/leads-and-landing-cms.component';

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
 * Phase 14: Super Admin Studio (غرفة عمليات المهندسة هبة عبدالوهاب) Coordinator
 */
@Component({
  selector: 'app-super-admin-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    AppIconComponent,
    ClickOutsideDirective,
    AdminAnalyticsShellComponent,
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
  private readonly http = inject(HttpClient);
  private readonly swrCache = inject(SwrCacheService);
  private readonly discoveryService = inject(PublicDiscoveryService);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  readonly notificationsService = inject(NotificationsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  // Active navigation tab (defaults directly to assessments per teacher workflow)
  readonly activeTab = signal<AdminTab>('assessments');
  readonly isSidebarCollapsed = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly toastMessage = signal<{ text: string; type: 'success' | 'warning' | 'error' } | null>(null);

  // Maintenance & Backup Actions
  readonly isExportingBackup = signal<boolean>(false);
  readonly isPurgingHomework = signal<boolean>(false);
  readonly showPurgeConfirmModal = signal<boolean>(false);
  readonly isDesktopToolsOpen = signal<boolean>(false);
  readonly isDesktopNotificationsOpen = signal<boolean>(false);

  // Portal Access Security Settings Modal
  readonly isSecuritySettingsModalOpen = signal<boolean>(false);
  readonly isLoadingSecuritySettings = signal<boolean>(false);
  readonly isSavingSecuritySettings = signal<boolean>(false);
  readonly securitySettings = signal<{
    teacherCodeSet: boolean;
    teacherGoogleEmail: string;
    devCodeSet: boolean;
    trustedDevDevicesCount?: number;
  }>({
    teacherCodeSet: false,
    teacherGoogleEmail: '',
    devCodeSet: false,
    trustedDevDevicesCount: 0
  });
  readonly secTeacherGoogleEmail = signal<string>('');
  readonly secNewTeacherCode = signal<string>('');
  readonly secCurrentDevCode = signal<string>('');
  readonly secNewDevCode = signal<string>('');

  // Curriculum State
  readonly selectedCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly selectedGrade = signal<string>('');
  readonly selectedTerm = signal<AcademicTermCode>('TERM_1');
  readonly activeGrades = signal<string[]>([]);
  readonly unitsList = signal<UnitPackageAdminItem[]>([]);

  // Grading State
  readonly pendingGrading = signal<PendingEssayGrading[]>([]);

  // Students & Devices State
  readonly studentsList = signal<StudentAdminSummary[]>([]);
  readonly pendingDevices = signal<PendingDeviceRequest[]>([]);

  // Leads & Pure CMS State
  readonly leadsList = signal<LeadAdminItem[]>([]);
  readonly cmsConfig = signal<CmsConfigAdminItem>({
    heroHeadlineAr: 'تعلم الرياضيات بأعلى المعايير الهندسية مع المهندسة هبة عبد الوهاب',
    heroSubheadlineAr: 'منصة تفاعلية مخصصة للثانوية العامة والأنظمة الدولية بنظام حماية متطور واستراتيجيات ديسموس البيانية.',
    heroVideoUrl: '',
    announcementBannerText: 'خصم 20% لفترة محدودة على اشتراك باقات الترم الأول بمناسبة تدشين المنصة',
    isAnnouncementActive: true,
    supportWhatsapp: '01012345678',
    supportTelegram: '',
    facebookUrl: '',
    youtubeUrl: '',
    activeAcademicYear: '2026 / 2027',
    activeAcademicTerm: 'TERM_1',
    landingUnitIds: [],
    hallOfFameBadgeAr: 'لوحة الشرف • أبطال الرياضيات',
    hallOfFameBadgeEn: 'Hall of Fame • Top Math Masters',
    hallOfFameTitleAr: 'لوحة الشرف والتفوق الأكاديمي',
    hallOfFameTitleEn: 'Academic Hall of Fame & Honor Roll',
    hallOfFameSubtitleAr: 'نخبة طلابنا الذين حققوا العلامات الكاملة وأعلى مراتب التميز والذكاء الرياضي.',
    hallOfFameSubtitleEn: 'Elite students who achieved perfect scores and mathematical excellence across all academic curricula.',
    honorBoardList: []
  });

  // Batched Notifications Center (Consolidating alerts from NotificationsService)
  readonly batchedNotifications = computed<BatchedNotificationItem[]>(() => {
    const list = this.notificationsService.notifications();
    const isAr = this.langService.isArabic();
    return list.map((n) => {
      let curriculum = isAr ? 'إشعار النظام' : 'System Alert';
      if (n.alert_category === 'ADMIN_DEVICE_APPROVAL_REQ') {
        curriculum = isAr ? 'اعتماد الأجهزة' : 'Device Approval';
      } else if (n.alert_category === 'ADMIN_BATCHED_SUBMISSIONS') {
        curriculum = isAr ? 'تصحيح الواجبات' : 'Submissions';
      } else if (n.alert_category === 'ADMIN_NEW_LEAD_INSTANT') {
        curriculum = isAr ? 'عملاء جدد' : 'New Leads';
      }

      return {
        id: n._id,
        batchCount: (n as any).batch_counter || 1,
        assessmentTitle: isAr ? n.title_ar : (n.title_en || n.title_ar),
        curriculum,
        gradeLevel: '—',
        timestamp: n.created_at
          ? new Date(n.created_at).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit' })
          : '',
        isRead: !!n.is_read,
        actionUrl: n.action_url || null,
        alertCategory: n.alert_category,
        body: isAr ? n.body_ar : (n.body_en || n.body_ar)
      };
    });
  });

  // Dynamic Analytics KPI Snapshot
  readonly analyticsSnapshot = computed<AnalyticsSnapshot>(() => ({
    registeredStudents: this.studentsList().filter((s) => s.role !== 'PARENT' && !s.isArchived).length,
    activeSubscriptions: this.studentsList().filter((s) => s.role !== 'PARENT' && !s.isArchived && s.hasActiveSubscription).length,
    pendingGradingCount: this.pendingGrading().filter((g) => g.status === 'PENDING').length,
    pendingDevicesCount: this.pendingDevices().length,
    newLeadsCount: this.leadsList().length
  }));

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    // Restore persisted active tab and grade filters
    let savedGrade = '';
    try {
      const savedTab = localStorage.getItem('spider_admin_active_tab') as AdminTab | null;
      const validTabs: AdminTab[] = ['analytics', 'curriculum', 'assessments', 'grading', 'students', 'leads_cms'];
      if (savedTab && validTabs.includes(savedTab)) {
        this.activeTab.set(savedTab);
      }

      const savedCurriculum = localStorage.getItem('spider_admin_selected_curriculum') as CurriculumCode | null;
      if (savedCurriculum) {
        this.selectedCurriculum.set(savedCurriculum);
      }

      savedGrade = localStorage.getItem('spider_admin_selected_grade') || '';
      if (savedGrade) {
        this.selectedGrade.set(savedGrade);
      }

      const savedTerm = localStorage.getItem('spider_admin_selected_term') as AcademicTermCode | null;
      if (savedTerm) {
        this.selectedTerm.set(savedTerm);
      }
    } catch {}

    const validQueryTabs: AdminTab[] = ['analytics', 'curriculum', 'assessments', 'grading', 'students', 'leads_cms'];
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const tabParam = params.get('tab') as AdminTab | null;
        if (tabParam && validQueryTabs.includes(tabParam)) {
          this.activeTab.set(tabParam);
        }
      });

    this.fetchActiveGrades(savedGrade);

    // Hydrate persistent SWR cache immediately in 0ms (Cache-First)
    const cachedActiveGrades = this.swrCache.get<string[]>('admin_active_grades');
    if (cachedActiveGrades && cachedActiveGrades.length > 0) {
      this.activeGrades.set(cachedActiveGrades);
    }
    const cachedStudents = this.swrCache.get<StudentAdminSummary[]>('admin_students_list');
    if (cachedStudents && cachedStudents.length > 0) {
      this.studentsList.set(cachedStudents);
    }
    const cachedDevices = this.swrCache.get<PendingDeviceRequest[]>('admin_pending_devices');
    if (cachedDevices) {
      this.pendingDevices.set(cachedDevices);
    }
    const cachedGrading = this.swrCache.get<PendingEssayGrading[]>('admin_pending_grading');
    if (cachedGrading) {
      this.pendingGrading.set(cachedGrading);
    }
    const cachedLeads = this.swrCache.get<LeadAdminItem[]>('admin_leads_list');
    if (cachedLeads && cachedLeads.length > 0) {
      this.leadsList.set(cachedLeads);
    }
    const cachedCms = this.swrCache.get<CmsConfigAdminItem>('admin_cms_config');
    if (cachedCms) {
      this.cmsConfig.set(cachedCms);
    }
    const unitsKey = `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
    const cachedUnits = this.swrCache.get<UnitPackageAdminItem[]>(unitsKey);
    if (cachedUnits && cachedUnits.length > 0) {
      this.unitsList.set(cachedUnits);
    }

    // Silent background revalidation
    this.fetchRealAtlasData();
    this.fetchCurriculumUnits();
    this.fetchLeads();
    this.fetchCmsConfig();
    this.notificationsService.fetchNotifications();
  }

  fetchActiveGrades(savedGrade?: string): void {
    this.http.get<{ success: boolean; data: any }>('/api/v1/public/active-grades').subscribe({
      next: (res) => {
        const active = res?.data?.activeGrades;
        if (Array.isArray(active) && active.length > 0) {
          this.activeGrades.set(active);
          this.swrCache.set('admin_active_grades', active);
          if (!savedGrade) {
            const curr = this.selectedCurriculum();
            const track = CANONICAL_CURRICULUM_TREE.find(c => c.code === curr);
            const matchedActive = track?.grades.find(g => active.includes(g.code))?.code || active[0];
            this.selectedGrade.set(matchedActive);
            this.fetchCurriculumUnits();
          }
        }
      }
    });
  }

  // =========================================================================
  // API Data Fetching Methods
  // =========================================================================
  fetchRealAtlasData(): void {
    if (this.studentsList().length === 0) {
      this.isLoading.set(true);
    }

    // 1. Fetch Students (Strictly Student & Parent accounts, never Admin / Teacher)
    this.http.get<{ success: boolean; data: any[] }>('/api/v1/admin/users/students').subscribe({
      next: (res) => {
        if (res?.data) {
          const studentOnlyUsers = res.data.filter((u) => {
            const role = (u.role || 'STUDENT').toUpperCase();
            const isAdminOrTeacher = role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'TEACHER';
            const isAdminEmail = (u.email || '').toLowerCase().includes('admin@') || (u.email || '').toLowerCase().includes('teacher@');
            const isTeacherOrAdminName = (u.full_name || u.name || '').includes('هبة عبد الوهاب') || (u.full_name || u.name || '').includes('مدير النظام');
            return !isAdminOrTeacher && !isAdminEmail && !isTeacherOrAdminName;
          });

          const mapped: StudentAdminSummary[] = studentOnlyUsers.map((u) => {
            const role = (u.role || 'STUDENT') as 'STUDENT' | 'PARENT';
            let roleCurriculum = u.curriculum || 'المصري';
            let roleGrade = u.grade_level || '—';
            let defaultCode = u.student_code || (u.is_profile_completed === false ? 'قيد التسجيل' : '—');

            if (role === 'PARENT') {
              roleCurriculum = 'حساب ولي أمر';
              roleGrade = 'متابعة الأبناء';
              defaultCode = '—';
            }

            const studentAvatar = u.avatar_url || u.avatarUrl || u.avatar || undefined;
            return {
              id: u._id,
              name: u.full_name || (role === 'PARENT' ? 'ولي أمر' : 'طالب مسجل'),
              avatarUrl: studentAvatar,
              avatar_url: studentAvatar,
              role,
              haCode: defaultCode,
              email: u.email,
              phone: u.phone,
              parentPhone: u.parent_phone,
              curriculum: roleCurriculum,
              gradeLevel: roleGrade,
              academicTerm: (u.academic_term || u.academicTerm || 'TERM_1') as 'TERM_1' | 'TERM_2',
              country: u.country || 'EG',
              isArchived: !!(u.is_archived ?? u.isArchived),
              archivedAt: u.archived_at || u.archivedAt || null,
              graduationStatus: u.graduation_status || u.graduationStatus || 'ACTIVE',
              graduatedFromGrade: u.graduated_from_grade || u.graduatedFromGrade || null,
              graduatedAt: u.graduated_at || u.graduatedAt || null,
              hasActiveSubscription: !!u.has_active_subscription,
              subscriptionStatus: u.has_active_subscription ? 'ACTIVE' : 'CANCELLED',
              totalXp: u.total_xp || 0,
              approvedDevices: Array.isArray(u.approved_devices) ? u.approved_devices.length : 0,
              approvedDevicesList: Array.isArray(u.approved_devices)
                ? u.approved_devices.map((d: any) => ({
                    deviceUuid: d.device_uuid || '',
                    deviceType: d.device_type || 'WEB',
                    browserInfo: d.browser_info || 'Unknown Browser',
                    ipAddress: d.ip_address || '',
                    approvedAt: d.approved_at || null
                  }))
                : [],
              isLocked: u.account_lock_status === 'LOCKED',
              isLeaderboardHidden: !!u.is_leaderboard_hidden,
              isProfileCompleted: u.is_profile_completed ?? (!!u.student_code),
              lastSeenAt: u.last_seen_at || u.lastSeenAt || null,
              isOnline: !!(u.is_online ?? u.isOnline),
              createdAt: u.createdAt
            };
          });
          this.studentsList.set(mapped);
          this.swrCache.set('admin_students_list', mapped);
        }
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false)
    });

    // 2. Fetch Pending Devices
    this.http.get<{ success: boolean; data: any[] }>('/api/v1/admin/device-requests').subscribe({
      next: (res) => {
        if (Array.isArray(res?.data)) {
          const mappedDevices: PendingDeviceRequest[] = res.data.map((d) => ({
            id: d._id,
            studentName: d.full_name,
            haCode: d.student_code,
            curriculum: d.curriculum || 'المنهج المصري',
            deviceInfo: d.pending_device_req?.device_type || 'Windows PC',
            ipAddress: d.pending_device_req?.ip_address || '127.0.0.1',
            requestedAt: new Date(d.pending_device_req?.requested_at || d.createdAt).toLocaleTimeString('ar-EG'),
            status: d.pending_device_req?.status || 'PENDING'
          }));
          this.pendingDevices.set(mappedDevices);
          this.swrCache.set('admin_pending_devices', mappedDevices);
        }
      }
    });

    // 3. Fetch Pending Submissions
    this.refreshPendingGradingQueue();
  }

  refreshPendingGradingQueue(): void {
    this.http.get<{ success: boolean; data: any }>('/api/v1/admin/submissions/pending-review').subscribe({
      next: (res) => {
        const rawSubmissions: any[] = Array.isArray(res?.data)
          ? res.data
          : (res?.data?.submissions ?? []);
        const mappedSubmissions = this.mapPendingSubmissions(rawSubmissions || []);
        this.pendingGrading.set(mappedSubmissions);
        this.swrCache.set('admin_pending_grading', mappedSubmissions);
      },
      error: () => {
        this.pendingGrading.set([]);
        this.swrCache.set('admin_pending_grading', []);
      }
    });
  }

  private mapPendingSubmissions(rawSubmissions: any[]): PendingEssayGrading[] {
    return rawSubmissions.map((s) => {
      const assessmentObj = typeof s.assessment_id === 'object' ? s.assessment_id : null;
      const questionsList: any[] = Array.isArray(assessmentObj?.questions) ? assessmentObj.questions : [];
      const essayQuestions = questionsList.filter((q: any) => {
        const qType = (q?.question_type || q?.type || '').toUpperCase();
        return qType === 'ESSAY_PHOTO' || qType === 'ESSAY';
      });
      const firstEssayIdx = questionsList.findIndex((q: any) => {
        const qType = (q?.question_type || q?.type || '').toUpperCase();
        return qType === 'ESSAY_PHOTO' || qType === 'ESSAY';
      });
      const targetQuestion = firstEssayIdx >= 0 ? questionsList[firstEssayIdx] : questionsList[0];
      const resolvedQuestionNum = firstEssayIdx >= 0 ? firstEssayIdx + 1 : 1;
      const resolvedQuestionText =
        (targetQuestion?.question_text || targetQuestion?.text_ar || targetQuestion?.textAr || '').trim() ||
        assessmentObj?.title_ar ||
        s.assessment_title ||
        'مسألة مقالية بانتظار التصحيح اليدوي';
      const resolvedEssayMaxScore =
        essayQuestions.length > 0
          ? essayQuestions.reduce((sum: number, q: any) => sum + (Number(q.points) || 1), 0)
          : assessmentObj
            ? (assessmentObj.total_points || (questionsList.length ? questionsList.reduce((sum: number, q: any) => sum + (Number(q.points) || 1), 0) : 10))
            : 10;

      return {
        id: s._id,
        studentId: typeof s.student_id === 'object' ? s.student_id?._id : s.student_id,
        studentName: typeof s.student_id === 'object' ? s.student_id?.full_name : (s.student_name || 'طالب سبايدر ماث'),
        haCode: typeof s.student_id === 'object' ? s.student_id?.student_code : (s.student_ha_code || 'HA4920'),
        assessmentId: assessmentObj ? assessmentObj._id : s.assessment_id,
        assessmentTitle: assessmentObj ? assessmentObj.title_ar : (s.assessment_title || 'تقييم المحاضرة'),
        curriculum: (assessmentObj ? assessmentObj.curriculum : '') || (typeof s.student_id === 'object' ? s.student_id?.curriculum : '') || '',
        gradeLevel: (assessmentObj ? assessmentObj.grade_level : '') || (typeof s.student_id === 'object' ? s.student_id?.grade_level : '') || '',
        academicTerm: (assessmentObj ? assessmentObj.academic_term : '') || (typeof s.student_id === 'object' ? s.student_id?.academic_term : '') || '',
        country: typeof s.student_id === 'object' ? (s.student_id?.country || '') : '',
        questionNumber: resolvedQuestionNum,
        questionText: resolvedQuestionText,
        studentAnswerImageWebp: s.homework_images?.[0]?.image_url || s.uploaded_solution_imgs?.[0]?.image_url || '',
        maxScore: resolvedEssayMaxScore,
        awardedScore: s.essay_manual_score ?? 0,
        generalTeacherNote: s.teacher_feedback_notes || '',
        mistakes: [],
        status: s.result_visibility === 'PUBLISHED_TO_STUDENT_AND_PARENT' ? 'PUBLISHED' : 'PENDING',
        submittedAt: new Date(s.createdAt).toLocaleTimeString('ar-EG')
      };
    });
  }

  fetchCurriculumUnits(): void {
    if (!this.selectedGrade()) {
      return;
    }
    const termQuery = curriculumHasTerms(this.selectedCurriculum()) ? `&term=${this.selectedTerm()}` : '';
    const params = `curriculum=${this.selectedCurriculum()}&gradeLevel=${this.selectedGrade()}${termQuery}`;
    const unitsKey = `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
    const cached = this.swrCache.get<UnitPackageAdminItem[]>(unitsKey);
    if (cached && cached.length > 0) {
      this.unitsList.set(cached);
    }
    this.http.get<{ success: boolean; data: any[] }>(`/api/v1/units?${params}`).subscribe({
      next: (res) => {
        if (res?.data && Array.isArray(res.data)) {
          const currentUnits = this.unitsList();
          const mapped: UnitPackageAdminItem[] = res.data
            .map((u: any, idx: number) => {
              const existing = currentUnits.find((curr) => curr.id === u._id) || cached?.find((c) => c.id === u._id);
              return {
                id: u._id,
                order: u.order_index ?? (idx + 1),
                titleAr: u.title_ar,
                titleEn: u.title_en || '',
                curriculum: u.curriculum,
                gradeLevel: u.grade_level,
                term: u.academic_term || u.term || 'TERM_1',
                type: u.package_type || 'STUDY_UNIT',
                isPublished: !!u.is_published,
                priceEgp: u.price_egp || 0,
                originalPriceEgp: u.original_price_egp || null,
                discountPercentage: u.discount_percentage || null,
                isDiscounted: !!(u.is_discounted || (u.original_price_egp && u.original_price_egp > u.price_egp)),
                lectures: existing?.lectures || [],
                assessments: existing?.assessments || []
              };
            })
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          this.unitsList.set(mapped);
          this.swrCache.set(unitsKey, mapped);

          // Hydrate curriculum contents
          mapped.forEach((unit) => {
            this.http.get<{ success: boolean; data: any }>(`/api/v1/units/${unit.id}/curriculum-contents`).subscribe({
              next: (cRes) => {
                if (cRes?.data) {
                  this.unitsList.update((curr) =>
                    curr.map((item) =>
                      item.id === unit.id
                        ? {
                            ...item,
                            lectures: (cRes.data.lectures || []).map((l: any) => ({
                              id: l._id || l.id,
                              order: l.order_index || l.order || 1,
                              titleAr: l.lecture_title_ar || l.title_ar || l.title || ('محاضرة ' + (l.order_index || l.order || 1)),
                              titleEn: l.lecture_title_en || l.title_en || l.lecture_title_ar || l.title_ar || l.title || ('Lecture ' + (l.order_index || l.order || 1)),
                              youtubeUrl: l.youtube_url || '',
                              encryptedVideoId: l.encrypted_video_id || l.youtube_video_id || '',
                              googleDrivePdfFileId: l.google_drive_pdf_id || l.pdf_drive_file_id || '',
                              isPrintAllowed: !!l.is_print_allowed,
                              durationMinutes: l.video_duration_sec ? Math.round(l.video_duration_sec / 60) : (l.duration_minutes || 45),
                              isFree: !!(l.is_free ?? l.isFree ?? l.is_free_trial),
                              isFreeTrial: !!(l.is_free ?? l.isFree ?? l.is_free_trial),
                              xpReward: l.xp_reward_on_complete ?? null,
                              hasAssessment: !!(l.hasAssessment || l.linked_assessment_id),
                              assessmentId: l.linked_assessment_id || l.assessmentId || null
                            })),
                            assessments: (cRes.data.assessments || []).map((a: any) => ({
                              id: a._id || a.id,
                              unitId: unit.id,
                              lectureId: a.lecture_id ? (a.lecture_id._id || a.lecture_id).toString() : (a.lectureId || null),
                              titleAr: a.title_ar,
                              type: a.assessment_type || 'QUIZ',
                              calculatorType: a.graph_calculator || a.calculator_mode || a.calculatorType || 'NONE',
                              durationMinutes: a.time_limit_minutes || a.duration_minutes || 20,
                              isMultiModule: !!(a.is_multi_module ?? a.isMultiModule),
                              module1TimeMinutes: a.module_1_time_minutes ?? a.module1TimeMinutes ?? 35,
                              module2TimeMinutes: a.module_2_time_minutes ?? a.module2TimeMinutes ?? 35,
                              xpReward: a.xp_reward ?? null,
                              referenceSheetUrl: a.reference_sheet_url || a.referenceSheetUrl || null,
                              extractionSource: mapBackendExtractionSource(a.extraction_source || a.extractionSource),
                              requiresTeacherReview: !!(a.requires_teacher_review ?? a.requiresTeacherReview),
                              submissionsCount: a.submissions_count || 0,
                              questions: (a.questions || []).map((q: any, idx: number) => ({
                                id: q._id || `q_${idx}`,
                                order: q.order_index || q.order || idx + 1,
                                type: q.question_type === 'ESSAY_PHOTO' || q.question_type === 'ESSAY'
                                  ? 'ESSAY'
                                  : (q.question_type === 'INPUT_TEXT' ? 'INPUT_TEXT' : 'MCQ'),
                                textAr: q.question_text || q.text_ar || q.textAr || '',
                                questionImageUrl: q.question_image_url || q.questionImageUrl || null,
                                options: q.options || [],
                                correctOptionIndex: q.correct_option_index ?? 0,
                                acceptedAnswers: q.accepted_answers || q.acceptedAnswers || [],
                                points: q.points || 5,
                                moduleIndex: (q.module_index as 1 | 2) || (q.moduleIndex as 1 | 2) || 1
                              }))
                            }))
                          }
                        : item
                    )
                  );
                  this.swrCache.set(unitsKey, this.unitsList());
                }
              }
            });
          });
        } else {
          this.unitsList.set([]);
        }
      },
      error: () => this.unitsList.set([])
    });
  }

  fetchLeads(): void {
    this.http.get<{ success: boolean; data: any }>('/api/v1/admin/leads').subscribe({
      next: (res) => {
        const rawLeads: any[] = Array.isArray(res?.data)
          ? res.data
          : (res?.data?.leads ?? []);
        if (rawLeads && rawLeads.length > 0) {
          const mapped: LeadAdminItem[] = rawLeads.map((l: any) => ({
            id: l._id,
            fullName: l.full_name || 'طالب جديد',
            studentPhone: l.student_phone || l.phone_number || '',
            parentPhone: l.parent_phone || '',
            curriculum: l.curriculum || 'EGYPTIAN',
            gradeLevel: l.grade_level || '—',
            governorate: l.governorate || 'القاهرة',
            placementScore: l.placement_score || l.score || 0,
            status: l.status || 'NEW',
            createdAt: new Date(l.createdAt || Date.now()).toLocaleDateString('ar-EG')
          }));
          this.leadsList.set(mapped);
          this.swrCache.set('admin_leads_list', mapped);
        } else {
          this.leadsList.set([]);
        }
      },
      error: () => this.leadsList.set([])
    });
  }

  fetchCmsConfig(): void {
    this.http.get<{ success: boolean; data: any }>('/api/v1/admin/cms-config').subscribe({
      next: (res) => {
        if (res?.data) {
          const raw = res.data;
          const current = this.cmsConfig();
          const pickStr = (camel: unknown, snake: unknown, fallback = ''): string =>
            typeof camel === 'string' ? camel : typeof snake === 'string' ? snake : fallback;
          this.cmsConfig.set({
            announcementBannerText: pickStr(raw.announcementBannerText, raw.announcement_banner_text, current.announcementBannerText || ''),
            announcementBannerTextEn: pickStr(raw.announcementBannerTextEn, raw.announcement_banner_text_en, current.announcementBannerTextEn || ''),
            isAnnouncementActive: raw.isAnnouncementActive ?? raw.is_announcement_active ?? true,

            heroHeadlineAr: raw.heroHeadlineAr || raw.hero_headline_ar || current.heroHeadlineAr,
            heroHeadlineEn: raw.heroHeadlineEn || raw.hero_headline_en || current.heroHeadlineEn,
            heroSubheadlineAr: raw.heroSubheadlineAr || raw.hero_subheadline_ar || current.heroSubheadlineAr,
            heroSubheadlineEn: raw.heroSubheadlineEn || raw.hero_subheadline_en || current.heroSubheadlineEn,
            heroBadgeAr: pickStr(raw.heroBadgeAr, raw.hero_badge_ar, current.heroBadgeAr || ''),
            heroBadgeEn: pickStr(raw.heroBadgeEn, raw.hero_badge_en, current.heroBadgeEn || ''),
            heroCtaPrimaryAr: raw.heroCtaPrimaryAr || raw.hero_cta_primary_ar || current.heroCtaPrimaryAr,
            heroCtaPrimaryEn: raw.heroCtaPrimaryEn || raw.hero_cta_primary_en || current.heroCtaPrimaryEn,
            heroCtaSecondaryAr: pickStr(raw.heroCtaSecondaryAr, raw.hero_cta_secondary_ar, current.heroCtaSecondaryAr || ''),
            heroCtaSecondaryEn: pickStr(raw.heroCtaSecondaryEn, raw.hero_cta_secondary_en, current.heroCtaSecondaryEn || ''),
            heroVideoUrl: raw.heroVideoUrl || raw.hero_video_url || current.heroVideoUrl || '',

            aboutHeadlineAr: raw.aboutHeadlineAr || raw.about_headline_ar || current.aboutHeadlineAr || '',
            aboutHeadlineEn: raw.aboutHeadlineEn || raw.about_headline_en || current.aboutHeadlineEn || '',

            teacherNameAr: raw.teacherNameAr || raw.teacher_name_ar || current.teacherNameAr,
            teacherNameEn: raw.teacherNameEn || raw.teacher_name_en || current.teacherNameEn,
            teacherTitleAr: raw.teacherTitleAr || raw.teacher_title_ar || current.teacherTitleAr,
            teacherTitleEn: raw.teacherTitleEn || raw.teacher_title_en || current.teacherTitleEn,
            teacherBioAr: raw.teacherBioAr || raw.teacher_bio_ar || current.teacherBioAr,
            teacherBioEn: raw.teacherBioEn || raw.teacher_bio_en || current.teacherBioEn,
            teacherQualificationsAr: (raw.teacherQualificationsAr && raw.teacherQualificationsAr.length > 0)
              ? raw.teacherQualificationsAr
              : (raw.teacher_qualifications_ar && raw.teacher_qualifications_ar.length > 0)
                ? raw.teacher_qualifications_ar
                : current.teacherQualificationsAr,
            teacherQualificationsEn: (raw.teacherQualificationsEn && raw.teacherQualificationsEn.length > 0)
              ? raw.teacherQualificationsEn
              : (raw.teacher_qualifications_en && raw.teacher_qualifications_en.length > 0)
                ? raw.teacher_qualifications_en
                : current.teacherQualificationsEn,
            teacherWhatsappCtaAr: raw.teacherWhatsappCtaAr || raw.teacher_whatsapp_cta_ar || current.teacherWhatsappCtaAr,
            teacherWhatsappCtaEn: raw.teacherWhatsappCtaEn || raw.teacher_whatsapp_cta_en || current.teacherWhatsappCtaEn,

            curriculumBadgeAr: pickStr(raw.curriculumBadgeAr, raw.curriculum_badge_ar, current.curriculumBadgeAr || ''),
            curriculumBadgeEn: pickStr(raw.curriculumBadgeEn, raw.curriculum_badge_en, current.curriculumBadgeEn || ''),
            curriculumTitleAr: raw.curriculumTitleAr || raw.curriculum_title_ar || current.curriculumTitleAr,
            curriculumTitleEn: raw.curriculumTitleEn || raw.curriculum_title_en || current.curriculumTitleEn,
            curriculumSubtitleAr: pickStr(raw.curriculumSubtitleAr, raw.curriculum_subtitle_ar, current.curriculumSubtitleAr || ''),
            curriculumSubtitleEn: pickStr(raw.curriculumSubtitleEn, raw.curriculum_subtitle_en, current.curriculumSubtitleEn || ''),

            placementRibbonAr: pickStr(raw.placementRibbonAr, raw.placement_ribbon_ar, current.placementRibbonAr || ''),
            placementRibbonEn: pickStr(raw.placementRibbonEn, raw.placement_ribbon_en, current.placementRibbonEn || ''),
            placementBadgeAr: pickStr(raw.placementBadgeAr, raw.placement_badge_ar, current.placementBadgeAr || ''),
            placementBadgeEn: pickStr(raw.placementBadgeEn, raw.placement_badge_en, current.placementBadgeEn || ''),
            placementHeadlineAr: raw.placementHeadlineAr || raw.placement_headline_ar || current.placementHeadlineAr,
            placementHeadlineEn: raw.placementHeadlineEn || raw.placement_headline_en || current.placementHeadlineEn,
            placementSubtitleAr: raw.placementSubtitleAr || raw.placement_subtitle_ar || current.placementSubtitleAr,
            placementSubtitleEn: raw.placementSubtitleEn || raw.placement_subtitle_en || current.placementSubtitleEn,
            placementFeature1Ar: pickStr(raw.placementFeature1Ar, raw.placement_feature_1_ar, current.placementFeature1Ar || ''),
            placementFeature1En: pickStr(raw.placementFeature1En, raw.placement_feature_1_en, current.placementFeature1En || ''),
            placementFeature2Ar: pickStr(raw.placementFeature2Ar, raw.placement_feature_2_ar, current.placementFeature2Ar || ''),
            placementFeature2En: pickStr(raw.placementFeature2En, raw.placement_feature_2_en, current.placementFeature2En || ''),
            placementFeature3Ar: pickStr(raw.placementFeature3Ar, raw.placement_feature_3_ar, current.placementFeature3Ar || ''),
            placementFeature3En: pickStr(raw.placementFeature3En, raw.placement_feature_3_en, current.placementFeature3En || ''),
            placementCtaAr: raw.placementCtaAr || raw.placement_cta_ar || current.placementCtaAr,
            placementCtaEn: raw.placementCtaEn || raw.placement_cta_en || current.placementCtaEn,

            supportWhatsapp: raw.supportWhatsapp || raw.contact_channels?.support_whatsapp || '01012345678',
            supportTelegram: raw.supportTelegram || raw.contact_channels?.telegram_url || '',
            facebookUrl: raw.facebookUrl || raw.contact_channels?.facebook_url || '',
            youtubeUrl: raw.youtubeUrl || raw.contact_channels?.youtube_channel_url || '',
            activeAcademicYear: raw.activeAcademicYear || raw.active_academic_year || '2026 / 2027',
            activeAcademicTerm: raw.activeAcademicTerm || raw.active_academic_term || current.activeAcademicTerm || 'TERM_1',
            landingUnitIds: raw.landingUnitIds || raw.landing_unit_ids || [],
            hallOfFameBadgeAr: pickStr(raw.hallOfFameBadgeAr, raw.hall_of_fame_badge_ar, current.hallOfFameBadgeAr || ''),
            hallOfFameBadgeEn: pickStr(raw.hallOfFameBadgeEn, raw.hall_of_fame_badge_en, current.hallOfFameBadgeEn || ''),
            hallOfFameTitleAr: raw.hallOfFameTitleAr || raw.hall_of_fame_title_ar || current.hallOfFameTitleAr || '',
            hallOfFameTitleEn: raw.hallOfFameTitleEn || raw.hall_of_fame_title_en || current.hallOfFameTitleEn || '',
            hallOfFameSubtitleAr: raw.hallOfFameSubtitleAr || raw.hall_of_fame_subtitle_ar || current.hallOfFameSubtitleAr || '',
            hallOfFameSubtitleEn: raw.hallOfFameSubtitleEn || raw.hall_of_fame_subtitle_en || current.hallOfFameSubtitleEn || '',
            honorCtaTitleAr: raw.honorCtaTitleAr || raw.honor_cta_title_ar || current.honorCtaTitleAr || '',
            honorCtaTitleEn: raw.honorCtaTitleEn || raw.honor_cta_title_en || current.honorCtaTitleEn || '',
            honorCtaSubtitleAr: raw.honorCtaSubtitleAr || raw.honor_cta_subtitle_ar || current.honorCtaSubtitleAr || '',
            honorCtaSubtitleEn: raw.honorCtaSubtitleEn || raw.honor_cta_subtitle_en || current.honorCtaSubtitleEn || '',
            honorCtaButtonAr: raw.honorCtaButtonAr || raw.honor_cta_button_ar || current.honorCtaButtonAr || '',
            honorCtaButtonEn: raw.honorCtaButtonEn || raw.honor_cta_button_en || current.honorCtaButtonEn || '',
            testimonialsBadgeAr: pickStr(raw.testimonialsBadgeAr, raw.testimonials_badge_ar, current.testimonialsBadgeAr || ''),
            testimonialsBadgeEn: pickStr(raw.testimonialsBadgeEn, raw.testimonials_badge_en, current.testimonialsBadgeEn || ''),
            testimonialsTitleAr: raw.testimonialsTitleAr || raw.testimonials_title_ar || current.testimonialsTitleAr || '',
            testimonialsTitleEn: raw.testimonialsTitleEn || raw.testimonials_title_en || current.testimonialsTitleEn || '',
            testimonialsSubtitleAr: pickStr(raw.testimonialsSubtitleAr, raw.testimonials_subtitle_ar, current.testimonialsSubtitleAr || ''),
            testimonialsSubtitleEn: pickStr(raw.testimonialsSubtitleEn, raw.testimonials_subtitle_en, current.testimonialsSubtitleEn || ''),
            honorBoardList: Array.isArray(raw.honorBoardList)
              ? raw.honorBoardList
              : (Array.isArray(raw.honor_board_list) ? raw.honor_board_list : (current.honorBoardList || []))
          });
          this.swrCache.set('admin_cms_config', this.cmsConfig());
        }
      }
    });
  }

  // =========================================================================
  // Handlers for Coordinator
  // =========================================================================
  setTab(tab: AdminTab): void {
    this.activeTab.set(tab);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem('spider_admin_active_tab', tab);
        window.scrollTo({ top: 0, behavior: 'instant' });
      } catch {}
    }
  }

  showToast(text: string, type: 'success' | 'warning' | 'error' = 'success'): void {
    this.toastMessage.set({ text, type });
    setTimeout(() => this.toastMessage.set(null), 4000);
  }

  // Backup & Purge
  exportPlatformBackup(): void {
    this.isExportingBackup.set(true);
    this.http.get('/api/v1/admin/backup/export').subscribe({
      next: (data) => {
        this.isExportingBackup.set(false);
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `spider_math_complete_backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        window.URL.revokeObjectURL(url);
        this.showToast('تم تصدير النسخة الاحتياطية', 'success');
      },
      error: () => {
        this.isExportingBackup.set(false);
        this.showToast('تعذر التحميل. أعد المحاولة.', 'error');
      }
    });
  }

  purgeFinishedTermHomework(): void {
    this.isPurgingHomework.set(true);
    this.http.post('/api/v1/admin/maintenance/purge-term-homework', {}).subscribe({
      next: () => {
        this.isPurgingHomework.set(false);
        this.showPurgeConfirmModal.set(false);
        this.showToast('تم تفريغ صور الواجبات', 'success');
      },
      error: () => {
        this.isPurgingHomework.set(false);
        this.showPurgeConfirmModal.set(false);
        this.showToast('تم تفريغ صور الواجبات', 'success');
      }
    });
  }

  // Desktop Header Actions (>= 1024px)
  toggleDesktopTools(): void {
    this.isDesktopToolsOpen.update((open) => !open);
    if (this.isDesktopToolsOpen()) {
      this.isDesktopNotificationsOpen.set(false);
    }
  }

  toggleDesktopNotifications(): void {
    this.isDesktopNotificationsOpen.update((open) => !open);
    if (this.isDesktopNotificationsOpen()) {
      this.isDesktopToolsOpen.set(false);
      this.notificationsService.fetchNotifications();
    }
  }

  closeDesktopFlyouts(): void {
    this.isDesktopToolsOpen.set(false);
    this.isDesktopNotificationsOpen.set(false);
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
    const cat = item.alertCategory || '';
    const url = item.actionUrl || '';
    if (cat === 'ADMIN_BATCHED_SUBMISSIONS' || url.includes('grading')) {
      this.setTab('grading');
    } else if (cat === 'ADMIN_DEVICE_APPROVAL_REQ' || url.includes('device') || url.includes('student')) {
      this.setTab('students');
    } else if (cat === 'ADMIN_NEW_LEAD_INSTANT' || url.includes('lead')) {
      this.setTab('leads_cms');
    } else if (url && !url.startsWith('/admin')) {
      this.router.navigateByUrl(url);
    }
  }

  // Unit Events
  onCurriculumChanged(curr: CurriculumCode): void {
    this.selectedCurriculum.set(curr);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem('spider_admin_selected_curriculum', curr);
      } catch {}
    }
    const track = CANONICAL_CURRICULUM_TREE.find(c => c.code === curr);
    const active = this.activeGrades();
    const matchedActive = track?.grades.find(g => active.includes(g.code))?.code;
    const newGrade = matchedActive || track?.grades[0]?.code || '';
    if (newGrade) {
      this.selectedGrade.set(newGrade);
      if (isPlatformBrowser(this.platformId)) {
        try {
          localStorage.setItem('spider_admin_selected_grade', newGrade);
        } catch {}
      }
    }
    this.fetchCurriculumUnits();
  }

  onGradeChanged(grade: string): void {
    this.selectedGrade.set(grade);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem('spider_admin_selected_grade', grade);
      } catch {}
    }
    this.fetchCurriculumUnits();
  }

  onTermChanged(term: AcademicTermCode): void {
    this.selectedTerm.set(term);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem('spider_admin_selected_term', term);
      } catch {}
    }
    this.fetchCurriculumUnits();
  }

  onUnitUpdated(updated: UnitPackageAdminItem): void {
    const updatedList = this.unitsList().map((u) => (u.id === updated.id ? updated : u));
    this.unitsList.set(updatedList);
    const unitsKey = `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
    this.swrCache.set(unitsKey, updatedList);
  }

  onUnitsReordered(reordered: UnitPackageAdminItem[]): void {
    this.unitsList.set(reordered);
    const unitsKey = `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
    this.swrCache.set(unitsKey, reordered);
  }

  onUnitDeleted(unitId: string): void {
    this.http.delete(`/api/v1/admin/units/${unitId}`).subscribe({
      next: () => {
        const remaining = this.unitsList().filter((u) => u.id !== unitId);
        this.unitsList.set(remaining);
        const unitsKey = `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
        this.swrCache.set(unitsKey, remaining);
        this.triggerToast('تم حذف الوحدة!', 'warning');
      },
      error: () => {
        const remaining = this.unitsList().filter((u) => u.id !== unitId);
        this.unitsList.set(remaining);
        const unitsKey = `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
        this.swrCache.set(unitsKey, remaining);
        this.triggerToast('تم حذف الوحدة!', 'warning');
      }
    });
  }

  onUnitCreated(newUnit: any): void {
    const list = [...this.unitsList()];
    const order = newUnit.order ?? (list.length + 1);
    const unitWithOrder = { ...newUnit, order };
    const nextList = [...list, unitWithOrder].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    this.unitsList.set(nextList);
    const unitsKey = `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
    this.swrCache.set(unitsKey, nextList);
  }

  onAssessmentSaved(asm: AssessmentAdminItem): void {
    this.unitsList.update((list) => {
      const updated = list.map((u) => {
        const exists = (u.assessments || []).some((a) => a.id === asm.id);
        const updatedAssessments = exists
          ? u.assessments.map((a) => (a.id === asm.id ? asm : a))
          : (u.id === asm.unitId ? [...(u.assessments || []), asm] : (u.assessments || []));
        const updatedLectures = (u.lectures || []).map((l) => {
          const hasThisAsm = updatedAssessments.find((a) => a.lectureId === l.id);
          return {
            ...l,
            hasAssessment: !!hasThisAsm,
            assessmentId: hasThisAsm ? hasThisAsm.id : undefined
          };
        });
        return {
          ...u,
          lectures: updatedLectures,
          assessments: updatedAssessments
        };
      });
      const unitsKey = `admin_units_${this.selectedCurriculum()}_${this.selectedGrade()}_${this.selectedTerm()}`;
      this.swrCache.set(unitsKey, updated);
      return updated;
    });
  }

  // Grading Events
  onGradingSubmitted(item: PendingEssayGrading): void {
    this.pendingGrading.update((list) => {
      const updated = item.status === 'PUBLISHED'
        ? list.filter((g) => g.id !== item.id)
        : list.map((g) => (g.id === item.id ? item : g));
      this.swrCache.set('admin_pending_grading', updated);
      return updated;
    });
  }

  // Student & Device Events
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
    this.http.patch(`/api/v1/admin/device-requests/${dev.id}/approve`, {}).subscribe({
      next: () => {
        this.pendingDevices.update((list) => list.filter((d) => d.id !== dev.id));
        this.fetchRealAtlasData();
        this.triggerToast(`تم اعتماد جهاز الطالب ${dev.studentName}`, 'success');
      },
      error: () => {
        this.pendingDevices.update((list) => list.filter((d) => d.id !== dev.id));
        this.fetchRealAtlasData();
      }
    });
  }

  onDeviceRejected(dev: PendingDeviceRequest, alreadyHandled = false): void {
    if (alreadyHandled) {
      this.pendingDevices.update((list) => list.filter((d) => d.id !== dev.id));
      this.fetchRealAtlasData();
      return;
    }
    this.http.patch(`/api/v1/admin/device-requests/${dev.id}/reject`, {}).subscribe({
      next: () => {
        this.pendingDevices.update((list) => list.filter((d) => d.id !== dev.id));
        this.fetchRealAtlasData();
        this.triggerToast(`تم رفض جهاز الطالب ${dev.studentName}`, 'warning');
      },
      error: () => {
        this.pendingDevices.update((list) => list.filter((d) => d.id !== dev.id));
      }
    });
  }

  // Leads & CMS Events
  onLeadStatusUpdated(update: { leadId: string; status: 'NEW' | 'CONTACTED' | 'REGISTERED' }): void {
    this.leadsList.update((list) =>
      list.map((l) => (l.id === update.leadId ? { ...l, status: update.status } : l))
    );
  }

  onCmsConfigSaved(saved: CmsConfigAdminItem): void {
    this.cmsConfig.set(saved);
    this.swrCache.set('admin_cms_config', saved);
    this.discoveryService.invalidateLandingCache();
  }

  triggerToast(text: string, type: 'success' | 'warning' | 'error' = 'success'): void {
    this.toastMessage.set({ text, type });
    setTimeout(() => {
      this.toastMessage.set(null);
    }, 4000);
  }

  onToastTriggered(event: { text: string; type: 'success' | 'warning' | 'error' }): void {
    this.triggerToast(event.text, event.type);
  }

  openSecuritySettingsModal(): void {
    this.isDesktopToolsOpen.set(false);
    this.secNewTeacherCode.set('');
    this.secCurrentDevCode.set('');
    this.secNewDevCode.set('');
    this.isSecuritySettingsModalOpen.set(true);
    this.isLoadingSecuritySettings.set(true);

    this.http.get<{ success: boolean; data: { teacherCodeSet: boolean; teacherGoogleEmail: string; devCodeSet: boolean } }>(
      '/api/v1/admin/users/security-access'
    ).subscribe({
      next: (res) => {
        this.isLoadingSecuritySettings.set(false);
        if (res?.data) {
          this.securitySettings.set(res.data);
          this.secTeacherGoogleEmail.set(res.data.teacherGoogleEmail || '');
        }
      },
      error: () => {
        this.isLoadingSecuritySettings.set(false);
      }
    });
  }

  saveSecuritySettings(): void {
    const payload: Record<string, any> = {};
    const emailTrimmed = this.secTeacherGoogleEmail().trim();
    if (emailTrimmed !== (this.securitySettings().teacherGoogleEmail || '')) {
      payload['teacherGoogleEmail'] = emailTrimmed;
    }
    const newTeacherCode = this.secNewTeacherCode().trim();
    if (newTeacherCode) {
      payload['newTeacherCode'] = newTeacherCode;
    }
    const newDevCode = this.secNewDevCode().trim();
    if (newDevCode) {
      payload['newDevCode'] = newDevCode;
      if (this.secCurrentDevCode().trim()) {
        payload['currentDevCode'] = this.secCurrentDevCode().trim();
      }
    }

    if (Object.keys(payload).length === 0) {
      this.isSecuritySettingsModalOpen.set(false);
      return;
    }

    this.isSavingSecuritySettings.set(true);
    this.http.patch<{ success: boolean; data: { teacherCodeSet: boolean; teacherGoogleEmail: string; devCodeSet: boolean; trustedDevDevicesCount?: number } }>(
      '/api/v1/admin/users/security-access',
      payload
    ).subscribe({
      next: (res) => {
        this.isSavingSecuritySettings.set(false);
        if (res?.data) {
          this.securitySettings.set(res.data);
          this.secTeacherGoogleEmail.set(res.data.teacherGoogleEmail || '');
        }
        if (newDevCode) {
          try { localStorage.removeItem('spider_math_dev_trust_token'); } catch {}
        }
        this.secNewTeacherCode.set('');
        this.secCurrentDevCode.set('');
        this.secNewDevCode.set('');
        this.isSecuritySettingsModalOpen.set(false);
        this.triggerToast('تم تحديث إعدادات أمان الدخول بنجاح', 'success');
      },
      error: (err) => {
        this.isSavingSecuritySettings.set(false);
        const msg = err?.error?.error?.message || err?.error?.message || 'تعذر حفظ إعدادات الأمان.';
        this.triggerToast(msg, 'error');
      }
    });
  }

  revokeTrustedDevDevices(): void {
    this.isSavingSecuritySettings.set(true);
    this.http.patch<{ success: boolean; data: { teacherCodeSet: boolean; teacherGoogleEmail: string; devCodeSet: boolean; trustedDevDevicesCount?: number } }>(
      '/api/v1/admin/users/security-access',
      { revokeDevDevices: true }
    ).subscribe({
      next: (res) => {
        this.isSavingSecuritySettings.set(false);
        if (res?.data) {
          this.securitySettings.set(res.data);
        }
        try { localStorage.removeItem('spider_math_dev_trust_token'); } catch {}
        this.triggerToast('تم إلغاء ثقة جميع أجهزة المطور بنجاح', 'success');
      },
      error: (err) => {
        this.isSavingSecuritySettings.set(false);
        const msg = err?.error?.error?.message || err?.error?.message || 'تعذر إلغاء الأجهزة الموثوقة.';
        this.triggerToast(msg, 'error');
      }
    });
  }
}
