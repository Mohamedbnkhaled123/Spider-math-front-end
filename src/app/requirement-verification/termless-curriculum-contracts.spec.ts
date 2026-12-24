import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CurriculumCode, ICurriculumTrack } from '@core/models';
import {
  CurriculumTrackTermMeta,
  curriculumHasTerms,
  formatCurriculumTermLabel
} from '../core/constants/curriculum-tree.constant';
import { LangService } from '../core/seo-theme-i18n/lang.service';
import { PublicDiscoveryService } from '../core/services/public-discovery.service';
import { CurriculumUnitsViewComponent } from '../shared/components/curriculum-selector-cards/curriculum-units-view/curriculum-units-view.component';
import { LandingPlacementModalComponent } from '../features/guest-portal/landing-home/landing-placement-modal/landing-placement-modal.component';
import { ChildAcademicMonitorComponent } from '../features/parent-dashboard/child-academic-monitor/child-academic-monitor.component';
import { ParentShellComponent } from '../features/parent-dashboard/parent-shell/parent-shell.component';
import { AssessmentEditorModalComponent } from '../features/super-admin-dashboard/assessment-studio/assessment-editor-modal/assessment-editor-modal.component';
import { AssessmentItem } from '../features/super-admin-dashboard/assessment-studio/assessment-studio.models';
import { AssessmentEditorStore } from '../features/super-admin-dashboard/assessment-studio/services/assessment-editor.store';
import { CurriculumStudioComponent } from '../features/super-admin-dashboard/curriculum-studio/curriculum-studio.component';
import { UnitPackageAdminItem } from '../features/super-admin-dashboard/curriculum-studio/curriculum-studio.models';
import {
  buildInitialCurriculaTracks,
  normalizeApiCurriculaTracks
} from '../features/super-admin-dashboard/curriculum-studio/services/curriculum-grades-catalog.util';
import {
  AllQuizSubmissionItem,
  PendingEssayGrading,
  StudentQuizGroup
} from '../features/super-admin-dashboard/interactive-grading-studio/interactive-grading-studio.models';
import { SubmissionsFeedViewsComponent } from '../features/super-admin-dashboard/interactive-grading-studio/submissions-feed-views/submissions-feed-views.component';
import { StudentQuizSummaryEntry } from '../features/super-admin-dashboard/interactive-grading-studio/submissions-feed-views/submissions-feed-views.models';
import { AdminCurriculumCatalogService } from '../features/super-admin-dashboard/shared/admin-curriculum-catalog.service';
import { StudentDetailsModalComponent } from '../features/super-admin-dashboard/students-subscriptions-devices/student-details-modal/student-details-modal.component';
import { getTermDisplayLabel } from '../features/super-admin-dashboard/students-subscriptions-devices/student-promotion.util';
import { StudentPromotionModalComponent } from '../features/super-admin-dashboard/students-subscriptions-devices/student-promotion-modal/student-promotion-modal.component';
import { StudentAdminSummary } from '../features/super-admin-dashboard/students-subscriptions-devices/students-subscriptions-devices.models';
import { StudentsDirectoryListComponent } from '../features/super-admin-dashboard/students-subscriptions-devices/students-directory-list/students-directory-list.component';

const FORBIDDEN_TERM_LABELS: readonly string[] = [
  'الترم الأول',
  'الترم الثاني',
  'الترم 1',
  'الترم 2',
  'Term 1',
  'Term 2'
];

function expectNoTermLeak(text: string | null | undefined, context: string): void {
  const normalized = text ?? '';
  for (const forbidden of FORBIDDEN_TERM_LABELS) {
    expect(normalized).not.toContain(
      forbidden,
      `Expected zero term label leakage ("${forbidden}") in ${context}, got: ${normalized}`
    );
  }
}

function makeTrack(code: string, hasTerms: boolean): ICurriculumTrack {
  return {
    code: code as CurriculumCode,
    nameAr: code,
    nameEn: code,
    hasTerms,
    grades: []
  };
}

function makeStudentSummary(overrides: Partial<StudentAdminSummary>): StudentAdminSummary {
  return {
    id: 'st_default',
    name: 'Test Student',
    role: 'STUDENT',
    haCode: 'HA9001',
    email: 'student@example.com',
    curriculum: 'INTERNATIONAL',
    gradeLevel: 'IGCSE_OL',
    academicTerm: null,
    hasActiveSubscription: true,
    subscriptionStatus: 'ACTIVE',
    totalXp: 120,
    approvedDevices: 1,
    isLocked: false,
    isLeaderboardHidden: false,
    isProfileCompleted: true,
    ...overrides
  };
}

describe('Term-less Curriculum Contracts (R3 Regression)', () => {
  afterEach(() => {
    try {
      localStorage.removeItem('spider_math_lang');
    } catch {
      // ignore in non-browser environments
    }
  });

  describe('Unified curriculumHasTerms & term label helpers', () => {
    it('evaluates curriculumHasTerms across static curricula, AMERICAN + US_GRADE_*, and dynamic tracks', () => {
      expect(curriculumHasTerms('EGYPTIAN')).toBeTrue();
      expect(curriculumHasTerms('EGYPTIAN', 'SEC_3')).toBeTrue();
      expect(curriculumHasTerms('GULF', 'GRADE_10')).toBeTrue();

      expect(curriculumHasTerms('INTERNATIONAL')).toBeFalse();
      expect(curriculumHasTerms('INTERNATIONAL', 'IGCSE_OL')).toBeFalse();
      expect(curriculumHasTerms('AMERICAN')).toBeFalse();
      expect(curriculumHasTerms('AMERICAN', 'US_GRADE_10')).toBeFalse();
      expect(curriculumHasTerms('AMERICAN', 'SAT_MATH')).toBeFalse();
      expect(curriculumHasTerms('ALL')).toBeFalse();
      expect(curriculumHasTerms(null)).toBeFalse();

      const dynamicTracks: readonly CurriculumTrackTermMeta[] = [
        { code: 'EGYPTIAN', hasTerms: true },
        { code: 'GULF', hasTerms: true },
        { code: 'CUSTOM_INTL', hasTerms: false },
        { code: 'SNAKE_INTL', has_terms: false },
        { code: 'TERMED_CUSTOM', hasTerms: true }
      ];
      expect(curriculumHasTerms('CUSTOM_INTL', 'G10', dynamicTracks)).toBeFalse();
      expect(curriculumHasTerms('SNAKE_INTL', 'G11', dynamicTracks)).toBeFalse();
      expect(curriculumHasTerms('TERMED_CUSTOM', 'G9', dynamicTracks)).toBeTrue();

      const disabledEgyptian: readonly CurriculumTrackTermMeta[] = [
        { code: 'EGYPTIAN', hasTerms: false }
      ];
      expect(curriculumHasTerms('EGYPTIAN', 'SEC_1', disabledEgyptian)).toBeFalse();
    });

    it('formatCurriculumTermLabel returns empty string for term-less curricula even with raw TERM_1/TERM_2', () => {
      const tracks: readonly CurriculumTrackTermMeta[] = [
        { code: 'EGYPTIAN', hasTerms: true },
        { code: 'GULF', hasTerms: true },
        { code: 'INTERNATIONAL', hasTerms: false },
        { code: 'AMERICAN', hasTerms: false },
        { code: 'DYNAMIC_TERMLESS', hasTerms: false }
      ];

      for (const curr of ['INTERNATIONAL', 'AMERICAN', 'DYNAMIC_TERMLESS']) {
        for (const term of ['TERM_1', 'TERM_2']) {
          for (const isArabic of [true, false]) {
            expect(
              formatCurriculumTermLabel({
                curriculum: curr,
                gradeLevel: curr === 'AMERICAN' ? 'US_GRADE_10' : 'IGCSE_OL',
                term,
                isArabic,
                tracks,
                defaultTermIfMissing: true
              })
            ).toBe('');
          }
        }
      }

      expect(
        formatCurriculumTermLabel({ curriculum: 'EGYPTIAN', term: 'TERM_1', isArabic: true, tracks })
      ).toBe('الترم الأول');
      expect(
        formatCurriculumTermLabel({ curriculum: 'EGYPTIAN', term: 'TERM_1', isArabic: false, tracks })
      ).toBe('Term 1');
      expect(
        formatCurriculumTermLabel({ curriculum: 'GULF', term: 'TERM_2', isArabic: true, tracks })
      ).toBe('الترم الثاني');
      expect(
        formatCurriculumTermLabel({ curriculum: 'GULF', term: 'TERM_2', isArabic: false, tracks })
      ).toBe('Term 2');
    });

    it('getTermDisplayLabel & AdminCurriculumCatalogService.getTermLabel delegate cleanly and suppress term-less labels', () => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()]
      });
      const catalog = TestBed.inject(AdminCurriculumCatalogService);
      const langService = TestBed.inject(LangService);
      const dynamicTracks: ICurriculumTrack[] = [
        makeTrack('EGYPTIAN', true),
        makeTrack('GULF', true),
        makeTrack('INTERNATIONAL', false),
        makeTrack('CUSTOM_TERMLESS', false)
      ];
      catalog.curriculaTracks.set(dynamicTracks);

      // AdminCurriculumCatalogService.getTermLabel
      langService.setLanguage('ar');
      expect(catalog.getTermLabel('TERM_1', 'INTERNATIONAL', 'IGCSE_OL')).toBe('');
      expect(catalog.getTermLabel('TERM_2', 'AMERICAN', 'US_GRADE_10')).toBe('');
      expect(catalog.getTermLabel('TERM_1', 'CUSTOM_TERMLESS', 'ANY')).toBe('');
      expect(catalog.getTermLabel('TERM_1', 'EGYPTIAN', 'SEC_3')).toBe('الترم الأول');
      expect(catalog.getTermLabel('TERM_2', 'GULF', 'GRADE_10')).toBe('الترم الثاني');

      langService.setLanguage('en');
      expect(catalog.getTermLabel('TERM_1', 'INTERNATIONAL', 'IGCSE_OL')).toBe('');
      expect(catalog.getTermLabel('TERM_2', 'AMERICAN', 'US_GRADE_10')).toBe('');
      expect(catalog.getTermLabel('TERM_1', 'EGYPTIAN', 'SEC_3')).toBe('Term 1');
      expect(catalog.getTermLabel('TERM_2', 'GULF', 'GRADE_10')).toBe('Term 2');

      // getTermDisplayLabel (even with missing term or legacy TERM_1)
      expect(getTermDisplayLabel('INTERNATIONAL', 'IGCSE_OL', 'TERM_1', true, dynamicTracks)).toBe('');
      expect(getTermDisplayLabel('AMERICAN', 'US_GRADE_10', 'TERM_2', false, dynamicTracks)).toBe('');
      expect(getTermDisplayLabel('CUSTOM_TERMLESS', 'G1', 'TERM_1', true, dynamicTracks)).toBe('');
      expect(getTermDisplayLabel('EGYPTIAN', 'SEC_3', 'TERM_1', true, dynamicTracks)).toBe('الترم الأول');
      expect(getTermDisplayLabel('EGYPTIAN', 'SEC_3', 'TERM_2', false, dynamicTracks)).toBe('Term 2');
      expect(getTermDisplayLabel('GULF', 'GRADE_11', 'TERM_1', false, dynamicTracks)).toBe('Term 1');
      expect(getTermDisplayLabel('GULF', 'GRADE_11', 'TERM_2', true, dynamicTracks)).toBe('الترم الثاني');
    });

    it('preserves hasTerms: false across buildInitialCurriculaTracks and normalizeApiCurriculaTracks', () => {
      const initial = buildInitialCurriculaTracks();
      const intlInitial = initial.find((t) => t.code === 'INTERNATIONAL');
      const egyptInitial = initial.find((t) => t.code === 'EGYPTIAN');
      const gulfInitial = initial.find((t) => t.code === 'GULF');
      expect(intlInitial?.hasTerms).toBeFalse();
      expect(egyptInitial?.hasTerms).toBeTrue();
      expect(gulfInitial?.hasTerms).toBeTrue();

      const normalized = normalizeApiCurriculaTracks([
        { code: 'INTERNATIONAL', nameAr: 'الدولية', hasTerms: false, grades: [] },
        { code: 'CUSTOM_NO_TERMS', nameAr: 'مسار خاص', has_terms: false, grades: [] },
        { code: 'EGYPTIAN', nameAr: 'المصري', hasTerms: true, grades: [] }
      ]);
      expect(normalized[0]?.hasTerms).toBeFalse();
      expect(normalized[1]?.hasTerms).toBeFalse();
      expect(normalized[1]?.has_terms).toBeFalse();
      expect(normalized[2]?.hasTerms).toBeTrue();
    });
  });

  describe('DOM Rendering: Grading Submissions (SubmissionsFeedViewsComponent)', () => {
    let httpMock: HttpTestingController;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [SubmissionsFeedViewsComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.match(() => true);
    });

    function createSubmission(overrides: Partial<AllQuizSubmissionItem>): AllQuizSubmissionItem {
      return {
        id: 'sub_1',
        studentId: 'st_1',
        studentName: 'Student One',
        haCode: 'HA1001',
        curriculum: 'INTERNATIONAL',
        gradeLevel: 'IGCSE_OL',
        academicTerm: 'TERM_1',
        assessmentId: 'asm_1',
        assessmentTitle: 'Algebra Quiz',
        assessmentType: 'QUIZ',
        attemptNumber: 1,
        totalPoints: 10,
        mcqAutoScore: 10,
        essayManualScore: 0,
        finalTotalScore: 10,
        scorePercentage: 100,
        status: 'PUBLISHED',
        hasEssayQuestions: false,
        submittedAt: '2026-12-01',
        elapsedTimeSec: 120,
        isSuspiciousFastSolve: false,
        clockTamperDetected: false,
        answers: [],
        ...overrides
      };
    }

    it('never leaks term labels for INTERNATIONAL, AMERICAN, or dynamic hasTerms:false tracks while keeping EGYPTIAN and GULF labels', () => {
      const catalog = TestBed.inject(AdminCurriculumCatalogService);
      const langService = TestBed.inject(LangService);
      catalog.curriculaTracks.set([
        makeTrack('EGYPTIAN', true),
        makeTrack('GULF', true),
        makeTrack('INTERNATIONAL', false),
        makeTrack('AMERICAN', false),
        makeTrack('CUSTOM_TERMLESS', false)
      ]);

      const fixture = TestBed.createComponent(SubmissionsFeedViewsComponent);
      const summaryMap = new Map<string, StudentQuizSummaryEntry>();

      const intlSub = createSubmission({
        id: 'sub_intl',
        studentId: 'st_intl',
        studentName: 'Intl Student',
        haCode: 'HA2001',
        curriculum: 'INTERNATIONAL',
        gradeLevel: 'IGCSE_OL',
        academicTerm: 'TERM_1'
      });
      const amerSub = createSubmission({
        id: 'sub_amer',
        studentId: 'st_amer',
        studentName: 'Amer Student',
        haCode: 'HA2002',
        curriculum: 'AMERICAN',
        gradeLevel: 'US_GRADE_10',
        academicTerm: 'TERM_2'
      });
      const customSub = createSubmission({
        id: 'sub_custom',
        studentId: 'st_custom',
        studentName: 'Custom Student',
        haCode: 'HA2003',
        curriculum: 'CUSTOM_TERMLESS',
        gradeLevel: 'G10',
        academicTerm: 'TERM_1'
      });

      const intlGroup: StudentQuizGroup = {
        studentKey: 'st_intl',
        studentId: 'st_intl',
        haCode: 'HA2001',
        studentName: 'Intl Student',
        curriculum: 'INTERNATIONAL',
        gradeLevel: 'IGCSE_OL',
        academicTerm: 'TERM_1',
        totalQuizzes: 1,
        publishedQuizzes: 1,
        pendingQuizzes: 0,
        inProgressQuizzes: 0,
        quizzes: [intlSub]
      };

      const pendingIntl: PendingEssayGrading = {
        id: 'pend_1',
        studentId: 'st_intl',
        studentName: 'Intl Essay Student',
        haCode: 'HA2001',
        curriculum: 'INTERNATIONAL',
        gradeLevel: 'IGCSE_OL',
        academicTerm: 'TERM_1',
        assessmentId: 'asm_e1',
        assessmentTitle: 'Essay Test',
        questionNumber: 1,
        questionText: 'Solve x + 1 = 2',
        studentAnswerImageWebp: '',
        maxScore: 5,
        awardedScore: 0,
        generalTeacherNote: '',
        mistakes: [],
        status: 'PENDING',
        submittedAt: '10:00'
      };

      // Check BY_STUDENT, BY_SUBMISSION, and CANVAS in both Arabic and English for term-less records
      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);

        fixture.componentRef.setInput('activeStudioTab', 'SUBMISSIONS');
        fixture.componentRef.setInput('viewGroupingMode', 'BY_STUDENT');
        fixture.componentRef.setInput('studentGroups', [intlGroup]);
        fixture.componentRef.setInput('paginatedSubmissions', [intlSub, amerSub, customSub]);
        fixture.componentRef.setInput('filteredPendingSubmissions', [pendingIntl]);
        fixture.componentRef.setInput('expandedStudentKeys', new Set<string>(['st_intl']));
        fixture.componentRef.setInput('selectedSubmissionIds', new Set<string>());
        fixture.componentRef.setInput('studentQuizSummaryMap', summaryMap);
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `SubmissionsFeedViews BY_STUDENT (${lang})`);

        fixture.componentRef.setInput('viewGroupingMode', 'BY_SUBMISSION');
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `SubmissionsFeedViews BY_SUBMISSION (${lang})`);

        fixture.componentRef.setInput('activeStudioTab', 'CANVAS');
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `SubmissionsFeedViews CANVAS (${lang})`);
      }

      // Now verify EGYPTIAN & GULF still render their expected term labels
      langService.setLanguage('ar');
      const egySub = createSubmission({
        id: 'sub_egy',
        studentId: 'st_egy',
        studentName: 'Egyptian Student',
        haCode: 'HA3001',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        academicTerm: 'TERM_1'
      });
      const gulfSub = createSubmission({
        id: 'sub_gulf',
        studentId: 'st_gulf',
        studentName: 'Gulf Student',
        haCode: 'HA3002',
        curriculum: 'GULF',
        gradeLevel: 'GRADE_11',
        academicTerm: 'TERM_2'
      });
      fixture.componentRef.setInput('activeStudioTab', 'SUBMISSIONS');
      fixture.componentRef.setInput('viewGroupingMode', 'BY_SUBMISSION');
      fixture.componentRef.setInput('paginatedSubmissions', [egySub, gulfSub]);
      fixture.detectChanges();

      const textAr = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(textAr).toContain('الترم الأول');
      expect(textAr).toContain('الترم الثاني');

      langService.setLanguage('en');
      fixture.detectChanges();
      const textEn = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(textEn).toContain('Term 1');
      expect(textEn).toContain('Term 2');
    });
  });

  describe('DOM Rendering: Units (CurriculumUnitsViewComponent & CurriculumStudioComponent)', () => {
    it('CurriculumUnitsViewComponent omits term labels for INTERNATIONAL/AMERICAN and renders them for EGYPTIAN/GULF', async () => {
      await TestBed.configureTestingModule({
        imports: [CurriculumUnitsViewComponent]
      }).compileComponents();

      const langService = TestBed.inject(LangService);
      const fixture = TestBed.createComponent(CurriculumUnitsViewComponent);

      fixture.componentRef.setInput('currentSelectedGrade', {
        code: 'IGCSE_OL',
        titleAr: 'IGCSE O-Level',
        titleEn: 'IGCSE O-Level',
        stageAr: 'المرحلة البريطانية',
        stageEn: 'British Stage',
        hasPublishedUnits: true,
        publishedUnitsCount: 1,
        hasPlacementTest: false,
        units: []
      });
      fixture.componentRef.setInput('currentGradeTitle', 'IGCSE O-Level');
      fixture.componentRef.setInput('curriculumCode', 'INTERNATIONAL');
      fixture.componentRef.setInput('currentCurriculumHasTerms', false);
      fixture.componentRef.setInput('selectedTermCode', 'TERM_1');
      fixture.componentRef.setInput('publishedUnits', []);

      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);
        fixture.componentRef.setInput('curriculumCode', 'INTERNATIONAL');
        fixture.componentRef.setInput('currentCurriculumHasTerms', false);
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `CurriculumUnitsView INTERNATIONAL (${lang})`);

        fixture.componentRef.setInput('curriculumCode', 'AMERICAN');
        fixture.componentRef.setInput('currentCurriculumHasTerms', false);
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `CurriculumUnitsView AMERICAN (${lang})`);
      }

      // EGYPTIAN & GULF render expected term labels
      langService.setLanguage('ar');
      fixture.componentRef.setInput('curriculumCode', 'EGYPTIAN');
      fixture.componentRef.setInput('currentCurriculumHasTerms', true);
      fixture.componentRef.setInput('selectedTermCode', 'TERM_1');
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('الترم الأول');

      langService.setLanguage('en');
      fixture.componentRef.setInput('curriculumCode', 'GULF');
      fixture.componentRef.setInput('selectedTermCode', 'TERM_2');
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Term 2');
    });

    it('CurriculumStudioComponent renders units without term labels for INTERNATIONAL/AMERICAN and keeps them for EGYPTIAN/GULF', async () => {
      await TestBed.configureTestingModule({
        imports: [CurriculumStudioComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      }).compileComponents();

      const httpMock = TestBed.inject(HttpTestingController);
      const langService = TestBed.inject(LangService);
      const fixture = TestBed.createComponent(CurriculumStudioComponent);

      const intlUnit: UnitPackageAdminItem = {
        id: 'u_intl',
        order: 1,
        titleAr: 'الوحدة الدولية',
        titleEn: 'International Unit',
        curriculum: 'INTERNATIONAL',
        gradeLevel: 'IGCSE_OL',
        term: 'TERM_1',
        type: 'STUDY_UNIT',
        isPublished: true,
        priceEgp: 300,
        lectures: [],
        assessments: []
      };

      const amerUnit: UnitPackageAdminItem = {
        ...intlUnit,
        id: 'u_amer',
        titleAr: 'الوحدة الأمريكية',
        titleEn: 'American Unit',
        curriculum: 'AMERICAN',
        gradeLevel: 'US_GRADE_10',
        term: 'TERM_2'
      };

      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);
        fixture.componentRef.setInput('units', [intlUnit, amerUnit]);
        fixture.componentRef.setInput('selectedCurriculum', 'INTERNATIONAL');
        fixture.componentRef.setInput('selectedGrade', 'IGCSE_OL');
        fixture.componentRef.setInput('selectedTerm', 'TERM_1');
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `CurriculumStudio term-less (${lang})`);
      }

      const egyUnit: UnitPackageAdminItem = {
        ...intlUnit,
        id: 'u_egy',
        titleAr: 'التفاضل',
        titleEn: 'Calculus',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1'
      };
      const gulfUnit: UnitPackageAdminItem = {
        ...intlUnit,
        id: 'u_gulf',
        titleAr: 'الهندسة',
        titleEn: 'Geometry',
        curriculum: 'GULF',
        gradeLevel: 'GRADE_11',
        term: 'TERM_2'
      };

      langService.setLanguage('ar');
      fixture.componentRef.setInput('units', [egyUnit, gulfUnit]);
      fixture.componentRef.setInput('selectedCurriculum', 'EGYPTIAN');
      fixture.componentRef.setInput('selectedGrade', 'SEC_3');
      fixture.componentRef.setInput('selectedTerm', 'TERM_1');
      fixture.detectChanges();
      const studioTextAr = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(studioTextAr).toContain('الترم الأول');
      expect(studioTextAr).toContain('الترم الثاني');

      langService.setLanguage('en');
      fixture.detectChanges();
      const studioTextEn = (fixture.nativeElement as HTMLElement).textContent ?? '';
      expect(studioTextEn).toContain('Term 1');
      expect(studioTextEn).toContain('Term 2');

      httpMock.match(() => true);
    });
  });

  describe('DOM Rendering: Assessments (AssessmentEditorModalComponent)', () => {
    let httpMock: HttpTestingController;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [AssessmentEditorModalComponent],
        providers: [provideHttpClient(), provideHttpClientTesting(), AssessmentEditorStore]
      }).compileComponents();
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.match(() => true);
    });

    function makeAssessment(overrides: Partial<AssessmentItem>): AssessmentItem {
      return {
        id: 'asm_test',
        titleAr: 'تقييم تجريبي',
        titleEn: 'Sample Assessment',
        curriculum: 'INTERNATIONAL',
        gradeLevel: 'IGCSE_OL',
        term: 'TERM_1',
        calculatorType: 'NONE',
        durationMinutes: 30,
        passPercentage: 60,
        maxAttempts: 1,
        totalPoints: 10,
        isPublished: false,
        isPlacementTest: false,
        submissionsCount: 0,
        questions: [],
        ...overrides
      };
    }

    it('hides term pill in AssessmentEditorModalComponent for INTERNATIONAL/AMERICAN and keeps it for EGYPTIAN/GULF', () => {
      const store = TestBed.inject(AssessmentEditorStore);
      const langService = TestBed.inject(LangService);
      const catalog = TestBed.inject(AdminCurriculumCatalogService);
      catalog.curriculaTracks.set([
        makeTrack('EGYPTIAN', true),
        makeTrack('GULF', true),
        makeTrack('INTERNATIONAL', false),
        makeTrack('AMERICAN', false)
      ]);

      const fixture = TestBed.createComponent(AssessmentEditorModalComponent);
      store.isEditorOpen.set(true);
      store.editorActiveTab.set('QUESTIONS');

      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);

        store.activeAssessment.set(
          makeAssessment({ curriculum: 'INTERNATIONAL', gradeLevel: 'IGCSE_OL', term: 'TERM_1' })
        );
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `AssessmentEditorModal INTERNATIONAL (${lang})`);

        store.activeAssessment.set(
          makeAssessment({ curriculum: 'AMERICAN', gradeLevel: 'US_GRADE_10', term: 'TERM_2' })
        );
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `AssessmentEditorModal AMERICAN (${lang})`);
      }

      langService.setLanguage('ar');
      store.activeAssessment.set(
        makeAssessment({ curriculum: 'EGYPTIAN', gradeLevel: 'SEC_3', term: 'TERM_1' })
      );
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('الترم الأول');

      langService.setLanguage('en');
      store.activeAssessment.set(
        makeAssessment({ curriculum: 'GULF', gradeLevel: 'GRADE_11', term: 'TERM_2' })
      );
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Term 2');
    });
  });

  describe('DOM Rendering: Student Cards, Details & Promotion', () => {
    let httpMock: HttpTestingController;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [
          StudentDetailsModalComponent,
          StudentPromotionModalComponent,
          StudentsDirectoryListComponent
        ],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
      }).compileComponents();
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.match(() => true);
    });

    it('StudentDetailsModalComponent omits term pill for INTERNATIONAL/AMERICAN and renders it for EGYPTIAN/GULF', () => {
      const langService = TestBed.inject(LangService);
      const fixture = TestBed.createComponent(StudentDetailsModalComponent);

      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);

        fixture.componentRef.setInput(
          'student',
          makeStudentSummary({
            id: 'st_intl',
            name: 'Omar Intl',
            curriculum: 'INTERNATIONAL',
            gradeLevel: 'IGCSE_OL',
            academicTerm: 'TERM_1'
          })
        );
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `StudentDetailsModal INTERNATIONAL (${lang})`);

        fixture.componentRef.setInput(
          'student',
          makeStudentSummary({
            id: 'st_amer',
            name: 'Lina Amer',
            curriculum: 'AMERICAN',
            gradeLevel: 'US_GRADE_10',
            academicTerm: 'TERM_2'
          })
        );
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `StudentDetailsModal AMERICAN (${lang})`);
      }

      langService.setLanguage('ar');
      fixture.componentRef.setInput(
        'student',
        makeStudentSummary({
          id: 'st_egy',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3',
          academicTerm: 'TERM_1'
        })
      );
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('الترم الأول');

      langService.setLanguage('en');
      fixture.componentRef.setInput(
        'student',
        makeStudentSummary({
          id: 'st_gulf',
          curriculum: 'GULF',
          gradeLevel: 'GRADE_11',
          academicTerm: 'TERM_2'
        })
      );
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Term 2');
    });

    it('StudentPromotionModalComponent suppresses term badges for INTERNATIONAL/AMERICAN and preserves them for EGYPTIAN/GULF', () => {
      const langService = TestBed.inject(LangService);
      const fixture = TestBed.createComponent(StudentPromotionModalComponent);

      const intlStudent = makeStudentSummary({
        id: 'p_intl',
        name: 'Promo Intl',
        curriculum: 'INTERNATIONAL',
        gradeLevel: 'IGCSE_YEAR_10',
        academicTerm: 'TERM_1'
      });
      const amerStudent = makeStudentSummary({
        id: 'p_amer',
        name: 'Promo Amer',
        curriculum: 'AMERICAN',
        gradeLevel: 'US_GRADE_9',
        academicTerm: 'TERM_2'
      });

      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('promotionMode', 'GRADE');
      fixture.componentRef.setInput('candidates', [intlStudent, amerStudent]);

      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);
        fixture.detectChanges();
        const rows = Array.from(
          (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="promo-student-row"]')
        );
        expect(rows.length).toBe(2);
        for (const row of rows) {
          expectNoTermLeak(row.textContent, `StudentPromotionModal row term-less (${lang})`);
        }
      }

      const egyStudent = makeStudentSummary({
        id: 'p_egy',
        name: 'Promo Egyptian',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_1',
        academicTerm: 'TERM_1'
      });
      const gulfStudent = makeStudentSummary({
        id: 'p_gulf',
        name: 'Promo Gulf',
        curriculum: 'GULF',
        gradeLevel: 'GRADE_10',
        academicTerm: 'TERM_2'
      });

      langService.setLanguage('ar');
      fixture.componentRef.setInput('candidates', [egyStudent, gulfStudent]);
      fixture.detectChanges();
      const promoRowsAr = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="promo-student-row"]')
      )
        .map((el) => el.textContent ?? '')
        .join(' | ');
      expect(promoRowsAr).toContain('الترم الأول');
      expect(promoRowsAr).toContain('الترم الثاني');

      langService.setLanguage('en');
      fixture.detectChanges();
      const promoRowsEn = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-testid="promo-student-row"]')
      )
        .map((el) => el.textContent ?? '')
        .join(' | ');
      expect(promoRowsEn).toContain('Term 1');
      expect(promoRowsEn).toContain('Term 2');
    });

    it('StudentsDirectoryListComponent renders zero term labels on INTERNATIONAL/AMERICAN student cards', () => {
      const langService = TestBed.inject(LangService);
      const fixture = TestBed.createComponent(StudentsDirectoryListComponent);

      fixture.componentRef.setInput('students', [
        makeStudentSummary({
          id: 'dir_intl',
          name: 'Dir Intl',
          curriculum: 'INTERNATIONAL',
          gradeLevel: 'IGCSE_OL',
          academicTerm: 'TERM_1'
        }),
        makeStudentSummary({
          id: 'dir_amer',
          name: 'Dir Amer',
          curriculum: 'AMERICAN',
          gradeLevel: 'US_GRADE_10',
          academicTerm: 'TERM_2'
        })
      ]);

      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `StudentsDirectoryList (${lang})`);
      }
    });
  });

  describe('DOM Rendering: Parent Portal (ChildAcademicMonitorComponent & ParentShellComponent)', () => {
    it('ChildAcademicMonitorComponent normalizes legacy academicTerm to null and leaks zero term labels for INTERNATIONAL/AMERICAN', async () => {
      await TestBed.configureTestingModule({
        imports: [ChildAcademicMonitorComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      const httpMock = TestBed.inject(HttpTestingController);
      const langService = TestBed.inject(LangService);
      const fixture = TestBed.createComponent(ChildAcademicMonitorComponent);

      fixture.componentRef.setInput('childId', 'child_intl_1');
      fixture.detectChanges();

      const reqIntl = httpMock.expectOne('/api/v1/parent/child/child_intl_1/full-report');
      reqIntl.flush({
        success: true,
        data: {
          student: {
            studentId: 'child_intl_1',
            studentCode: 'HA7701',
            fullName: 'Youssef Intl',
            curriculum: 'INTERNATIONAL',
            gradeLevel: 'IGCSE_OL',
            academicTerm: 'TERM_1',
            totalXp: 300
          },
          presence: { isOnline: true },
          attendanceMetrics: { overallWatchPercentage: 80 },
          units: [],
          gradedAssessments: []
        }
      });

      expect(fixture.componentInstance.report()?.academicTerm).toBeNull();
      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `ChildAcademicMonitor INTERNATIONAL (${lang})`);
      }

      // AMERICAN + US_GRADE_10
      fixture.componentRef.setInput('childId', 'child_amer_1');
      fixture.detectChanges();
      const reqAmer = httpMock.expectOne('/api/v1/parent/child/child_amer_1/full-report');
      reqAmer.flush({
        success: true,
        data: {
          student: {
            studentId: 'child_amer_1',
            studentCode: 'HA7702',
            fullName: 'Salma Amer',
            curriculum: 'AMERICAN',
            gradeLevel: 'US_GRADE_10',
            academic_term: 'TERM_2',
            totalXp: 250
          },
          presence: { isOnline: false },
          attendanceMetrics: { overallWatchPercentage: 65 },
          units: [],
          gradedAssessments: []
        }
      });
      expect(fixture.componentInstance.report()?.academicTerm).toBeNull();
      fixture.detectChanges();
      expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, 'ChildAcademicMonitor AMERICAN');

      // EGYPTIAN preserves academicTerm
      fixture.componentRef.setInput('childId', 'child_egy_1');
      fixture.detectChanges();
      const reqEgy = httpMock.expectOne('/api/v1/parent/child/child_egy_1/full-report');
      reqEgy.flush({
        success: true,
        data: {
          student: {
            studentId: 'child_egy_1',
            studentCode: 'HA7703',
            fullName: 'Ali Egyptian',
            curriculum: 'EGYPTIAN',
            gradeLevel: 'SEC_3',
            academicTerm: 'TERM_1',
            totalXp: 500
          },
          presence: { isOnline: true },
          attendanceMetrics: { overallWatchPercentage: 95 },
          units: [],
          gradedAssessments: []
        }
      });
      expect(fixture.componentInstance.report()?.academicTerm).toBe('TERM_1');
      httpMock.verify();
    });

    it('ParentShellComponent strips legacy academicTerm on term-less children while preserving EGYPTIAN/GULF children', async () => {
      await TestBed.configureTestingModule({
        imports: [ParentShellComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      const httpMock = TestBed.inject(HttpTestingController);
      const langService = TestBed.inject(LangService);
      const discovery = TestBed.inject(PublicDiscoveryService);
      discovery.curriculaTracks.set([
        makeTrack('EGYPTIAN', true),
        makeTrack('GULF', true),
        makeTrack('INTERNATIONAL', false),
        makeTrack('AMERICAN', false)
      ]);

      const fixture = TestBed.createComponent(ParentShellComponent);
      fixture.detectChanges();

      const childrenReq = httpMock.expectOne('/api/v1/parent/children-list');
      childrenReq.flush({
        success: true,
        data: {
          children: [
            {
              studentId: 'c_intl',
              fullName: 'Child Intl',
              studentCode: 'HA8801',
              curriculum: 'INTERNATIONAL',
              gradeLevel: 'IGCSE_OL',
              academicTerm: 'TERM_1',
              activeUnitsCount: 1,
              totalXp: 100
            },
            {
              studentId: 'c_egy',
              fullName: 'Child Egyptian',
              studentCode: 'HA8802',
              curriculum: 'EGYPTIAN',
              gradeLevel: 'SEC_3',
              academicTerm: 'TERM_2',
              activeUnitsCount: 2,
              totalXp: 200
            }
          ]
        }
      });
      fixture.detectChanges();

      const reportReq = httpMock.expectOne('/api/v1/parent/child/c_intl/full-report');
      reportReq.flush({
        success: true,
        data: {
          student: {
            studentId: 'c_intl',
            studentCode: 'HA8801',
            fullName: 'Child Intl',
            curriculum: 'INTERNATIONAL',
            gradeLevel: 'IGCSE_OL',
            academicTerm: 'TERM_1',
            totalXp: 100
          },
          presence: { isOnline: true },
          attendanceMetrics: { overallWatchPercentage: 70 },
          units: [],
          gradedAssessments: []
        }
      });

      const children = fixture.componentInstance.linkedChildren();
      expect(children.length).toBe(2);
      expect(children[0]?.academicTerm).toBeNull();
      expect(children[1]?.academicTerm).toBe('TERM_2');

      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `ParentShell (${lang})`);
      }

      httpMock.match(() => true);
    });
  });

  describe('DOM Rendering: Placement Modal (LandingPlacementModalComponent)', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [LandingPlacementModalComponent]
      }).compileComponents();
    });

    it('hides term notice for INTERNATIONAL, AMERICAN, and dynamic hasTerms:false tracks while rendering it for EGYPTIAN/GULF', () => {
      const langService = TestBed.inject(LangService);
      const fixture = TestBed.createComponent(LandingPlacementModalComponent);

      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
      fixture.componentRef.setInput('tracks', [
        { code: 'EGYPTIAN', hasTerms: true },
        { code: 'GULF', hasTerms: true },
        { code: 'INTERNATIONAL', hasTerms: false },
        { code: 'AMERICAN', hasTerms: false }
      ]);

      for (const lang of ['ar', 'en'] as const) {
        langService.setLanguage(lang);

        fixture.componentRef.setInput('curriculum', 'INTERNATIONAL');
        fixture.componentRef.setInput('grade', 'IGCSE_OL');
        fixture.componentRef.setInput('hasTerms', false);
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `LandingPlacementModal INTERNATIONAL (${lang})`);

        fixture.componentRef.setInput('curriculum', 'AMERICAN');
        fixture.componentRef.setInput('grade', 'US_GRADE_10');
        fixture.componentRef.setInput('hasTerms', false);
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `LandingPlacementModal AMERICAN (${lang})`);

        // Even if hasTerms input were mistakenly true, activeTermDisplayLabel remains '' for INTERNATIONAL/AMERICAN
        fixture.componentRef.setInput('hasTerms', true);
        fixture.detectChanges();
        expectNoTermLeak((fixture.nativeElement as HTMLElement).textContent, `LandingPlacementModal forced-guard (${lang})`);
      }

      langService.setLanguage('ar');
      fixture.componentRef.setInput('curriculum', 'EGYPTIAN');
      fixture.componentRef.setInput('grade', 'SEC_3');
      fixture.componentRef.setInput('hasTerms', true);
      fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('الترم الأول');

      langService.setLanguage('en');
      fixture.componentRef.setInput('curriculum', 'GULF');
      fixture.componentRef.setInput('grade', 'GRADE_11');
      fixture.componentRef.setInput('activeAcademicTerm', 'TERM_2');
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Term 2');
    });
  });
});
