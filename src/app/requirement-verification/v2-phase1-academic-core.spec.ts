import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import {
  DEFAULT_CLIENT_MATH_TOPICS,
  MathTopicsService
} from '../core/services/math-topics.service';
import {
  buildUnitSubscriptionWhatsAppLink,
  buildUnitSubscriptionWhatsAppMessage
} from '../core/utils/whatsapp-link.util';
import { XpSourceBreakdownComponent } from '../shared/components/xp-source-breakdown/xp-source-breakdown.component';
import { IStudentXpBreakdown } from '../core/services/xp-breakdown.service';
import { ChildSubmissionsReportComponent } from '../features/parent-dashboard/child-academic-monitor/child-submissions-report/child-submissions-report.component';
import { buildDueQuizzesList } from '../features/subscribed-student-dashboard/student-overview/student-overview.mappers';
import { FeedbackQuestionReviewListComponent } from '../features/subscribed-student-dashboard/submission-feedback-viewer/feedback-question-review-list/feedback-question-review-list.component';
import { UnitAndLectureModalsComponent } from '../features/super-admin-dashboard/curriculum-studio/unit-and-lecture-modals/unit-and-lecture-modals.component';
import { CurriculumLecturesStore } from '../features/super-admin-dashboard/curriculum-studio/services/curriculum-lectures.store';
import { AssessmentStudioService } from '../features/super-admin-dashboard/assessment-studio/services/assessment-studio.service';
import { AssessmentSettingsFormComponent } from '../features/super-admin-dashboard/assessment-studio/assessment-settings-form/assessment-settings-form.component';
import { AssessmentSettingsFormValue } from '../features/super-admin-dashboard/assessment-studio/assessment-studio.models';

describe('Spider Math V2 Phase 1 — Academic Core Verification', () => {
  describe('R1: Dynamic MathTopicsService', () => {
    let service: MathTopicsService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()]
      });
      service = TestBed.inject(MathTopicsService);
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.verify();
    });

    it('initializes with all 11 canonical math topics immediately before network fetch', () => {
      expect(service.topics().length).toBe(11);
      expect(DEFAULT_CLIENT_MATH_TOPICS.some((t) => t.key === 'algebra')).toBeTrue();
      expect(DEFAULT_CLIENT_MATH_TOPICS.some((t) => t.key === 'calculus')).toBeTrue();
      expect(service.resolveTopicLabel('trigonometry', true)).toBe('حساب المثلثات');
      expect(service.resolveTopicLabel('trigonometry', false)).toBe('Trigonometry');
    });

    it('loads live topics from /api/v1/topics and appends newly created custom topics', () => {
      service.loadTopics(true);
      const req = httpMock.expectOne('/api/v1/topics');
      expect(req.request.method).toBe('GET');
      req.flush({
        success: true,
        data: [
          {
            id: 't1',
            key: 'algebra',
            nameAr: 'الجبر',
            nameEn: 'Algebra',
            orderIndex: 1,
            isSystem: true,
            isActive: true
          }
        ]
      });
      expect(service.topics().length).toBe(1);

      service.createTopic({ name_ar: 'الجبر الخطي', name_en: 'Linear Algebra', order_index: 12 }).subscribe();
      const postReq = httpMock.expectOne('/api/v1/admin/topics');
      expect(postReq.request.method).toBe('POST');
      postReq.flush({
        success: true,
        data: {
          id: 't_custom',
          key: 'linear_algebra',
          nameAr: 'الجبر الخطي',
          nameEn: 'Linear Algebra',
          orderIndex: 12,
          isSystem: false,
          isActive: true
        }
      });

      expect(service.topics().length).toBe(2);
      expect(service.resolveTopicLabel('linear_algebra', true)).toBe('الجبر الخطي');
    });
  });

  describe('R2 & R4: FeedbackQuestionReviewListComponent (Side-by-Side Essay + Post-Exam Issue Report)', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [FeedbackQuestionReviewListComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();
    });

    it('renders side-by-side comparison for ESSAY questions with student image and step-by-step model answer', () => {
      const fixture = TestBed.createComponent(FeedbackQuestionReviewListComponent);
      fixture.componentRef.setInput('questionsReview', [
        {
          questionId: 'q_essay_1',
          questionOrder: 1,
          questionText: 'أوجد مشتقة الدالة $f(x)=x^2$',
          questionType: 'ESSAY_PHOTO',
          points: 5,
          pointsEarned: 4,
          isCorrect: true,
          studentSolutionImages: [
            { imageUrl: 'https://res.cloudinary.com/demo/image/upload/student_work.webp', questionOrder: 1 }
          ],
          modelAnswerText: 'الخطوة 1: $f\'(x) = 2x$'
        } as any
      ]);
      fixture.componentRef.setInput('canReportIssue', true);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="essay-side-by-side-review"]')).not.toBeNull();
      expect(el.textContent).toContain('الخطوة 1');
      expect(el.textContent).toContain('إبلاغ عن خطأ');
    });

    it('hides the Report Issue button when canReportIssue is false (pre-reveal / locked)', () => {
      const fixture = TestBed.createComponent(FeedbackQuestionReviewListComponent);
      fixture.componentRef.setInput('questionsReview', [
        {
          questionId: 'q_mcq_1',
          questionOrder: 1,
          questionText: '2 + 2 = ?',
          questionType: 'MCQ',
          points: 2,
          pointsEarned: 2,
          isCorrect: true,
          options: ['3', '4'],
          selectedOptionIndex: 1,
          correctOptionIndex: 1
        } as any
      ]);
      fixture.componentRef.setInput('canReportIssue', false);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).not.toContain('إبلاغ عن خطأ');
    });
  });

  describe('R3: Delayed Score & Answer Reveal in Student Cards & Parent Report', () => {
    it('hides score on locked student due-quiz cards while preserving resultLockedUntil', () => {
      const rows = buildDueQuizzesList(
        [
          {
            _id: 'asm_1',
            title_ar: 'امتحان مؤجل النتيجة',
            assessment_type: 'COMPREHENSIVE_EXAM',
            total_points: 20,
            max_attempts: 1
          }
        ],
        [
          {
            id: 'sub_locked',
            submissionId: 'sub_locked',
            assessmentId: 'asm_1',
            titleAr: 'امتحان مؤجل النتيجة',
            titleEn: 'Locked Exam',
            categoryType: 'COMPREHENSIVE_EXAM',
            score: null,
            maxScore: 20,
            percentage: null,
            status: 'RESULT_LOCKED',
            isPending: false,
            isResultLocked: true,
            resultLockedUntil: '2026-12-30T18:00:00.000Z',
            submittedAt: '2026-12-19T12:00:00.000Z'
          } as any
        ]
      );

      expect(rows.length).toBe(1);
      expect(rows[0].isResultLocked).toBeTrue();
      expect(rows[0].score).toBeUndefined();
      expect(rows[0].resultLockedUntil).toBe('2026-12-30T18:00:00.000Z');
    });

    it('hides score percentages and excludes locked submissions from parent ChildSubmissionsReportComponent', async () => {
      await TestBed.configureTestingModule({
        imports: [ChildSubmissionsReportComponent]
      }).compileComponents();

      const fixture = TestBed.createComponent(ChildSubmissionsReportComponent);
      fixture.componentRef.setInput('submissions', [
        {
          submissionId: 'sub_1',
          assessmentTitleAr: 'امتحان الشهر المؤجل',
          assessmentTitleEn: 'Locked Monthly Exam',
          unitTitleAr: 'الوحدة الأولى',
          category: 'EXAM',
          scorePercentage: null,
          finalTotalScore: null,
          maxScore: 20,
          gradedAt: '2026-12-19',
          status: 'RESULT_LOCKED',
          isPendingReview: false,
          isInProgress: false,
          isResultLocked: true,
          resultLockedUntil: '2026-12-30T18:00:00.000Z',
          mistakeCases: []
        }
      ]);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).not.toContain('100%');
      expect(el.textContent).not.toContain('الدرجة النهائية');
      expect(fixture.componentInstance.submissionsStats().examsGradedCount).toBe(0);
      expect(fixture.componentInstance.submissionsStats().examsAvg).toBe(0);
    });
  });

  describe('R4: AssessmentStudioService Reveal-Now & Issue Reports API', () => {
    let service: AssessmentStudioService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting(), AssessmentStudioService]
      });
      service = TestBed.inject(AssessmentStudioService);
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.verify();
    });

    it('calls reveal-now and issue-reports admin endpoints cleanly', () => {
      let revealedCount = -1;
      service.revealAnswersNow('asm_99').subscribe((res) => {
        revealedCount = res.notifiedStudentsCount ?? -1;
      });
      const revealReq = httpMock.expectOne('/api/v1/admin/assessments/asm_99/reveal-now');
      expect(revealReq.request.method).toBe('POST');
      revealReq.flush({ success: true, data: { answers_revealed_manually: true }, notifiedStudentsCount: 42 });
      expect(revealedCount).toBe(42);

      let openReportsCount = -1;
      service.fetchIssueReports('OPEN').subscribe((res) => {
        openReportsCount = res.data.openCount;
      });
      const listReq = httpMock.expectOne('/api/v1/admin/assessments/issue-reports?status=OPEN');
      expect(listReq.request.method).toBe('GET');
      listReq.flush({ success: true, data: { items: [{ id: 'rep_1', status: 'OPEN' }], totalCount: 1, openCount: 1 } });
      expect(openReportsCount).toBe(1);
    });
  });

  describe('R5: Pre-filled Unit Subscription WhatsApp Link & Dismissible Missing-PDF Warnings', () => {
    it('builds pre-filled WhatsApp message with Unit, Curriculum, Grade, and logged-in student details', () => {
      const msg = buildUnitSubscriptionWhatsAppMessage({
        unitTitle: 'الوحدة الأولى: التفاضل',
        curriculumLabel: 'المنهج المصري',
        gradeLabel: 'الصف الثالث الثانوي',
        termLabel: 'الترم الأول',
        studentName: 'أحمد محمد',
        studentCode: 'HA2040',
        isArabic: true
      });
      expect(msg).toContain('الوحدة الأولى: التفاضل');
      expect(msg).toContain('المنهج المصري');
      expect(msg).toContain('الصف الثالث الثانوي');
      expect(msg).toContain('أحمد محمد');
      expect(msg).toContain('HA2040');

      const link = buildUnitSubscriptionWhatsAppLink('01012345678', {
        unitTitle: 'Unit 1: Calculus',
        curriculumLabel: 'American',
        gradeLabel: 'EST 1',
        isArabic: false
      });
      expect(link.startsWith('https://wa.me/201012345678?text=')).toBeTrue();
      expect(decodeURIComponent(link)).not.toContain('Code:');
    });

    it('shows and dismisses missing-PDF warning inside UnitAndLectureModalsComponent and resets on reopen', async () => {
      await TestBed.configureTestingModule({
        imports: [UnitAndLectureModalsComponent]
      }).compileComponents();

      const fixture = TestBed.createComponent(UnitAndLectureModalsComponent);
      fixture.componentRef.setInput('unitForm', {
        titleAr: '',
        titleEn: '',
        priceEgp: 0,
        originalPriceEgp: null,
        discountPercentage: null,
        isDiscounted: false,
        type: 'STUDY_UNIT'
      });
      fixture.componentRef.setInput('lectureForm', {
        titleAr: 'محاضرة فيديو بدون ملزمة',
        youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        googleDrivePdfFileId: '',
        pdfMaterials: [{ title: '', fileId: '' }],
        isPrintAllowed: true,
        isFreeTrial: false,
        xpReward: 20
      });
      fixture.componentRef.setInput('isLectureModalOpen', true);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="lecture-modal-missing-pdf-warning"]')).not.toBeNull();

      const dismissBtn = el.querySelector<HTMLButtonElement>('[data-testid="dismiss-lecture-modal-missing-pdf-btn"]');
      dismissBtn?.click();
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="lecture-modal-missing-pdf-warning"]')).toBeNull();

      // Reopen modal -> warning resets
      fixture.componentRef.setInput('isLectureModalOpen', false);
      fixture.detectChanges();
      fixture.componentRef.setInput('isLectureModalOpen', true);
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="lecture-modal-missing-pdf-warning"]')).not.toBeNull();
    });

    it('tracks per-lecture missing-PDF dismissal in CurriculumLecturesStore', () => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting(), CurriculumLecturesStore]
      });
      const store = TestBed.inject(CurriculumLecturesStore);

      const videoOnlyLecture = {
        id: 'lec_no_pdf',
        order: 1,
        titleAr: 'شرح بدون ملف',
        youtubeUrl: 'https://youtu.be/abc',
        encryptedVideoId: '',
        googleDrivePdfFileId: '',
        pdfMaterials: [],
        isPrintAllowed: true,
        durationMinutes: 15
      };
      const withPdfLecture = {
        ...videoOnlyLecture,
        id: 'lec_with_pdf',
        googleDrivePdfFileId: 'drive_123'
      };

      expect(store.shouldShowMissingPdfWarning(withPdfLecture)).toBeFalse();
      expect(store.shouldShowMissingPdfWarning(videoOnlyLecture)).toBeTrue();

      store.dismissMissingPdfWarning('lec_no_pdf');
      expect(store.shouldShowMissingPdfWarning(videoOnlyLecture)).toBeFalse();
    });
  });

  describe('XP Source Breakdown Component', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [XpSourceBreakdownComponent]
      }).compileComponents();
    });

    it('renders breakdown across Quiz, Lecture, Homework, Teacher, and Re-grade sources', () => {
      const fixture = TestBed.createComponent(XpSourceBreakdownComponent);
      const mockBreakdown: IStudentXpBreakdown = {
        studentId: 'st_1',
        totalXp: 250,
        trackedSum: 250,
        sources: {
          quiz: { key: 'quiz', labelAr: 'الاختبارات والكويزات', labelEn: 'Quizzes & Exams', xp: 100, percentage: 40, eventsCount: 2 },
          lecture: { key: 'lecture', labelAr: 'مشاهدة المحاضرات', labelEn: 'Lectures', xp: 60, percentage: 24, eventsCount: 3 },
          homework: { key: 'homework', labelAr: 'الواجبات المنزلية', labelEn: 'Homework', xp: 50, percentage: 20, eventsCount: 1 },
          teacher: { key: 'teacher', labelAr: 'تعديل من المعلمة', labelEn: 'Teacher Adjustment', xp: 30, percentage: 12, eventsCount: 1 },
          regrade: { key: 'regrade', labelAr: 'إعادة التصحيح التلقائي', labelEn: 'Auto Re-grade', xp: 10, percentage: 4, eventsCount: 1 },
          legacy: { key: 'legacy', labelAr: 'رصيد سابق', labelEn: 'Previous Balance', xp: 0, percentage: 0, eventsCount: 0 }
        },
        orderedSources: [
          { key: 'quiz', labelAr: 'الاختبارات والكويزات', labelEn: 'Quizzes & Exams', xp: 100, percentage: 40, eventsCount: 2 },
          { key: 'lecture', labelAr: 'مشاهدة المحاضرات', labelEn: 'Lectures', xp: 60, percentage: 24, eventsCount: 3 },
          { key: 'homework', labelAr: 'الواجبات المنزلية', labelEn: 'Homework', xp: 50, percentage: 20, eventsCount: 1 },
          { key: 'teacher', labelAr: 'تعديل من المعلمة', labelEn: 'Teacher Adjustment', xp: 30, percentage: 12, eventsCount: 1 },
          { key: 'regrade', labelAr: 'إعادة التصحيح التلقائي', labelEn: 'Auto Re-grade', xp: 10, percentage: 4, eventsCount: 1 }
        ],
        recentLogs: [
          {
            id: 'log_1',
            xpDelta: 30,
            actionType: 'ADMIN_MANUAL_ADJUSTMENT',
            sourceCategory: 'teacher',
            sourceLabelAr: 'تعديل من المعلمة',
            sourceLabelEn: 'Teacher Adjustment',
            reasonNote: 'مكافأة تفوق',
            createdAt: '2026-12-19T12:00:00.000Z'
          }
        ]
      };

      fixture.componentRef.setInput('breakdown', mockBreakdown);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).toContain('الاختبارات والكويزات');
      expect(el.textContent).toContain('مشاهدة المحاضرات');
      expect(el.textContent).toContain('الواجبات المنزلية');
      expect(el.textContent).toContain('تعديل من المعلمة');
      expect(el.textContent).toContain('250 XP');
    });

    it('handles zero XP cleanly without NaN', () => {
      const fixture = TestBed.createComponent(XpSourceBreakdownComponent);
      const emptyBreakdown: IStudentXpBreakdown = {
        studentId: 'st_empty',
        totalXp: 0,
        trackedSum: 0,
        sources: {
          quiz: { key: 'quiz', labelAr: 'الاختبارات والكويزات', labelEn: 'Quizzes & Exams', xp: 0, percentage: 0, eventsCount: 0 },
          lecture: { key: 'lecture', labelAr: 'مشاهدة المحاضرات', labelEn: 'Lectures', xp: 0, percentage: 0, eventsCount: 0 },
          homework: { key: 'homework', labelAr: 'الواجبات المنزلية', labelEn: 'Homework', xp: 0, percentage: 0, eventsCount: 0 },
          teacher: { key: 'teacher', labelAr: 'تعديل من المعلمة', labelEn: 'Teacher Adjustment', xp: 0, percentage: 0, eventsCount: 0 },
          regrade: { key: 'regrade', labelAr: 'إعادة التصحيح التلقائي', labelEn: 'Auto Re-grade', xp: 0, percentage: 0, eventsCount: 0 },
          legacy: { key: 'legacy', labelAr: 'رصيد سابق', labelEn: 'Previous Balance', xp: 0, percentage: 0, eventsCount: 0 }
        },
        orderedSources: [],
        recentLogs: []
      };

      fixture.componentRef.setInput('breakdown', emptyBreakdown);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).not.toContain('NaN');
      expect(el.textContent).toContain('0 XP');
    });
  });

  describe('Deep Review Regressions (Atomic Delayed Reveal Toggle & Mistakes Tab Model Answer)', () => {
    it('enables both delayedAnswerReveal and isScheduled atomically on FIRST click in AssessmentSettingsFormComponent', async () => {
      await TestBed.configureTestingModule({
        imports: [AssessmentSettingsFormComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();

      const fixture = TestBed.createComponent(AssessmentSettingsFormComponent);
      const initialForm: AssessmentSettingsFormValue = {
        titleAr: 'امتحان تجريبي',
        titleEn: 'Sample Exam',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        unitPackageId: null,
        lectureId: null,
        assessmentType: 'QUIZ',
        calculatorType: 'NONE',
        referenceSheetUrl: null,
        durationMinutes: 30,
        isMultiModule: false,
        module1TimeMinutes: 30,
        module2TimeMinutes: 30,
        passPercentage: 60,
        maxAttempts: 1,
        isScheduled: false,
        availableFrom: null,
        availableUntil: null,
        isPlacementTest: false,
        isFree: false,
        requiresTeacherReview: false,
        requiresPassToUnlockNext: true,
        delayedAnswerReveal: false,
        hideYoutubeSolutionInput: false,
        hideQuestionImageInput: false,
        xpReward: 30
      };

      const emitted: AssessmentSettingsFormValue[] = [];
      fixture.componentRef.setInput('formValue', initialForm);
      fixture.componentInstance.formValueChange.subscribe((val) => emitted.push(val));
      fixture.detectChanges();

      const toggleBtn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '[data-testid="delayed-answer-reveal-toggle"]'
      );
      expect(toggleBtn).not.toBeNull();
      toggleBtn!.click();
      fixture.detectChanges();

      expect(emitted.length).toBe(1);
      expect(emitted[0].delayedAnswerReveal).toBeTrue();
      expect(emitted[0].isScheduled).toBeTrue();
    });

    it('renders step-by-step modelAnswerText inside the MISTAKES_ONLY tab of FeedbackQuestionReviewListComponent', async () => {
      await TestBed.configureTestingModule({
        imports: [FeedbackQuestionReviewListComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();

      const fixture = TestBed.createComponent(FeedbackQuestionReviewListComponent);
      fixture.componentRef.setInput('activeReviewTab', 'MISTAKES_ONLY');
      fixture.componentRef.setInput('customMistakeCases', [
        {
          questionId: 'q_err_1',
          questionOrder: 1,
          questionPromptText: 'حل المعادلة $2x = 6$',
          studentTextAnswer: '2',
          correctAnswerText: '3',
          modelAnswerText: '1. نقسم الطرفين على 2 فينتج $x = 3$',
          errorNote: 'إجابة غير صحيحة'
        }
      ]);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const modelBox = el.querySelector('[data-testid="mistake-model-answer-box"]');
      expect(modelBox).not.toBeNull();
      expect(modelBox?.textContent).toContain('الحل النموذجي بالخطوات');
      expect(modelBox?.textContent).toContain('نقسم الطرفين');
    });
  });
});
