import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
  isNonAdminStudentRecord,
  isTextAnswerMatch,
  normalizeDigits,
  normalizeTextAnswer,
  parseMathNumericValue,
  sanitizeMcqOptionsForSave
} from './admin-math-answer.util';
import {
  AdminCurriculumCatalogService,
  mergeRemoteCurriculumTracks,
  normalizeAcademicTermCode,
  normalizeCountryCode,
  normalizeCurriculumCode
} from './admin-curriculum-catalog.service';
import { AdminConfirmDialogComponent } from './admin-confirm-dialog/admin-confirm-dialog.component';
import { AdminPaginationComponent } from './admin-pagination/admin-pagination.component';
import { AdminDraftBannerComponent } from './admin-draft-banner/admin-draft-banner.component';
import {
  AdminQuestionComposerComponent,
  AdminQuestionComposerDraft
} from './admin-question-composer/admin-question-composer.component';
import {
  AdminDashboardDataService,
  DEFAULT_ADMIN_CMS_CONFIG
} from '../services/admin-dashboard-data.service';
import {
  buildSubmissionsUrl,
  mapRawSubmissions
} from '../interactive-grading-studio/services/grading-submissions.service';
import { AdminCurriculumFilterBarComponent } from './admin-curriculum-filter-bar/admin-curriculum-filter-bar.component';
import { AssessmentPreviewModalComponent } from '../assessment-studio/assessment-preview-modal/assessment-preview-modal.component';
import { LeadsAndLandingCmsComponent } from '../leads-and-landing-cms/leads-and-landing-cms.component';
import { StudentsSubscriptionsDevicesComponent } from '../students-subscriptions-devices/students-subscriptions-devices.component';
import { InteractiveGradingStudioComponent } from '../interactive-grading-studio/interactive-grading-studio.component';
import { AllQuizSubmissionItem } from '../interactive-grading-studio/interactive-grading-studio.models';

describe('Phase 6 Super-Admin Shared Infrastructure', () => {
  describe('admin-math-answer.util', () => {
    it('normalizes Eastern Arabic and Persian digits and Arabic orthography', () => {
      expect(normalizeDigits('١٢٣.٤٥ / ۰۹')).toBe('123.45 / 09');
      expect(normalizeTextAnswer('  أحمد  إبراهيم  مدرسة  على ')).toBe('احمد ابراهيم مدرسه علي');
      expect(normalizeTextAnswer(' x + 2 = 5 ')).toBe('x+2=5');
      expect(normalizeTextAnswer('')).toBe('');
    });

    it('parses decimal commas, fractions, and rejects division by zero or invalid inputs', () => {
      expect(parseMathNumericValue('2,5')).toBe(2.5);
      expect(parseMathNumericValue('1/2')).toBe(0.5);
      expect(parseMathNumericValue('-3/4')).toBe(-0.75);
      expect(parseMathNumericValue('١/٢')).toBe(0.5);
      expect(parseMathNumericValue('5/0')).toBeNull();
      expect(parseMathNumericValue('')).toBeNull();
      expect(parseMathNumericValue('abc')).toBeNull();
    });

    it('matches numerically and textually equivalent math answers', () => {
      expect(isTextAnswerMatch('0.5', '1/2')).toBeTrue();
      expect(isTextAnswerMatch('٢,٥', '5/2')).toBeTrue();
      expect(isTextAnswerMatch('  س + 1 = 3 ', 'س+١=٣')).toBeTrue();
      expect(isTextAnswerMatch('', '5')).toBeFalse();
      expect(isTextAnswerMatch('5', '')).toBeFalse();
      expect(isTextAnswerMatch('4', '5')).toBeFalse();
    });

    it('sanitizes MCQ options: deduplicates, strips blanks, pads to >= 2, and preserves correctIndex', () => {
      const deduped = sanitizeMcqOptionsForSave(['10', '', '10', '20'], 3, true);
      expect(deduped.options).toEqual(['10', '10 (2)', '20']);
      expect(deduped.correctIndex).toBe(2);

      const padded = sanitizeMcqOptionsForSave(['', '   '], 0, false);
      expect(padded.options).toEqual(['Option 1', 'Option 2']);
      expect(padded.correctIndex).toBe(0);
    });

    it('filters out admin/teacher records while keeping legitimate student and parent records', () => {
      expect(isNonAdminStudentRecord(null)).toBeFalse();
      expect(isNonAdminStudentRecord({ role: 'ADMIN', email: 'a@b.com', full_name: 'Ali' })).toBeFalse();
      expect(isNonAdminStudentRecord({ role: 'SUPER_ADMIN', email: 's@b.com', full_name: 'Ali' })).toBeFalse();
      expect(isNonAdminStudentRecord({ role: 'TEACHER', email: 't@b.com', full_name: 'Ali' })).toBeFalse();
      expect(isNonAdminStudentRecord({ role: 'STUDENT', email: 'admin@spidermath.com', full_name: 'Ali' })).toBeFalse();
      expect(isNonAdminStudentRecord({ role: 'STUDENT', email: 'teacher@spidermath.com', full_name: 'Ali' })).toBeFalse();
      expect(isNonAdminStudentRecord({ role: 'STUDENT', email: 'x@y.com', full_name: 'أ/ هبة عبد الوهاب' })).toBeFalse();
      expect(isNonAdminStudentRecord({ role: 'STUDENT', email: 'x@y.com', full_name: 'مدير النظام' })).toBeFalse();
      expect(isNonAdminStudentRecord({ role: 'STUDENT', email: 'student@example.com', full_name: 'يوسف أحمد' })).toBeTrue();
      expect(isNonAdminStudentRecord({ role: 'PARENT', email: 'parent@example.com', full_name: 'ولي أمر' })).toBeTrue();
    });
  });

  describe('AdminCurriculumCatalogService & curriculum normalizers', () => {
    let service: AdminCurriculumCatalogService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()]
      });
      service = TestBed.inject(AdminCurriculumCatalogService);
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.verify();
    });

    it('normalizes curriculum, country, and term variants consistently', () => {
      expect(normalizeCurriculumCode('مصري')).toBe('EGYPTIAN');
      expect(normalizeCurriculumCode('خليجي')).toBe('GULF');
      expect(normalizeCurriculumCode('بريطاني')).toBe('INTERNATIONAL');
      expect(normalizeCurriculumCode('دبلومة أمريكية')).toBe('AMERICAN');
      expect(normalizeCurriculumCode('')).toBe('');

      expect(normalizeCountryCode('KSA')).toBe('SA');
      expect(normalizeCountryCode('السعودية')).toBe('SA');
      expect(normalizeCountryCode('الإمارات')).toBe('AE');
      expect(normalizeCountryCode('قطر')).toBe('QA');
      expect(normalizeCountryCode('الكويت')).toBe('KW');
      expect(normalizeCountryCode('مصر')).toBe('EG');

      expect(normalizeAcademicTermCode('الترم الأول')).toBe('TERM_1');
      expect(normalizeAcademicTermCode('Term 2')).toBe('TERM_2');
      expect(normalizeAcademicTermCode('')).toBe('');
    });

    it('preserves dynamic remote grade ordering when merging active-grades tracks', () => {
      const merged = mergeRemoteCurriculumTracks([
        {
          code: 'EGYPTIAN',
          nameAr: 'المنهج المصري',
          nameEn: 'Egyptian Curriculum',
          grades: [
            { code: 'PREP_1', titleAr: 'الأول الإعدادي', titleEn: 'Prep 1' },
            { code: 'SEC_3', titleAr: 'الثالث الثانوي', titleEn: 'Sec 3' }
          ]
        },
        {
          code: 'INTERNATIONAL',
          nameAr: 'المناهج البريطانية القديمة',
          grades: [{ code: 'IGCSE_YEAR_10', titleAr: 'IGCSE 10', titleEn: 'IGCSE 10' }]
        }
      ]);

      const egyTrack = merged.find((t) => t.code === 'EGYPTIAN');
      expect(egyTrack?.grades.map((g) => g.code)).toEqual(['PREP_1', 'SEC_3']);

      const intlTrack = merged.find((t) => t.code === 'INTERNATIONAL');
      expect(intlTrack?.nameAr).toBe('المناهج الدولية');
      expect((intlTrack?.grades.length || 0) > 4).toBeTrue();
      expect(intlTrack?.divisions?.[0]?.stages?.[0]?.gradeCodes?.length).toBeGreaterThan(0);
    });

    it('loads /api/v1/public/active-grades and degrades silently on HTTP error', () => {
      let result: any = 'pending';
      service.loadTracksMetadata().subscribe((res) => (result = res));

      const req = httpMock.expectOne('/api/v1/public/active-grades');
      req.flush({
        success: true,
        data: {
          activeGrades: ['SEC_3', 'SEC_2'],
          curriculaTracks: [
            {
              code: 'EGYPTIAN',
              nameAr: 'المنهج المصري',
              grades: [
                { code: 'SEC_1', titleAr: 'الأول الثانوي', titleEn: 'Sec 1' },
                { code: 'SEC_3', titleAr: 'الثالث الثانوي', titleEn: 'Sec 3' }
              ]
            }
          ]
        }
      });

      expect(service.activeGrades()).toEqual(['SEC_3', 'SEC_2']);
      expect(service.curriculaTracks().find((t) => t.code === 'EGYPTIAN')?.grades.map((g) => g.code)).toEqual([
        'SEC_1',
        'SEC_3'
      ]);
      expect(result).toBeTruthy();

      let errResult: any = 'pending';
      service.loadTracksMetadata().subscribe((res) => (errResult = res));
      const errReq = httpMock.expectOne('/api/v1/public/active-grades');
      errReq.error(new ProgressEvent('network'));
      expect(errResult).toBeNull();
    });
  });

  describe('AdminConfirmDialogComponent', () => {
    it('emits confirmed/cancelled and blocks actions while busy', () => {
      TestBed.configureTestingModule({
        imports: [AdminConfirmDialogComponent]
      });
      const fixture = TestBed.createComponent(AdminConfirmDialogComponent);
      const cmp = fixture.componentInstance;

      let confirmedCount = 0;
      let cancelledCount = 0;
      cmp.confirmed.subscribe(() => confirmedCount++);
      cmp.cancelled.subscribe(() => cancelledCount++);

      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('isBusy', false);
      fixture.componentRef.setInput('dialogTestId', 'shared-confirm-dialog');
      fixture.detectChanges();

      const backdrop = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="shared-confirm-dialog"]'
      ) as HTMLElement | null;
      expect(backdrop).toBeTruthy();
      expect(backdrop?.classList.contains('z-layer-dialog')).toBeTrue();
      expect(backdrop?.getAttribute('role')).toBe('dialog');
      expect(backdrop?.getAttribute('aria-modal')).toBe('true');

      cmp.onConfirm();
      cmp.onEscapeKey();
      expect(confirmedCount).toBe(1);
      expect(cancelledCount).toBe(1);

      fixture.componentRef.setInput('isBusy', true);
      fixture.detectChanges();

      cmp.onConfirm();
      cmp.onCancel();
      cmp.onEscapeKey();
      cmp.onBackdropClick();
      expect(confirmedCount).toBe(1);
      expect(cancelledCount).toBe(1);
    });
  });

  describe('AdminPaginationComponent', () => {
    it('computes 5-page sliding window and enforces page bounds', () => {
      TestBed.configureTestingModule({
        imports: [AdminPaginationComponent]
      });
      const fixture = TestBed.createComponent(AdminPaginationComponent);
      const cmp = fixture.componentInstance;
      const emitted: number[] = [];
      cmp.pageChange.subscribe((p) => emitted.push(p));

      fixture.componentRef.setInput('currentPage', 1);
      fixture.componentRef.setInput('totalPages', 8);
      fixture.detectChanges();

      expect(cmp.displayedPages()).toEqual([1, 2, 3, 4, 5]);
      cmp.prevPage();
      expect(emitted).toEqual([]);
      cmp.nextPage();
      expect(emitted).toEqual([2]);

      fixture.componentRef.setInput('currentPage', 8);
      fixture.detectChanges();
      expect(cmp.displayedPages()).toEqual([4, 5, 6, 7, 8]);
      cmp.nextPage();
      expect(emitted).toEqual([2]);
      cmp.goToPage(5);
      expect(emitted).toEqual([2, 5]);
    });
  });

  describe('AdminDraftBannerComponent', () => {
    it('renders draft metadata and emits restore/discard with draftId', () => {
      TestBed.configureTestingModule({
        imports: [AdminDraftBannerComponent]
      });
      const fixture = TestBed.createComponent(AdminDraftBannerComponent);
      const cmp = fixture.componentInstance;

      const restored: string[] = [];
      const discarded: string[] = [];
      cmp.restoreRequested.subscribe((id) => restored.push(id));
      cmp.discardRequested.subscribe((id) => discarded.push(id));

      fixture.componentRef.setInput('draft', {
        draftId: 'draft_99',
        titleAr: 'اختبار التفاضل',
        questionsCount: 12,
        updatedAt: Date.now()
      });
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.textContent).toContain('اختبار التفاضل');
      expect(cmp.displayTime().length).toBeGreaterThan(0);

      const buttons = el.querySelectorAll('button');
      expect(buttons.length).toBe(2);
      buttons[0].click();
      buttons[1].click();
      expect(restored).toEqual(['draft_99']);
      expect(discarded).toEqual(['draft_99']);
    });
  });

  describe('AdminQuestionComposerComponent', () => {
    const createDraft = (): AdminQuestionComposerDraft => ({
      type: 'MCQ',
      textAr: 'Solve x + 2 = 5',
      imageUrl: null,
      options: ['1', '2', '3', '4'],
      correctIndex: 2,
      acceptedAnswers: ['3'],
      youtubeUrl: '',
      solutionType: 'VIDEO',
      points: 2,
      moduleIndex: 1
    });

    it('updates MCQ options, emits mcqKeyChanged, and guards min-1 accepted answer and points bounds', () => {
      TestBed.configureTestingModule({
        imports: [AdminQuestionComposerComponent]
      });
      const fixture = TestBed.createComponent(AdminQuestionComposerComponent);
      const cmp = fixture.componentInstance;

      const emittedDrafts: AdminQuestionComposerDraft[] = [];
      let mcqKeyChanges = 0;
      cmp.draftChange.subscribe((d) => emittedDrafts.push(d));
      cmp.mcqKeyChanged.subscribe(() => mcqKeyChanges++);

      fixture.componentRef.setInput('mode', 'create');
      fixture.componentRef.setInput('draft', createDraft());
      fixture.detectChanges();

      cmp.onOptionChange(1, '20');
      expect(emittedDrafts[0].options[1]).toBe('20');

      cmp.onCorrectIndexChange(3);
      expect(emittedDrafts[1].correctIndex).toBe(3);
      expect(mcqKeyChanges).toBe(1);

      cmp.removeAcceptedAnswer(0); // Guard: cannot remove last accepted answer
      expect(emittedDrafts.length).toBe(2);

      cmp.addAcceptedAnswer();
      expect(emittedDrafts[2].acceptedAnswers).toEqual(['3', '']);

      cmp.onPointsChange(99);
      expect(emittedDrafts[3].points).toBe(50);
      cmp.onPointsChange(0);
      expect(emittedDrafts[4].points).toBe(1);
    });
  });

  describe('AdminDashboardDataService', () => {
    let dataService: AdminDashboardDataService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting()]
      });
      dataService = TestBed.inject(AdminDashboardDataService);
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpMock.verify();
    });

    it('excludes admin/teacher accounts when fetching students and normalizes CMS config fields', () => {
      let studentsResult: any[] = [];
      dataService.fetchStudents().subscribe((list) => (studentsResult = list || []));

      const req = httpMock.expectOne('/api/v1/admin/users/students');
      req.flush({
        success: true,
        data: [
          { _id: 'adm1', role: 'SUPER_ADMIN', email: 'admin@spidermath.com', full_name: 'مدير النظام' },
          { _id: 'stu1', role: 'STUDENT', email: 'ali@test.com', full_name: 'علي حسن', student_code: 'HA1005' }
        ]
      });

      expect(studentsResult.length).toBe(1);
      expect(studentsResult[0].id).toBe('stu1');
      expect(studentsResult[0].haCode).toBe('HA1005');

      const cms = dataService.normalizeCmsConfig(
        {
          teacher_name_ar: 'أ/ هبة',
          hero_headline_ar: 'عنوان مخصص',
          announcement_banner_text: 'إعلان هام'
        },
        DEFAULT_ADMIN_CMS_CONFIG
      );
      expect(cms.teacherNameAr).toBe('أ/ هبة');
      expect(cms.heroHeadlineAr).toBe('عنوان مخصص');
      expect(cms.announcementBannerText).toBe('إعلان هام');
      expect(cms.heroHeadlineEn).toBe(DEFAULT_ADMIN_CMS_CONFIG.heroHeadlineEn);
    });
  });

  describe('GradingSubmissionsService pure helpers', () => {
    it('isolates per-question essay images and preserves exact 0.5 manual scores', () => {
      const mapped = mapRawSubmissions([
        {
          _id: 'sub_half',
          student_id: { _id: 'st_1', full_name: 'نور', student_code: 'HA3001' },
          assessment_id: {
            _id: 'asm_1',
            title_ar: 'اختبار مقالي',
            total_points: 2,
            questions: [
              { _id: 'q1', question_type: 'ESSAY_PHOTO', question_text: 'Q1', points: 1 },
              { _id: 'q2', question_type: 'ESSAY_PHOTO', question_text: 'Q2', points: 1 }
            ]
          },
          result_visibility: 'HIDDEN_PENDING_TEACHER',
          essay_manual_score: 0,
          essay_answers: [{ question_id: 'q1', points_earned: 0.5, decision: 'HALF' }],
          uploaded_solution_imgs: [{ question_id: 'q1', image_url: 'https://cdn.example.com/q1.webp' }]
        }
      ]);

      expect(mapped.length).toBe(1);
      expect(mapped[0].essayManualScore).toBe(0.5);
      expect(mapped[0].finalTotalScore).toBe(0.5);
      expect(mapped[0].answers[0].studentSolutionImages?.length).toBe(1);
      expect(mapped[0].answers[1].studentSolutionImages?.length).toBe(0);
    });

    it('builds filtered submissions query URL with active category and includeHidden params', () => {
      expect(
        buildSubmissionsUrl({
          useActiveCategoryParams: false,
          hasActiveCategoryFilter: false,
          selectedCurriculum: 'ALL',
          selectedGulfCountry: 'ALL',
          selectedIntlDivision: 'ALL',
          selectedGrade: 'ALL',
          currentCurriculumHasTerms: false,
          selectedTerm: 'ALL',
          includeHidden: false
        })
      ).toBe('/api/v1/admin/submissions');

      const filteredUrl = buildSubmissionsUrl({
        useActiveCategoryParams: true,
        hasActiveCategoryFilter: true,
        selectedCurriculum: 'GULF',
        selectedGulfCountry: 'SA',
        selectedIntlDivision: 'ALL',
        selectedGrade: 'GRADE_10',
        currentCurriculumHasTerms: true,
        selectedTerm: 'TERM_1',
        includeHidden: true
      });
      expect(filteredUrl).toContain('curriculum=GULF');
      expect(filteredUrl).toContain('country=SA');
      expect(filteredUrl).toContain('gradeLevel=GRADE_10');
      expect(filteredUrl).toContain('academicTerm=TERM_1');
      expect(filteredUrl).toContain('includeHidden=true');
    });
  });

  describe('Phase 6 Integration & Edge-Case Contracts', () => {
    it('AdminCurriculumFilterBarComponent preserves dynamic remote grade order and emits filter changes', () => {
      TestBed.configureTestingModule({
        imports: [AdminCurriculumFilterBarComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      });
      const fixture = TestBed.createComponent(AdminCurriculumFilterBarComponent);
      const cmp = fixture.componentInstance;

      const customTracks = mergeRemoteCurriculumTracks([
        {
          code: 'EGYPTIAN',
          nameAr: 'المنهج المصري',
          nameEn: 'Egyptian',
          grades: [
            { code: 'PREP_2', titleAr: 'الثاني الإعدادي', titleEn: 'Prep 2' },
            { code: 'SEC_3', titleAr: 'الثالث الثانوي', titleEn: 'Sec 3' }
          ]
        }
      ]);

      const emittedGrades: string[] = [];
      let resetCalls = 0;
      cmp.gradeChange.subscribe((g) => emittedGrades.push(g));
      cmp.resetRequested.subscribe(() => resetCalls++);

      fixture.componentRef.setInput('tracks', customTracks);
      fixture.componentRef.setInput('selectedCurriculum', 'EGYPTIAN');
      fixture.componentRef.setInput('selectedGrade', 'ALL');
      fixture.componentRef.setInput('selectedTerm', 'ALL');
      fixture.componentRef.setInput('testIdPrefix', 'grading');
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const select = el.querySelector('[data-testid="grading-grade-select"]') as HTMLSelectElement;
      const optionValues = Array.from(select.options).map((o) => o.value);
      expect(optionValues).toEqual(['ALL', 'PREP_2', 'SEC_3']);

      const resetBtn = el.querySelector('[data-testid="grading-reset-category-btn"]') as HTMLButtonElement;
      expect(resetBtn).toBeTruthy();
      resetBtn.click();
      expect(resetCalls).toBe(1);
    });

    it('AssessmentPreviewModalComponent renders YouTube solution above z-layer-preview and clears stale URL on reset/close', () => {
      TestBed.configureTestingModule({
        imports: [AssessmentPreviewModalComponent]
      });
      const fixture = TestBed.createComponent(AssessmentPreviewModalComponent);
      const cmp = fixture.componentInstance;

      fixture.componentRef.setInput('isOpen', true);
      fixture.componentRef.setInput('assessment', {
        id: 'asm_preview_yt',
        titleAr: 'اختبار معاينة',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        type: 'QUIZ',
        durationMinutes: 15,
        totalPoints: 2,
        passPercentage: 50,
        calculatorType: 'NONE',
        isMultiModule: false,
        questions: [
          {
            id: 'q_yt_1',
            order: 1,
            type: 'MCQ',
            textAr: 'ما ناتج 2 + 2؟',
            options: ['3', '4'],
            correctOptionIndex: 1,
            points: 2,
            youtubeSolutionUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
          }
        ]
      } as any);
      fixture.detectChanges();

      cmp.finishPreview();
      cmp.openInPlatformSolution('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'حل السؤال 1');
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const ytBackdrop = el.querySelector('[data-testid="youtube-solution-backdrop"]') as HTMLElement | null;
      expect(ytBackdrop).toBeTruthy();
      expect(ytBackdrop?.classList.contains('z-layer-preview-submodal')).toBeTrue();
      expect(ytBackdrop?.classList.contains('z-layer-modal')).toBeFalse();

      cmp.resetSimulation();
      fixture.detectChanges();
      expect(cmp.activeSolutionUrl()).toBeNull();
      expect(el.querySelector('[data-testid="youtube-solution-backdrop"]')).toBeNull();

      cmp.openInPlatformSolution('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'حل السؤال 1');
      cmp.closeModal();
      expect(cmp.activeSolutionUrl()).toBeNull();
    });

    it('LeadsAndLandingCmsComponent propagates AR/EN copy edits, qualifications, and term updates into PUT payload', () => {
      TestBed.configureTestingModule({
        imports: [LeadsAndLandingCmsComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      });
      const httpMock = TestBed.inject(HttpTestingController);
      const fixture = TestBed.createComponent(LeadsAndLandingCmsComponent);
      const cmp = fixture.componentInstance;

      fixture.componentRef.setInput('leadsList', []);
      fixture.componentRef.setInput('cmsConfig', {
        ...DEFAULT_ADMIN_CMS_CONFIG,
        aboutHeadlineAr: 'قديم',
        aboutHeadlineEn: 'Old En',
        teacherQualificationsAr: ['بكالوريوس'],
        teacherQualificationsEn: ['BSc']
      });
      fixture.detectChanges();

      httpMock.expectOne('/api/v1/units').flush({ success: true, data: [] });
      httpMock.expectOne('/api/v1/admin/testimonials').flush({ success: true, data: [] });

      // Edit AR tab via CmsLocaleCopyTabComponent
      const el = fixture.nativeElement as HTMLElement;
      const arInput = el.querySelector('[data-testid="cms-about-headline-ar"]') as HTMLTextAreaElement;
      arInput.value = 'جديد عربي';
      arInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      cmp.newQualAr.set('ماجستير رياضيات');
      cmp.addQualificationAr();
      fixture.detectChanges();

      // Switch to EN tab and edit EN field + qualification
      cmp.activeCmsTab.set('EN');
      fixture.detectChanges();
      const enInput = el.querySelector('[data-testid="cms-about-headline-en"]') as HTMLTextAreaElement;
      enInput.value = 'New English Headline';
      enInput.dispatchEvent(new Event('input'));
      cmp.newQualEn.set('MSc Mathematics');
      cmp.addQualificationEn();
      cmp.removeQualificationEn(0);

      // Update academic term via immutable helper
      cmp.setAcademicTerm('TERM_2');
      fixture.detectChanges();

      let emittedPayload: any = null;
      cmp.cmsConfigSaved.subscribe((p) => (emittedPayload = p));
      cmp.saveCms();

      const putReq = httpMock.expectOne('/api/v1/admin/cms-config');
      expect(putReq.request.method).toBe('PUT');
      expect(putReq.request.body.aboutHeadlineAr).toBe('جديد عربي');
      expect(putReq.request.body.aboutHeadlineEn).toBe('New English Headline');
      expect(putReq.request.body.teacherQualificationsAr).toEqual(['بكالوريوس', 'ماجستير رياضيات']);
      expect(putReq.request.body.teacherQualificationsEn).toEqual(['MSc Mathematics']);
      expect(putReq.request.body.activeAcademicTerm).toBe('TERM_2');
      putReq.flush({ success: true });
      expect(emittedPayload?.activeAcademicTerm).toBe('TERM_2');
      httpMock.verify();
    });

    it('StudentsSubscriptionsDevicesComponent coordinates promotion modal mode/selection and permanent delete dialog', () => {
      TestBed.configureTestingModule({
        imports: [StudentsSubscriptionsDevicesComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      });
      const httpMock = TestBed.inject(HttpTestingController);
      const fixture = TestBed.createComponent(StudentsSubscriptionsDevicesComponent);
      const cmp = fixture.componentInstance;

      const students: any[] = [
        {
          id: 'st_egy_1',
          name: 'عمر خالد',
          role: 'STUDENT',
          haCode: 'HA1001',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_1',
          academicTerm: 'TERM_1',
          hasActiveSubscription: true,
          subscriptionStatus: 'ACTIVE',
          totalXp: 100,
          approvedDevices: 1,
          isLocked: false,
          isArchived: false
        },
        {
          id: 'st_arch_1',
          name: 'سلمى طارق',
          role: 'STUDENT',
          haCode: 'HA1002',
          curriculum: 'EGYPTIAN',
          gradeLevel: 'SEC_3',
          academicTerm: 'TERM_2',
          hasActiveSubscription: false,
          subscriptionStatus: 'CANCELLED',
          totalXp: 250,
          approvedDevices: 0,
          isLocked: false,
          isArchived: true
        }
      ];

      fixture.componentRef.setInput('studentsList', students);
      fixture.componentRef.setInput('pendingDevices', []);
      fixture.detectChanges();

      httpMock.match('/api/v1/admin/units').forEach((r) => r.flush({ success: true, data: [] }));

      // Open promotion modal and switch GRADE -> TERM via model() two-way binding
      cmp.openPromotionModal('GRADE');
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="academic-promotion-modal"]')).toBeTruthy();

      const termModeBtn = el.querySelector('[data-testid="promo-mode-term"]') as HTMLButtonElement;
      termModeBtn.click();
      fixture.detectChanges();
      expect(cmp.promotionMode()).toBe('TERM');

      const selectAllCheckbox = el.querySelector('[data-testid="promo-select-all-checkbox"]') as HTMLInputElement;
      selectAllCheckbox.click();
      fixture.detectChanges();
      expect(cmp.promotionSelectedIds().has('st_egy_1')).toBeTrue();

      // Open permanent delete confirmation via shared AdminConfirmDialogComponent
      cmp.openPermanentDeleteModal(students[1]);
      fixture.detectChanges();
      const confirmModal = el.querySelector('[data-testid="confirm-permanent-delete-modal"]') as HTMLElement | null;
      expect(confirmModal).toBeTruthy();
      expect(confirmModal?.classList.contains('z-layer-dialog')).toBeTrue();

      const confirmBtn = el.querySelector('[data-testid="confirm-permanent-delete-btn"]') as HTMLButtonElement;
      confirmBtn.click();
      const delReq = httpMock.expectOne('/api/v1/admin/users/students/st_arch_1');
      expect(delReq.request.method).toBe('DELETE');
      delReq.flush({ success: true, data: {} });
      expect(cmp.studentPendingPermanentDelete()).toBeNull();
      httpMock.verify();
    });

    it('InteractiveGradingStudioComponent keeps Inspector open on lightbox Escape and rolls back failed essay grading cleanly', () => {
      TestBed.configureTestingModule({
        imports: [InteractiveGradingStudioComponent],
        providers: [provideHttpClient(), provideHttpClientTesting()]
      });
      const httpMock = TestBed.inject(HttpTestingController);
      const fixture = TestBed.createComponent(InteractiveGradingStudioComponent);
      const cmp = fixture.componentInstance;

      fixture.componentRef.setInput('pendingSubmissions', []);
      fixture.detectChanges();

      httpMock.match('/api/v1/public/active-grades').forEach((r) => r.flush({ success: true, data: {} }));
      httpMock.match('/api/v1/admin/submissions').forEach((r) =>
        r.flush({ success: true, data: { submissions: [], stats: { totalSubmissions: 0, pendingReviewCount: 0, publishedCount: 0, inProgressCount: 0 } } })
      );

      const submission: AllQuizSubmissionItem = {
        id: 'sub_essay_err',
        studentId: 'st_9',
        studentName: 'مريم سامي',
        haCode: 'HA9001',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        academicTerm: 'TERM_1',
        assessmentId: 'asm_9',
        assessmentTitle: 'واجب التفاضل',
        assessmentType: 'HOMEWORK',
        attemptNumber: 1,
        totalPoints: 10,
        mcqAutoScore: 5,
        essayManualScore: 0,
        finalTotalScore: 5,
        scorePercentage: 50,
        status: 'PENDING',
        hasEssayQuestions: true,
        submittedAt: '10:00',
        startedAt: '09:45',
        elapsedTimeSec: 900,
        isSuspiciousFastSolve: false,
        clockTamperDetected: false,
        answers: [
          {
            questionId: 'q_mcq_1',
            questionText: 'Q1',
            questionType: 'MCQ',
            points: 5,
            pointsEarned: 5,
            isCorrect: true
          },
          {
            questionId: 'q_essay_1',
            questionText: 'Prove f(x)',
            questionType: 'ESSAY_PHOTO',
            points: 5,
            pointsEarned: 0,
            isCorrect: false,
            isPendingManualGrading: true,
            gradingDecision: null,
            studentSolutionImages: [{ questionId: 'q_essay_1', imageUrl: 'https://cdn.example.com/sol.webp', rotationDeg: 0 }]
          }
        ],
        homeworkImages: [],
        teacherFeedbackNotes: ''
      };

      // 1. Open Inspector + Lightbox -> Escape closes ONLY lightbox
      cmp.openAnswersInspector(submission);
      cmp.openImagePreview('https://cdn.example.com/sol.webp');
      fixture.detectChanges();
      expect(cmp.isAnswersModalOpen()).toBeTrue();
      expect(cmp.previewImageUrl()).toBe('https://cdn.example.com/sol.webp');

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(cmp.previewImageUrl()).toBeNull();
      expect(cmp.isAnswersModalOpen()).toBeTrue();

      // 2. Essay grading stays PENDING (no auto-publish) and HTTP error rolls back totals completely
      cmp.gradeEssayQuestionInModal(submission, submission.answers[1], 'FULL');
      expect(submission.status).toBe('PENDING');
      expect(submission.finalTotalScore).toBe(10);

      const gradeReq = httpMock.expectOne('/api/v1/admin/submissions/sub_essay_err/grade');
      expect(gradeReq.request.body.publish).toBeFalse();
      gradeReq.error(new ProgressEvent('network'));

      expect(submission.status).toBe('PENDING');
      expect(submission.essayManualScore).toBe(0);
      expect(submission.finalTotalScore).toBe(5);
      expect(submission.scorePercentage).toBe(50);
      expect(submission.answers[1].isPendingManualGrading).toBeTrue();
      expect(submission.answers[1].isCorrect).toBeFalse();
      expect(submission.answers[1].pointsEarned).toBe(0);

      // 3. Approval confirmation blocks Escape while in-flight
      cmp.confirmAndApproveSubmission(submission);
      fixture.detectChanges();
      expect(cmp.pendingApprovalSubmission()).toBe(submission);

      cmp.proceedWithApproval();
      fixture.detectChanges();
      expect(cmp.isApprovingId()).toBe('sub_essay_err');

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(cmp.pendingApprovalSubmission()).toBe(submission);

      const approveReq = httpMock.expectOne('/api/v1/admin/submissions/sub_essay_err/approve');
      approveReq.flush({ success: true });
      httpMock.match('/api/v1/admin/submissions').forEach((r) =>
        r.flush({ success: true, data: { submissions: [], stats: { totalSubmissions: 0, pendingReviewCount: 0, publishedCount: 0, inProgressCount: 0 } } })
      );
      expect(cmp.pendingApprovalSubmission()).toBeNull();
      httpMock.verify();
    });
  });
});
