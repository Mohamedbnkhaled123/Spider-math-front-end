import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { StudentOverviewComponent } from './student-overview.component';
import { AuthService } from '../../../core/auth/auth.service';

describe('StudentOverviewComponent', () => {
  let component: StudentOverviewComponent;
  let fixture: ComponentFixture<StudentOverviewComponent>;
  let httpMock: HttpTestingController;
  let authService: AuthService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [StudentOverviewComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    fixture = TestBed.createComponent(StudentOverviewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    authService.currentUser.set(null);
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should toggle academic terms correctly', () => {
    expect(component.selectedTerm()).toBe('TERM_1');
    component.setTerm('TERM_2');
    expect(component.selectedTerm()).toBe('TERM_2');
  });

  it('should compute overall watch percentage', () => {
    const pct = component.overallWatchPercentage();
    expect(pct).toBeGreaterThanOrEqual(0);
    expect(pct).toBeLessThanOrEqual(100);
  });

  it('should not render a duplicated notification bell or dropdown inside student-overview', () => {
    const hostEl: HTMLElement = fixture.nativeElement;
    expect(hostEl.querySelector('.notifications-dropdown')).toBeNull();
    expect(httpMock.match('/api/v1/notifications?limit=10').length).toBe(0);
  });

  it('should open profile modal and select new avatar', () => {
    authService.setSession('test_token', {
      _id: 'std_123',
      full_name: 'Mohammed Khaled',
      email: 'mohammed@spidermath.edu',
      role: 'STUDENT',
      avatar_url: '/assets/avatars/student-avatar-01.webp'
    });

    component.openProfileModal();
    expect(component.isProfileModalOpen()).toBeTrue();
    expect(component.editFullName()).toBe('Mohammed Khaled');
    expect(component.editAvatarUrl()).toBe('/assets/avatars/student-avatar-01.webp');

    // Select a different preset avatar
    component.selectAvatar('/assets/avatars/student-avatar-07.webp');
    expect(component.editAvatarUrl()).toBe('/assets/avatars/student-avatar-07.webp');
    expect(component.isCustomUploadedAvatar()).toBeFalse();

    component.closeProfileModal();
    expect(component.isProfileModalOpen()).toBeFalse();
  });

  it('should send both avatarUrl and avatar_url on saveProfile and update auth session', () => {
    authService.setSession('test_token', {
      _id: 'std_456',
      full_name: 'Sara Omar',
      email: 'sara@spidermath.edu',
      role: 'STUDENT',
      avatar_url: '/assets/avatars/student-avatar-02.webp'
    });

    component.openProfileModal();
    component.selectAvatar('/assets/avatars/student-avatar-11.webp');

    component.saveProfile();
    expect(component.isSavingProfile()).toBeTrue();

    const req = httpMock.expectOne('/api/v1/auth/profile');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body.avatarUrl).toBe('/assets/avatars/student-avatar-11.webp');
    expect(req.request.body.avatar_url).toBe('/assets/avatars/student-avatar-11.webp');

    req.flush({
      success: true,
      data: {
        user: {
          fullName: 'Sara Omar',
          avatarUrl: '/assets/avatars/student-avatar-11.webp',
          avatar_url: '/assets/avatars/student-avatar-11.webp'
        }
      }
    });

    expect(component.isSavingProfile()).toBeFalse();
    expect(authService.currentUser()?.avatar_url).toBe('/assets/avatars/student-avatar-11.webp');
    expect(authService.currentUser()?.avatarUrl).toBe('/assets/avatars/student-avatar-11.webp');
  });

  it('should render modal with pinned header, scrollable body, and pinned footer when open', () => {
    component.openProfileModal();
    fixture.detectChanges();

    const modalEl: HTMLElement = fixture.nativeElement;
    // Check backdrop fits safe viewport clearance without min-h-full overflow
    const backdrop = modalEl.querySelector('[role="dialog"]') as HTMLElement;
    expect(backdrop).toBeTruthy();
    expect(backdrop.classList.contains('min-h-full')).toBeFalse();

    // Check card has flex-col, overflow-hidden, !max-w-xl and max-h-full limit
    const card = backdrop.querySelector('.spider-rim-glass-card') as HTMLElement;
    expect(card).toBeTruthy();
    expect(card.classList.contains('flex-col')).toBeTrue();
    expect(card.classList.contains('overflow-hidden')).toBeTrue();
    expect(card.classList.contains('!max-w-xl')).toBeTrue();
    expect(card.classList.contains('max-h-full')).toBeTrue();

    // Check scrollable body has overflow-y-auto and overscroll-contain
    const scrollableBody = card.querySelector('.overflow-y-auto.overscroll-contain') as HTMLElement;
    expect(scrollableBody).toBeTruthy();
    expect(scrollableBody.classList.contains('flex-1')).toBeTrue();

    // Check pinned footer with action buttons
    const footer = card.querySelector('.shrink-0.border-t') as HTMLElement;
    expect(footer).toBeTruthy();
  });

  it('should format student track badge accurately including legacy AMERICAN US_GRADE_1 records', () => {
    authService.setSession('test_token', {
      _id: 'std_heba_c',
      full_name: 'Heba c',
      email: 'heba@spidermath.edu',
      role: 'STUDENT',
      curriculum: 'AMERICAN',
      grade_level: 'US_GRADE_1'
    });

    component.langService.setLanguage('en');
    const enLabel = component.getStudentTrackBadgeLabel();
    expect(enLabel).toContain('International Curriculum');
    expect(enLabel).toContain('Gr 1');

    component.langService.setLanguage('ar');
    const arLabel = component.getStudentTrackBadgeLabel();
    expect(arLabel).toContain('المناهج الدولية');
  });

  it('should show subscribed active units even when grade has unsubscribed units', () => {
    authService.setSession('test_token', {
      _id: 'std_heba_c2',
      full_name: 'Heba c',
      email: 'heba2@spidermath.edu',
      role: 'STUDENT',
      curriculum: 'AMERICAN',
      grade_level: 'US_GRADE_1'
    });

    component.fetchRealStudentData();
    const reqs = httpMock.match((r) => r.url.startsWith('/api/v1/units'));
    expect(reqs.length).toBeGreaterThan(0);

    reqs[0].flush({
      success: true,
      data: [
        {
          _id: 'unit_numbers',
          title_ar: 'Numbers',
          title_en: 'Numbers',
          curriculum: 'INTERNATIONAL',
          grade_level: 'US_GRADE_1',
          academic_term: 'TERM_1',
          lectures_count: 2,
          quizzes_count: 1,
          isSubscribed: true
        },
        {
          _id: 'unit_locked',
          title_ar: 'Algebra',
          title_en: 'Algebra',
          curriculum: 'INTERNATIONAL',
          grade_level: 'US_GRADE_1',
          academic_term: 'TERM_1',
          lectures_count: 1,
          quizzes_count: 0,
          isSubscribed: false
        }
      ]
    });

    expect(component.units().length).toBe(1);
    expect(component.units()[0]._id).toBe('unit_numbers');

    const contentsReqs = httpMock.match('/api/v1/units/unit_numbers/curriculum-contents');
    expect(contentsReqs.length).toBe(1);
    contentsReqs[0].flush({
      success: true,
      data: {
        isSubscribed: true,
        isExpired: false,
        lectures: [
          { _id: 'lec_1', title_ar: 'Counting 1-10', order_index: 1, video_duration_sec: 300, youtube_video_id: 'abc' }
        ]
      }
    });

    expect(component.lectures().length).toBe(1);
    expect(component.lectures()[0].titleAr).toBe('Counting 1-10');
  });

  it('should render zero Arabic characters or Arabic-Indic digits in English mode even with Arabic-only fallback data', () => {
    authService.setSession('test_token', {
      _id: 'std_en_1',
      full_name: 'Omar Ali',
      email: 'omar@spidermath.edu',
      role: 'STUDENT',
      curriculum: 'EGYPTIAN',
      grade_level: 'SEC_3',
      student_ha_code: 'HA4920',
      total_xp: 250
    });
    component.langService.setLanguage('en');

    component.completedGrades.set([
      {
        id: 'sub_1',
        submissionId: 'sub_1',
        assessmentId: 'asm_1',
        titleAr: 'رياضه',
        titleEn: '',
        unitTitleAr: 'رياضه',
        unitTitleEn: '',
        score: null,
        maxScore: 5,
        percentage: null,
        gradeLabelAr: 'في انتظار التصحيح اليدوي',
        gradeLabelEn: 'Pending Manual Review',
        status: 'PENDING_REVIEW',
        isPending: true,
        gradedBy: 'في انتظار التصحيح اليدوي',
        gradedByAr: 'في انتظار التصحيح اليدوي',
        gradedByEn: 'Pending Manual Review',
        gradedDateAr: '١٧ نوفمبر ٢٠٢٦',
        gradedDateEn: 'Nov 17, 2026',
        gradedAtIso: '2026-11-17T10:00:00.000Z',
        feedbackUrl: '/student/submissions/sub_1/feedback'
      }
    ]);

    component.lectures.set([
      {
        id: 'lec_en_1',
        unitId: 'u_en_1',
        unitTitleAr: 'رياضه',
        unitTitleEn: 'Math Unit',
        titleAr: 'محاضرة 1',
        titleEn: 'Lecture 1',
        durationMinutes: 15,
        videoDurationSec: 900,
        isWatched: true,
        watchProgressPercentage: 100,
        xpReward: 50,
        actionUrl: '/student/units/u_en_1?lectureId=lec_en_1'
      }
    ]);

    component.dueQuizzes.set([
      {
        id: 'asm_1',
        lectureId: 'lec_en_1',
        titleAr: 'رياضه',
        titleEn: '',
        unitTitleAr: 'رياضه',
        unitTitleEn: 'Course Unit',
        categoryType: 'LECTURE_QUIZ',
        categoryLabelAr: 'كويز درس',
        categoryLabelEn: 'Lesson Quiz',
        questionsCount: 1,
        totalPoints: 5,
        xpReward: 50,
        dueDateAr: 'تم التسليم بنجاح',
        dueDateEn: 'Submitted Successfully',
        canStart: false,
        isCompleted: true,
        isPending: true,
        statusNote: 'تم التسليم — في انتظار التصحيح اليدوي',
        statusNoteEn: 'Submitted — Pending manual grading',
        assessmentUrl: '/student/assessments/asm_1',
        feedbackUrl: '/student/submissions/sub_1/feedback'
      }
    ]);

    component.leaderboard.set([
      { rank: 1, studentId: 'std_en_1', studentName: 'Omar Ali (أنت)', haCode: 'HA4920', totalXp: 250, isCurrentUser: true }
    ]);

    fixture.detectChanges();
    const containerText = (fixture.nativeElement.querySelector('.student-overview-container')?.textContent || '') as string;

    expect(/[\u0600-\u06FF\u0660-\u0669]/.test(containerText)).toBeFalse();
    expect(containerText).toContain('Pending Review');
    expect(containerText).toContain('Omar Ali (You)');
  });

  it('should render zero leaked English labels (XP, Lv., Mastery, 1st/2nd/3rd) in Arabic mode', () => {
    authService.setSession('test_token', {
      _id: 'std_ar_1',
      full_name: 'طالب متفوق',
      email: 'student@spidermath.edu',
      role: 'STUDENT',
      curriculum: 'EGYPTIAN',
      grade_level: 'SEC_3',
      student_ha_code: 'HA4920',
      total_xp: 250
    });
    component.langService.setLanguage('ar');

    component.completedGrades.set([
      {
        id: 'sub_2',
        submissionId: 'sub_2',
        assessmentId: 'asm_2',
        titleAr: 'اختبار الجبر',
        titleEn: 'Algebra Quiz',
        unitTitleAr: 'الوحدة الأولى',
        unitTitleEn: 'Unit 1',
        score: 9,
        maxScore: 10,
        percentage: 90,
        gradeLabelAr: 'ممتاز (Mastery)',
        gradeLabelEn: 'Excellent',
        status: 'PUBLISHED',
        isPending: false,
        gradedBy: 'م/ هبة عبدالوهاب',
        gradedDateAr: '١٨ نوفمبر ٢٠٢٦',
        feedbackUrl: '/student/submissions/sub_2/feedback'
      }
    ]);

    component.leaderboard.set([
      { rank: 1, studentId: 'std_ar_1', studentName: 'طالب متفوق', haCode: 'HA4920', totalXp: 250, isCurrentUser: true },
      { rank: 2, studentId: 'std_ar_2', studentName: 'أحمد علي', haCode: 'HA4921', totalXp: 200, isCurrentUser: false },
      { rank: 3, studentId: 'std_ar_3', studentName: 'سارة حسن', haCode: 'HA4922', totalXp: 150, isCurrentUser: false }
    ]);

    fixture.detectChanges();
    const containerText = (fixture.nativeElement.querySelector('.student-overview-container')?.textContent || '') as string;
    const withoutAllowedCode = containerText.replace(/HA4920|HA4921|HA4922/g, '');

    expect(/[A-Za-z]/.test(withoutAllowedCode)).toBeFalse();
    expect(containerText).toContain('HA4920');
    expect(containerText).not.toContain('المستوى');
    expect(containerText).not.toContain('الترم الأول (نشط)');
    expect(containerText).toContain('نقطة');
  });

  it('should immediately tear down student overview DOM when isLoggingOut is true to avoid empty fallback flash', () => {
    expect(fixture.nativeElement.querySelector('.student-overview-container')).toBeTruthy();

    authService.isLoggingOut.set(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.student-overview-container')).toBeNull();

    authService.isLoggingOut.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.student-overview-container')).toBeTruthy();
  });

  it('should keep IN_PROGRESS attempts out of completedGrades and mark the quiz card as resumable instead of submitted', () => {
    httpMock.match('/api/v1/assessments/my-submissions');
    (component as any).rawAssessmentsList.set([
      {
        _id: 'asm_active_1',
        title_ar: 'اختبار جاري',
        title_en: 'Active Exam',
        assessment_type: 'QUIZ',
        total_points: 18,
        max_attempts: 1,
        time_limit_minutes: 30,
        questions: [{ _id: 'q1', points: 18 }]
      }
    ]);

    component.fetchCompletedGrades();
    const req = httpMock.expectOne('/api/v1/assessments/my-submissions');
    req.flush({
      success: true,
      data: [
        {
          id: 'sub_prog_1',
          submissionId: 'sub_prog_1',
          assessmentId: 'asm_active_1',
          titleAr: 'اختبار جاري',
          titleEn: 'Active Exam',
          unitTitleAr: 'الوحدة الأولى',
          unitTitleEn: 'Unit 1',
          score: null,
          maxScore: 18,
          percentage: null,
          gradeLabelAr: 'قيد الحل الآن',
          gradeLabelEn: 'In Progress',
          status: 'IN_PROGRESS',
          syncQueueStatus: 'IN_PROGRESS',
          isInProgress: true,
          isPending: false,
          gradedBy: 'لم يُسلّم بعد',
          gradedDateAr: '22/11/2026',
          feedbackUrl: ''
        }
      ]
    });

    expect(component.isSubmissionsSynced()).toBeTrue();
    expect(component.completedGrades().length).toBe(0);
    expect(component.dueQuizzes().length).toBe(1);
    expect(component.dueQuizzes()[0].isInProgress).toBeTrue();
    expect(component.dueQuizzes()[0].isCompleted).toBeFalse();
    expect(component.dueQuizzes()[0].canStart).toBeTrue();
  });

  it('should render KPI metrics 2x2 on mobile, student-units-section as block with only enrolled units, and omit redundant lectures log & duplicate catalog', () => {
    component.isLoadingUnits.set(false);
    component.isSubmissionsSynced.set(true);
    component.units.set([
      {
        _id: 'unit_1',
        titleAr: 'الوحدة الأولى',
        titleEn: 'Unit 1',
        descriptionAr: '',
        descriptionEn: '',
        type: 'STUDY_UNIT',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        totalLectures: 1,
        completedLectures: 0,
        completionPercentage: 0,
        totalQuizzes: 1,
        completedQuizzes: 0,
        isActive: true
      }
    ]);
    fixture.detectChanges();

    const hostEl: HTMLElement = fixture.nativeElement;
    const kpiGrid = hostEl.querySelector('[data-testid="student-kpi-metrics-grid"]');
    const unitsHost = hostEl.querySelector('app-student-units-section') as HTMLElement | null;
    const quizzesGradesHost = hostEl.querySelector('app-student-quizzes-grades-section');

    expect(kpiGrid?.classList.contains('grid-cols-2')).toBeTrue();
    expect(kpiGrid?.classList.contains('lg:grid-cols-4')).toBeTrue();
    expect(unitsHost).toBeTruthy();
    expect(unitsHost!.classList.contains('block')).toBeTrue();
    expect(getComputedStyle(unitsHost!).display).toBe('block');
    expect(quizzesGradesHost).toBeNull();

    expect(hostEl.querySelector('[data-testid="student-enrolled-units-section"]')).toBeTruthy();
    expect(hostEl.textContent).toContain('الوحدة الأولى');
    expect(hostEl.textContent).not.toContain('سجل المحاضرات');
    expect(hostEl.textContent).not.toContain('الوحدات الدراسية المتاحة');
  });

  it('should hide Watch Rate on PDF-only and Quiz-only enrolled unit cards and treat Quiz-only units as non-empty', () => {
    component.isLoadingUnits.set(false);
    component.units.set([
      {
        _id: 'unit_pdf_1',
        order: 1,
        titleAr: 'وحدة الملازم',
        titleEn: 'Handouts Unit',
        descriptionAr: '',
        descriptionEn: '',
        type: 'STUDY_UNIT',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        totalLectures: 1,
        completedLectures: 1,
        completionPercentage: 100,
        totalQuizzes: 0,
        completedQuizzes: 0,
        isActive: true,
        lectures: [
          {
            id: 'lec_pdf_only',
            order: 1,
            titleAr: 'ملزمة القوانين الشاملة',
            hasVideo: false,
            hasPdf: true,
            pdfPagesCount: 12,
            durationMinutes: 0,
            videoDurationSec: 0,
            isWatched: true,
            watchProgressPercentage: 100,
            actionUrl: '/student/units/unit_pdf_1?lectureId=lec_pdf_only'
          }
        ]
      },
      {
        _id: 'unit_quiz_only',
        order: 2,
        titleAr: 'Unit 1',
        titleEn: 'Unit 1',
        descriptionAr: '',
        descriptionEn: '',
        type: 'STUDY_UNIT',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'PREP_3',
        term: 'TERM_1',
        totalLectures: 0,
        completedLectures: 0,
        completionPercentage: 0,
        totalQuizzes: 2,
        completedQuizzes: 0,
        isActive: true,
        lectures: []
      }
    ]);
    fixture.detectChanges();

    const hostEl: HTMLElement = fixture.nativeElement;
    expect(hostEl.querySelectorAll('[data-testid="enrolled-unit-watch-rate"]').length).toBe(0);
    expect(hostEl.querySelectorAll('[data-testid="enrolled-unit-soon-badge"]').length).toBe(0);
    expect(hostEl.textContent).toContain('1 / 1');
    expect(hostEl.textContent).toContain('2 اختبارات');
  });

  it('should completely hide the Live Attendance card for non-live students and display it for active live group members', () => {
    const hostEl: HTMLElement = fixture.nativeElement;
    component.liveAttendance.set(null);
    fixture.detectChanges();
    expect(hostEl.querySelector('[data-testid="live-attendance-card"]')).toBeNull();
    expect(hostEl.textContent).not.toContain('نسبة حضور اللايف');

    component.liveAttendance.set({
      isLiveMember: true,
      groups: [
        {
          groupId: 'grp_live_1',
          name: 'مجموعة 3 ثانوي',
          scheduleLabel: 'سبت وثلاثاء 6م',
          subscriptionRenewalDate: '2026-06-25T00:00:00.000Z',
          renewalStatus: 'ACTIVE',
          daysRemaining: 12
        }
      ],
      totalSessions: 4,
      presentCount: 3,
      lateCount: 0,
      excusedCount: 0,
      absentCount: 1,
      attendancePercentage: 75,
      recentSessions: []
    });
    fixture.detectChanges();

    const card = hostEl.querySelector('[data-testid="live-attendance-card"]');
    expect(card).toBeTruthy();
    expect(card?.textContent).toContain('نسبة حضور اللايف');
    expect(card?.textContent).toContain('75%');

    // Multi-group student: urgent RENEWAL_DUE on 2nd group MUST surface prominently along with both group names
    component.liveAttendance.set({
      isLiveMember: true,
      groups: [
        {
          groupId: 'grp_live_1',
          name: 'مجموعة 3 ثانوي',
          scheduleLabel: 'سبت وثلاثاء 6م',
          subscriptionRenewalDate: '2026-06-25T00:00:00.000Z',
          renewalStatus: 'ACTIVE',
          daysRemaining: 12
        },
        {
          groupId: 'grp_live_2',
          name: 'مجموعة برايفِت',
          scheduleLabel: 'Private',
          subscriptionRenewalDate: '2026-06-10T00:00:00.000Z',
          renewalStatus: 'RENEWAL_DUE',
          daysRemaining: 0
        }
      ],
      totalSessions: 4,
      presentCount: 3,
      lateCount: 0,
      excusedCount: 0,
      absentCount: 1,
      attendancePercentage: 75,
      recentSessions: []
    });
    fixture.detectChanges();

    const multiCard = hostEl.querySelector('[data-testid="live-attendance-card"]');
    expect(multiCard?.textContent).toContain('مجموعة 3 ثانوي');
    expect(multiCard?.textContent).toContain('مجموعة برايفِت');
    const badge = multiCard?.querySelector('[data-testid="live-renewal-badge"]');
    expect(badge?.textContent).toContain('مطلوب تجديد اشتراك اللايف');
  });

  it('should keep hero header clean with only grade badge, HA code, and edit profile button (no duplicated nav links)', () => {
    const hostEl: HTMLElement = fixture.nativeElement;
    expect(hostEl.querySelector('[data-testid="overview-edit-profile-btn"]')).toBeTruthy();
    expect(hostEl.querySelector('[data-testid="overview-mistake-bank-link"]')).toBeNull();
    expect(hostEl.querySelector('[data-testid="overview-analytics-link"]')).toBeNull();
    expect(hostEl.querySelector('[data-testid="overview-certificates-link"]')).toBeNull();
    expect(hostEl.querySelector('header a[href^="/"]')).toBeNull();
  });

  it('auto-unlocks an upcoming quiz on focus resume when mobile timer was frozen past available_from', () => {
    const baseMs = Date.now();
    const openAtIso = new Date(baseMs + 5 * 60_000).toISOString();
    const closeAtIso = new Date(baseMs + 60 * 60_000).toISOString();

    component.facade.rawAssessmentsList.set([
      {
        _id: 'asm_overview_sched_1',
        title_ar: 'اختبار أسبوعي مجدول',
        title_en: 'Scheduled Weekly Exam',
        assessment_type: 'QUIZ',
        time_limit_minutes: 30,
        total_points: 10,
        questionsCount: 5,
        max_attempts: 1,
        is_free: true,
        available_from: openAtIso,
        available_until: closeAtIso
      }
    ]);
    component.facade.processDueQuizzes();
    expect(component.dueQuizzes()[0]?.canStart).toBeFalse();

    // Simulate mobile returning to tab 10 minutes later after available_from passed
    spyOn(Date, 'now').and.returnValue(baseMs + 10 * 60_000);
    window.dispatchEvent(new Event('focus'));
    fixture.detectChanges();

    expect(component.dueQuizzes()[0]?.canStart).toBeTrue();
  });
});
