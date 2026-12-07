import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AssessmentItem } from '../../assessment-studio/assessment-studio.models';
import { GradeStudentPreviewModalComponent } from './grade-student-preview-modal.component';
import { mergeGradePreviewQuizzes } from './grade-student-preview-modal.models';

describe('GradeStudentPreviewModalComponent', () => {
  let component: GradeStudentPreviewModalComponent;
  let fixture: ComponentFixture<GradeStudentPreviewModalComponent>;
  let httpMock: HttpTestingController;
  let isArabicSignal = signal<boolean>(true);

  const mockLangService = {
    isArabic: () => isArabicSignal(),
    isRtl: () => isArabicSignal(),
    isEnglish: () => !isArabicSignal(),
    currentLang: () => (isArabicSignal() ? 'ar' : 'en')
  };

  function flushDefaultTracksIfRequested(): void {
    const reqs = httpMock.match('/api/v1/public/active-grades');
    reqs.forEach((req) =>
      req.flush({
        success: true,
        data: {
          activeGrades: ['SEC_3', 'SEC_2'],
          curriculaTracks: []
        }
      })
    );
  }

  beforeEach(async () => {
    isArabicSignal = signal<boolean>(true);

    await TestBed.configureTestingModule({
      imports: [GradeStudentPreviewModalComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LangService, useValue: mockLangService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(GradeStudentPreviewModalComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should stay hidden when isOpen is false and issue zero HTTP requests', () => {
    fixture.componentRef.setInput('isOpen', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="grade-student-preview-modal"]')).toBeNull();
  });

  it('should load units, lectures, and assessments strictly using activeAcademicTerm', () => {
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_2');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();

    const unitsReq = httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_2');
    const asmReq = httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_2');

    unitsReq.flush({
      success: true,
      data: [
        {
          _id: 'unit_1',
          order_index: 1,
          title_ar: 'الوحدة الأولى: التفاضل',
          title_en: 'Unit 1: Calculus',
          is_published: true
        }
      ]
    });

    asmReq.flush({
      success: true,
      data: [
        {
          _id: 'asm_general_1',
          title_ar: 'اختبار عام شامل',
          title_en: 'General Exam',
          curriculum: 'EGYPTIAN',
          grade_level: 'SEC_3',
          academic_term: 'TERM_2',
          assessment_type: 'COMPREHENSIVE_EXAM',
          time_limit_minutes: 45,
          is_published: true,
          questions: [{ _id: 'qg1', order: 1, question_type: 'MCQ', question_text: 'سؤال', options: ['1', '2', '3', '4'], correct_option_index: 0, points: 5 }]
        }
      ]
    });

    const contentsReq = httpMock.expectOne('/api/v1/units/unit_1/curriculum-contents');
    contentsReq.flush({
      success: true,
      data: {
        lectures: [
          {
            _id: 'lec_1',
            order_index: 1,
            lecture_title_ar: 'المحاضرة الأولى: النهايات',
            lecture_title_en: 'Lecture 1: Limits',
            youtube_video_id: 'dQw4w9WgXcQ',
            google_drive_pdf_id: 'drive_file_1',
            is_print_allowed: true,
            video_duration_sec: 1200,
            is_free_trial: true,
            linked_assessment_id: 'asm_lec_1'
          }
        ],
        assessments: [
          {
            _id: 'asm_lec_1',
            unit_package_id: 'unit_1',
            lecture_id: 'lec_1',
            title_ar: 'كويز النهايات',
            title_en: 'Limits Quiz',
            assessment_type: 'QUIZ',
            time_limit_minutes: 20,
            is_published: true,
            questions: [
              { _id: 'q1', order: 1, question_type: 'MCQ', question_text: 'نهاية س', options: ['0', '1', '2', '3'], correct_option_index: 1, points: 5 }
            ]
          }
        ]
      }
    });

    fixture.detectChanges();

    const hostEl: HTMLElement = fixture.nativeElement;
    expect(hostEl.querySelector('[data-testid="grade-preview-active-term-badge"]')?.textContent?.trim()).toBe('الترم الثاني');
    expect(component.totalLecturesCount()).toBe(1);
    expect(component.totalQuizzesCount()).toBe(2);
    expect(hostEl.querySelectorAll('[data-testid="grade-preview-lecture-row"]').length).toBe(1);

    // Switch to Quizzes tab -> both unit quiz and general grade exam appear cleanly
    const quizzesTabBtn: HTMLButtonElement | null = hostEl.querySelector('[data-testid="grade-preview-tab-quizzes"]');
    quizzesTabBtn?.click();
    fixture.detectChanges();

    const quizCards = hostEl.querySelectorAll('[data-testid="grade-preview-quiz-card"]');
    expect(quizCards.length).toBe(2);
  });

  it('should omit term query params for curricula without academic terms (INTERNATIONAL)', () => {
    fixture.componentRef.setInput('initialCurriculum', 'INTERNATIONAL');
    fixture.componentRef.setInput('initialGrade', 'US_GRADE_10');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_2');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();

    const unitsReq = httpMock.expectOne('/api/v1/units?curriculum=INTERNATIONAL&gradeLevel=US_GRADE_10');
    const asmReq = httpMock.expectOne('/api/v1/admin/assessments?curriculum=INTERNATIONAL&gradeLevel=US_GRADE_10');
    unitsReq.flush({ success: true, data: [] });
    asmReq.flush({ success: true, data: [] });

    fixture.detectChanges();

    const hostEl: HTMLElement = fixture.nativeElement;
    expect(hostEl.querySelector('[data-testid="grade-preview-active-term-badge"]')).toBeNull();
    expect(hostEl.querySelector('[data-testid="grade-preview-empty-lectures"]')).toBeTruthy();
  });

  it('should reload when switching grades and emit assessmentPreviewRequested when clicking a quiz', () => {
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();

    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1').flush({ success: true, data: [] });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_1').flush({ success: true, data: [] });

    // Switch grade inside modal to SEC_2 -> must still use TERM_1 (teacher active term)
    component.onGradeChange('SEC_2');

    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_2&term=TERM_1').flush({ success: true, data: [] });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_2&academicTerm=TERM_1').flush({
      success: true,
      data: [
        {
          _id: 'asm_sec2',
          title_ar: 'كويز ثانية ثانوي',
          title_en: 'Sec 2 Quiz',
          curriculum: 'EGYPTIAN',
          grade_level: 'SEC_2',
          academic_term: 'TERM_1',
          assessment_type: 'QUIZ',
          time_limit_minutes: 15,
          is_published: true,
          questions: [{ _id: 'q1', order: 1, question_type: 'MCQ', question_text: 'س', options: ['أ', 'ب', 'ج', 'د'], correct_option_index: 0, points: 5 }]
        }
      ]
    });

    component.setActiveTab('QUIZZES');
    fixture.detectChanges();

    const emitted: AssessmentItem[] = [];
    component.assessmentPreviewRequested.subscribe((item) => emitted.push(item));

    const openBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="grade-preview-quiz-open-btn"]');
    expect(openBtn).toBeTruthy();
    openBtn?.click();

    expect(emitted.length).toBe(1);
    expect(emitted[0].id).toBe('asm_sec2');
    expect(emitted[0].questions.length).toBe(1);
  });

  it('should open student lecture viewer with video/pdf switcher and return cleanly to lectures list', () => {
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();

    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1').flush({
      success: true,
      data: [{ _id: 'u1', order_index: 1, title_ar: 'الوحدة 1', title_en: 'Unit 1', is_published: true }]
    });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_1').flush({
      success: true,
      data: []
    });
    httpMock.expectOne('/api/v1/units/u1/curriculum-contents').flush({
      success: true,
      data: {
        lectures: [
          {
            _id: 'lec_vid',
            order_index: 1,
            lecture_title_ar: 'درس التكامل',
            lecture_title_en: 'Integration Lesson',
            youtube_video_id: 'dQw4w9WgXcQ',
            google_drive_pdf_id: 'pdf_123',
            is_print_allowed: false,
            video_duration_sec: 600
          }
        ],
        assessments: []
      }
    });
    fixture.detectChanges();

    const openLecBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="grade-preview-open-lecture-btn"]');
    openLecBtn?.click();
    fixture.detectChanges();

    const playbackReq = httpMock.expectOne('/api/v1/lectures/lec_vid/secure-playback');
    playbackReq.flush({ success: true, data: { videoId: 'dQw4w9WgXcQ' } });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="grade-preview-lecture-viewer"]')).toBeTruthy();
    expect(component.playerMode()).toBe('video');
    expect(component.playbackToken()).toBe('dQw4w9WgXcQ');
    expect(fixture.nativeElement.querySelector('[data-testid="grade-preview-mode-pdf"]')).toBeTruthy();

    const backBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="grade-preview-back-btn"]');
    backBtn?.click();
    fixture.detectChanges();

    expect(component.activeLecture()).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="grade-preview-lectures-list"]')).toBeTruthy();
  });

  it('should show error state on units fetch failure and allow retry', () => {
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();

    httpMock
      .expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1')
      .flush({ message: 'Server error' }, { status: 500, statusText: 'Server Error' });
    httpMock.match('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_1');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="grade-preview-error"]')).toBeTruthy();

    component.retryLoad();
    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1').flush({ success: true, data: [] });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_1').flush({ success: true, data: [] });
    fixture.detectChanges();

    expect(component.errorMessage()).toBeNull();
  });

  it('should maintain strict AR/EN language separation with zero stray words or emojis', () => {
    // 1. Arabic mode: zero English UI labels (like PDF, Quiz, min, Q)
    isArabicSignal.set(true);
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();
    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1').flush({
      success: true,
      data: [{ _id: 'u1', order_index: 1, title_ar: 'الوحدة الأولى', title_en: 'First Unit', is_published: true }]
    });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_1').flush({
      success: true,
      data: []
    });
    httpMock.expectOne('/api/v1/units/u1/curriculum-contents').flush({
      success: true,
      data: {
        lectures: [
          {
            _id: 'l1',
            order_index: 1,
            lecture_title_ar: 'محاضرة الجبر',
            lecture_title_en: 'Algebra Lecture',
            google_drive_pdf_id: 'file_1'
          }
        ],
        assessments: []
      }
    });
    fixture.detectChanges();

    const arabicModalText = fixture.nativeElement.querySelector('[data-testid="grade-student-preview-modal"]')?.textContent || '';
    expect(arabicModalText).not.toContain('PDF');
    expect(arabicModalText).not.toContain('Quiz');
    expect(arabicModalText).not.toContain('Student Preview');

    // 2. English mode: zero Arabic characters in modal chrome & content
    isArabicSignal.set(false);
    fixture.detectChanges();

    const englishModalText = fixture.nativeElement.querySelector('[data-testid="grade-student-preview-modal"]')?.textContent || '';
    expect(/[\u0600-\u06FF]/.test(englishModalText)).toBeFalse();
  });

  it('mergeGradePreviewQuizzes should deduplicate by ID and preserve richer questions list', () => {
    const baseAsm: AssessmentItem = {
      id: 'a1',
      titleAr: 'كويز 1',
      titleEn: 'Quiz 1',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_3',
      term: 'TERM_1',
      calculatorType: 'NONE',
      durationMinutes: 20,
      passPercentage: 60,
      maxAttempts: 1,
      totalPoints: 0,
      isPublished: true,
      isPlacementTest: false,
      submissionsCount: 0,
      questions: []
    };

    const merged = mergeGradePreviewQuizzes(
      [
        {
          id: 'a1',
          unitId: 'u1',
          unitTitleAr: 'الوحدة 1',
          unitTitleEn: 'Unit 1',
          lectureId: null,
          lectureTitleAr: '',
          lectureTitleEn: '',
          titleAr: 'كويز 1',
          titleEn: 'Quiz 1',
          assessmentType: 'QUIZ',
          isPlacementTest: false,
          questionsCount: 0,
          durationMinutes: 20,
          isPublished: true,
          isFree: false,
          assessmentItem: baseAsm
        }
      ],
      [
        {
          id: 'a1',
          unitId: 'u1',
          unitTitleAr: '',
          unitTitleEn: '',
          lectureId: 'l1',
          lectureTitleAr: 'محاضرة 1',
          lectureTitleEn: 'Lecture 1',
          titleAr: 'كويز 1',
          titleEn: 'Quiz 1',
          assessmentType: 'QUIZ',
          isPlacementTest: false,
          questionsCount: 1,
          durationMinutes: 20,
          isPublished: true,
          isFree: false,
          assessmentItem: {
            ...baseAsm,
            questions: [
              {
                id: 'q1',
                order: 1,
                type: 'MCQ',
                textAr: 'س',
                options: ['1', '2', '3', '4'],
                correctOptionIndex: 0,
                points: 5,
                youtubeSolutionUrl: 'https://youtu.be/dQw4w9WgXcQ'
              }
            ]
          }
        }
      ]
    );

    expect(merged.length).toBe(1);
    expect(merged[0].unitTitleAr).toBe('الوحدة 1');
    expect(merged[0].lectureId).toBe('l1');
    expect(merged[0].assessmentItem.questions.length).toBe(1);
    expect(merged[0].assessmentItem.questions[0].youtubeSolutionUrl).toBe('https://youtu.be/dQw4w9WgXcQ');

    // Equal question count: must still preserve youtubeSolutionUrl & explanationAr from secondary item
    const equalCountMerged = mergeGradePreviewQuizzes(
      [
        {
          id: 'a2',
          unitId: 'u1',
          unitTitleAr: 'الوحدة 1',
          unitTitleEn: 'Unit 1',
          lectureId: null,
          lectureTitleAr: '',
          lectureTitleEn: '',
          titleAr: 'كويز 2',
          titleEn: 'Quiz 2',
          assessmentType: 'QUIZ',
          isPlacementTest: false,
          questionsCount: 1,
          durationMinutes: 15,
          isPublished: true,
          isFree: false,
          assessmentItem: {
            ...baseAsm,
            id: 'a2',
            questions: [
              { id: 'q_eq', order: 1, type: 'MCQ', textAr: 'س', options: ['1', '2'], correctOptionIndex: 0, points: 5 }
            ]
          }
        }
      ],
      [
        {
          id: 'a2',
          unitId: 'u1',
          unitTitleAr: '',
          unitTitleEn: '',
          lectureId: null,
          lectureTitleAr: '',
          lectureTitleEn: '',
          titleAr: 'كويز 2',
          titleEn: 'Quiz 2',
          assessmentType: 'QUIZ',
          isPlacementTest: false,
          questionsCount: 1,
          durationMinutes: 15,
          isPublished: true,
          isFree: false,
          assessmentItem: {
            ...baseAsm,
            id: 'a2',
            questions: [
              {
                id: 'q_eq',
                order: 1,
                type: 'MCQ',
                textAr: 'س',
                options: ['1', '2'],
                correctOptionIndex: 0,
                points: 5,
                explanationAr: 'شرح تفصيلي',
                youtubeSolutionUrl: 'https://youtu.be/dQw4w9WgXcQ'
              }
            ]
          }
        }
      ]
    );
    expect(equalCountMerged[0].assessmentItem.questions[0].youtubeSolutionUrl).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(equalCountMerged[0].assessmentItem.questions[0].explanationAr).toBe('شرح تفصيلي');
  });

  it('should automatically reload when activeAcademicTerm updates reactively while open', () => {
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();
    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1').flush({ success: true, data: [] });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_1').flush({ success: true, data: [] });

    // Teacher's CMS config finishes loading with TERM_2 active
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_2');
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_2').flush({ success: true, data: [] });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_2').flush({ success: true, data: [] });
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="grade-preview-active-term-badge"]')?.textContent?.trim()
    ).toBe('الترم الثاني');
  });

  it('should open PDF-only lecture directly in pdf mode without requesting secure-playback and emit linked quiz preview from row and viewer', () => {
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();
    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1').flush({
      success: true,
      data: [{ _id: 'u_pdf', order_index: 1, title_ar: 'وحدة الملزمة', title_en: 'PDF Unit', is_published: true }]
    });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_1').flush({
      success: true,
      data: []
    });
    httpMock.expectOne('/api/v1/units/u_pdf/curriculum-contents').flush({
      success: true,
      data: {
        lectures: [
          {
            _id: 'lec_pdf_only',
            order_index: 1,
            lecture_title_ar: 'ملزمة المراجعة',
            lecture_title_en: 'Revision PDF',
            google_drive_pdf_id: 'drive_only_1',
            is_print_allowed: true,
            linked_assessment_id: 'asm_pdf_quiz'
          }
        ],
        assessments: [
          {
            _id: 'asm_pdf_quiz',
            unit_package_id: 'u_pdf',
            lecture_id: 'lec_pdf_only',
            title_ar: 'كويز الملزمة',
            title_en: 'PDF Quiz',
            assessment_type: 'QUIZ',
            time_limit_minutes: 15,
            is_published: true,
            questions: [
              { _id: 'qp1', order: 1, question_type: 'MCQ', question_text: 'س', options: ['1', '2', '3', '4'], correct_option_index: 0, points: 5 }
            ]
          }
        ]
      }
    });
    fixture.detectChanges();

    const emitted: AssessmentItem[] = [];
    component.assessmentPreviewRequested.subscribe((item) => emitted.push(item));

    // 1. Click linked quiz directly from lecture row
    const rowQuizBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="grade-preview-row-quiz-btn"]');
    expect(rowQuizBtn).toBeTruthy();
    rowQuizBtn?.click();
    expect(emitted.length).toBe(1);
    expect(emitted[0].id).toBe('asm_pdf_quiz');

    // 2. Open PDF-only lecture -> defaults to pdf mode, zero /secure-playback call
    const openLecBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="grade-preview-open-lecture-btn"]');
    openLecBtn?.click();
    fixture.detectChanges();

    httpMock.expectNone('/api/v1/lectures/lec_pdf_only/secure-playback');
    expect(component.playerMode()).toBe('pdf');
    // Flush or cancel any PDF stream request triggered by ProtectedPdfCanvasComponent
    httpMock.match((req) => req.url.includes('/api/v1/lectures/lec_pdf_only/pdf/')).forEach((r) =>
      r.flush(new ArrayBuffer(0))
    );

    // 3. Click linked quiz from inside active lecture viewer
    const viewerQuizBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="grade-preview-lecture-quiz-btn"]');
    expect(viewerQuizBtn).toBeTruthy();
    viewerQuizBtn?.click();
    expect(emitted.length).toBe(2);
    expect(emitted[1].id).toBe('asm_pdf_quiz');
  });

  it('should preserve custom grades on open before active-grades metadata loads', () => {
    fixture.componentRef.setInput('initialCurriculum', 'GULF');
    fixture.componentRef.setInput('initialGulfCountry', 'SA');
    fixture.componentRef.setInput('initialGrade', 'QODORAT');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_2');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    expect(component.previewGrade()).toBe('QODORAT');
    expect(component.displayedGradeOptions().some((g) => g.code === 'QODORAT')).toBeTrue();

    // Must query QODORAT (not fall back to GRADE_12)
    httpMock.expectOne('/api/v1/units?curriculum=GULF&gradeLevel=QODORAT&term=TERM_2').flush({
      success: true,
      data: []
    });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=GULF&gradeLevel=QODORAT&academicTerm=TERM_2').flush({
      success: true,
      data: []
    });

    // Tracks metadata arrives later with the custom grade label
    httpMock.match('/api/v1/public/active-grades').forEach((req) =>
      req.flush({
        success: true,
        data: {
          activeGrades: ['QODORAT'],
          curriculaTracks: [
            {
              code: 'GULF',
              nameAr: 'المنهج الخليجي',
              nameEn: 'Gulf Curricula',
              grades: [
                { code: 'QODORAT', titleAr: 'القدرات الكمية', titleEn: 'Quantitative Aptitude', isCustom: true, countryCode: 'SA' }
              ]
            }
          ]
        }
      })
    );
    fixture.detectChanges();

    expect(component.previewGrade()).toBe('QODORAT');
    const selectEl: HTMLSelectElement | null = fixture.nativeElement.querySelector('[data-testid="grade-preview-grade-select"]');
    expect(selectEl?.textContent).toContain('القدرات الكمية');
  });

  it('should exclude cross-term unit assessments while keeping general active-term assessments and placement badge', () => {
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_2');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();

    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_2').flush({
      success: true,
      data: [{ _id: 'unit_term2', order_index: 1, title_ar: 'وحدة ترم 2', title_en: 'Term 2 Unit', is_published: true }]
    });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_2').flush({
      success: true,
      data: [
        {
          _id: 'asm_leaked_term1_unit',
          unit_package_id: { _id: 'unit_term1', title_ar: 'وحدة ترم 1' },
          title_ar: 'كويز مسرب من ترم 1',
          curriculum: 'EGYPTIAN',
          grade_level: 'SEC_3',
          academic_term: 'ALL_TERMS',
          assessment_type: 'QUIZ',
          time_limit_minutes: 15,
          is_published: true,
          questions: []
        },
        {
          _id: 'asm_general_placement',
          unit_package_id: null,
          title_ar: 'اختبار تحديد المستوى',
          title_en: 'Placement Exam',
          curriculum: 'EGYPTIAN',
          grade_level: 'SEC_3',
          academic_term: 'TERM_2',
          assessment_type: 'COMPREHENSIVE_EXAM',
          is_placement_test: true,
          time_limit_minutes: 30,
          is_published: true,
          questions: []
        }
      ]
    });
    httpMock.expectOne('/api/v1/units/unit_term2/curriculum-contents').flush({
      success: true,
      data: { lectures: [], assessments: [] }
    });
    fixture.detectChanges();

    // Only the general assessment remains; the TERM_1 unit quiz is filtered out
    expect(component.previewQuizzes().map((q) => q.id)).toEqual(['asm_general_placement']);

    component.setActiveTab('QUIZZES');
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('[data-testid="grade-preview-quiz-card"]');
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('تحديد مستوى');
    expect(cards[0].textContent).toContain('0 سؤال');
    expect(cards[0].textContent).not.toContain('0 أسئلة');
  });

  it('should detect video on encrypted-only lecture with PDF, reject cipher playback token, and pause player when launching quiz', () => {
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();
    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1').flush({
      success: true,
      data: [{ _id: 'u_enc', order_index: 1, title_ar: 'الوحدة', title_en: 'Unit', is_published: true }]
    });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_1').flush({
      success: true,
      data: []
    });
    httpMock.expectOne('/api/v1/units/u_enc/curriculum-contents').flush({
      success: true,
      data: {
        lectures: [
          {
            _id: 'lec_enc_pdf',
            order_index: 1,
            lecture_title_ar: 'محاضرة مشفرة مع ملزمة',
            lecture_title_en: 'Encrypted Video + PDF',
            video_duration_sec: 900,
            google_drive_pdf_id: 'drive_enc_1',
            is_published: false,
            linked_assessment_id: 'asm_enc_1'
          }
        ],
        assessments: [
          {
            _id: 'asm_enc_1',
            unit_package_id: 'u_enc',
            lecture_id: 'lec_enc_pdf',
            title_ar: 'كويز المحاضرة',
            title_en: 'Lecture Quiz',
            assessment_type: 'QUIZ',
            time_limit_minutes: 15,
            is_published: true,
            questions: [
              { _id: 'q1', order: 1, question_type: 'MCQ', question_text: 'س', options: ['1', '2'], correctOptionIndex: 0, points: 5 }
            ]
          }
        ]
      }
    });
    fixture.detectChanges();

    const row = fixture.nativeElement.querySelector('[data-testid="grade-preview-lecture-row"]') as HTMLElement;
    expect(row.textContent).toContain('فيديو');
    expect(row.textContent).toContain('ملزمة');
    expect(row.textContent).toContain('مسودة');

    // Click row directly to open lecture
    row.click();
    fixture.detectChanges();

    // Backend returns only an encrypted cipher sessionVideoToken (no valid 11-char ID) -> must NOT pass raw cipher and must fall back to PDF
    httpMock.expectOne('/api/v1/lectures/lec_enc_pdf/secure-playback').flush({
      success: true,
      data: { videoId: '', sessionVideoToken: 'aabbccdd:11223344:deadbeef' }
    });
    fixture.detectChanges();

    expect(component.playbackToken()).toBe('');
    expect(component.playerMode()).toBe('pdf');
    httpMock.match((req) => req.url.includes('/api/v1/lectures/lec_enc_pdf/pdf/')).forEach((r) =>
      r.flush(new ArrayBuffer(0))
    );

    // Now test valid playback + pausing YouTube player when launching linked quiz
    component.closeLectureViewer();
    fixture.detectChanges();
    component.openLecture(component.previewUnits()[0].lectures[0]);
    fixture.detectChanges();
    httpMock.expectOne('/api/v1/lectures/lec_enc_pdf/secure-playback').flush({
      success: true,
      data: { videoId: 'dQw4w9WgXcQ' }
    });
    fixture.detectChanges();

    const player = component.youtubePlayer();
    expect(player).toBeTruthy();
    const pauseSpy = spyOn(player!, 'pauseVideo').and.callThrough();

    const viewerQuizBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('[data-testid="grade-preview-lecture-quiz-btn"]');
    viewerQuizBtn?.click();
    expect(pauseSpy).toHaveBeenCalled();
  });

  it('should highlight general quizzes banner in Lectures tab, group general vs lecture quizzes, and allow term switching', () => {
    fixture.componentRef.setInput('initialCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('initialGrade', 'SEC_3');
    fixture.componentRef.setInput('activeAcademicTerm', 'TERM_1');
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    flushDefaultTracksIfRequested();
    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_1').flush({
      success: true,
      data: [{ _id: 'u_t1', order_index: 1, title_ar: 'الوحدة الأولى', title_en: 'Unit 1', is_published: true }]
    });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_1').flush({
      success: true,
      data: [
        {
          _id: 'asm_gen_quiz',
          unit_package_id: null,
          lecture_id: null,
          title_ar: 'كويز عام على المنهج',
          title_en: 'General Curriculum Quiz',
          curriculum: 'EGYPTIAN',
          grade_level: 'SEC_3',
          academic_term: 'TERM_1',
          assessment_type: 'QUIZ',
          time_limit_minutes: 25,
          is_published: true,
          questions: []
        }
      ]
    });
    httpMock.expectOne('/api/v1/units/u_t1/curriculum-contents').flush({
      success: true,
      data: {
        lectures: [
          {
            _id: 'lec_t1',
            order_index: 1,
            lecture_title_ar: 'المحاضرة الأولى',
            lecture_title_en: 'Lecture 1',
            youtube_video_id: 'dQw4w9WgXcQ'
          }
        ],
        assessments: [
          {
            _id: 'asm_lec_quiz',
            unit_package_id: 'u_t1',
            lecture_id: 'lec_t1',
            title_ar: 'كويز المحاضرة',
            title_en: 'Lecture Quiz',
            assessment_type: 'QUIZ',
            time_limit_minutes: 15,
            is_published: true,
            questions: []
          }
        ]
      }
    });
    fixture.detectChanges();

    const hostEl: HTMLElement = fixture.nativeElement;
    // General quizzes shortcut banner is immediately visible in Lectures tab
    const banner = hostEl.querySelector('[data-testid="grade-preview-general-quizzes-banner"]');
    expect(banner).toBeTruthy();
    expect(banner?.textContent).toContain('كويز عام واحد');

    // Clicking the banner button opens the Quizzes tab with separated General vs Unit/Lecture sections
    const openGeneralBtn: HTMLButtonElement | null = hostEl.querySelector('[data-testid="grade-preview-open-general-quizzes-btn"]');
    openGeneralBtn?.click();
    fixture.detectChanges();

    expect(component.activeTab()).toBe('QUIZZES');
    const generalSection = hostEl.querySelector('[data-testid="grade-preview-general-quizzes-section"]');
    const unitSection = hostEl.querySelector('[data-testid="grade-preview-unit-quizzes-section"]');
    expect(generalSection).toBeTruthy();
    expect(unitSection).toBeTruthy();
    expect(generalSection?.textContent).toContain('كويز عام على المنهج');
    expect(generalSection?.textContent).toContain('كويز عام');
    expect(unitSection?.textContent).toContain('كويز المحاضرة');

    // Teacher switches to Term 2 using modal term toggle to inspect Term 2 general quizzes
    const term2Btn: HTMLButtonElement | null = hostEl.querySelector('[data-testid="grade-preview-term-2-btn"]');
    expect(term2Btn).toBeTruthy();
    term2Btn?.click();
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/units?curriculum=EGYPTIAN&gradeLevel=SEC_3&term=TERM_2').flush({
      success: true,
      data: []
    });
    httpMock.expectOne('/api/v1/admin/assessments?curriculum=EGYPTIAN&gradeLevel=SEC_3&academicTerm=TERM_2').flush({
      success: true,
      data: [
        {
          _id: 'asm_gen_term2',
          unit_package_id: null,
          lecture_id: null,
          title_ar: 'كويز عام ترم ثاني',
          title_en: 'Term 2 General Quiz',
          curriculum: 'EGYPTIAN',
          grade_level: 'SEC_3',
          academic_term: 'TERM_2',
          assessment_type: 'QUIZ',
          time_limit_minutes: 30,
          is_published: true,
          questions: []
        }
      ]
    });
    fixture.detectChanges();

    expect(component.previewTerm()).toBe('TERM_2');
    expect(hostEl.querySelector('[data-testid="grade-preview-active-term-badge"]')?.textContent?.trim()).toBe('الترم الثاني');
    expect(component.generalQuizzes().map((q) => q.id)).toEqual(['asm_gen_term2']);
  });
});
