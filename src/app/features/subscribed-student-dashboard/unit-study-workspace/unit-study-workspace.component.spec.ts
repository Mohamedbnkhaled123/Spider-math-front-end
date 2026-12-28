import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { UnitStudyWorkspaceComponent } from './unit-study-workspace.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';

describe('UnitStudyWorkspaceComponent', () => {
  let component: UnitStudyWorkspaceComponent;
  let fixture: ComponentFixture<UnitStudyWorkspaceComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UnitStudyWorkspaceComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: LangService,
          useValue: {
            isArabic: () => true,
            currentLang: () => 'ar'
          }
        }
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UnitStudyWorkspaceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should switch between video and PDF tabs', () => {
    expect(component.activeTab()).toBe('video');
    component.setTab('pdf');
    expect(component.activeTab()).toBe('pdf');
  });

  it('should select a lecture and compute active lecture', () => {
    component.workspaceData.update((w) => ({
      ...w,
      lectures: [
        {
          _id: 'lec_diff_1',
          titleAr: 'المحاضرة 1',
          titleEn: 'Lecture 1',
          order: 1,
          durationMinutes: 30,
          encryptedVideoId: 'xyz',
          isPrintAllowed: false,
          watchPercentage: 100,
          isCompleted: true,
          hasAssessment: false
        }
      ]
    }));
    component.selectLecture('lec_diff_1');
    expect(component.selectedLectureId()).toBe('lec_diff_1');
    expect(component.activeLecture()?.order).toBe(1);
  });

  it('should select target lecture and activate pdf tab if files-only', () => {
    const mockLectures = [
      {
        _id: 'lec_1',
        titleAr: 'المحاضرة 1',
        titleEn: 'Lecture 1',
        order: 1,
        durationMinutes: 30,
        encryptedVideoId: 'video_1',
        isPrintAllowed: false,
        watchPercentage: 0,
        isCompleted: false,
        hasAssessment: false
      },
      {
        _id: 'lec_2',
        titleAr: 'المحاضرة 2 (ملزمة فقط)',
        titleEn: 'Lecture 2 (Handout only)',
        order: 2,
        durationMinutes: 0,
        encryptedVideoId: '',
        googleDrivePdfFileId: 'pdf_file_2',
        isPrintAllowed: true,
        watchPercentage: 0,
        isCompleted: false,
        hasAssessment: false
      }
    ];

    component.workspaceData.update(w => ({ ...w, lectures: mockLectures }));
    component.selectLecture('lec_2');

    expect(component.selectedLectureId()).toBe('lec_2');
    expect(component.activeTab()).toBe('pdf');
  });

  it('should activate video tab if target lecture has video', () => {
    const mockLectures = [
      {
        _id: 'lec_video',
        titleAr: 'محاضرة فيديو',
        titleEn: 'Video Lecture',
        order: 1,
        durationMinutes: 45,
        encryptedVideoId: 'yt_vid_123',
        googleDrivePdfFileId: 'pdf_123',
        isPrintAllowed: false,
        watchPercentage: 10,
        isCompleted: false,
        hasAssessment: false
      }
    ];
    component.workspaceData.update(w => ({ ...w, lectures: mockLectures }));
    component.selectLecture('lec_video');
    expect(component.selectedLectureId()).toBe('lec_video');
    expect(component.activeTab()).toBe('video');
  });

  it('should sanitize raw id with ?lectureId= and extract fallback lecture ID', () => {
    const result = component.sanitizeUnitIdAndExtractFallback('unit_abc_123?lectureId=lec_xyz_456');
    expect(result.unitId).toBe('unit_abc_123');
    expect(result.fallbackLectureId).toBe('lec_xyz_456');
  });

  it('should sanitize percent-encoded raw id with %3FlectureId%3D and extract fallback lecture ID', () => {
    const result = component.sanitizeUnitIdAndExtractFallback('unit_abc_123%3FlectureId%3Dlec_xyz_789');
    expect(result.unitId).toBe('unit_abc_123');
    expect(result.fallbackLectureId).toBe('lec_xyz_789');
  });

  it('should sanitize raw id with multiple query params and extract fallback lecture ID', () => {
    const result = component.sanitizeUnitIdAndExtractFallback('unit_abc_123?foo=bar&lectureId=lec_multi_999&baz=qux');
    expect(result.unitId).toBe('unit_abc_123');
    expect(result.fallbackLectureId).toBe('lec_multi_999');
  });

  it('should sanitize raw unit id during loadUnitCurriculum and select fallback lecture', () => {
    component.loadUnitCurriculum('unit_corr_99?lectureId=lec_target');

    const req = httpMock.expectOne('/api/v1/units/unit_corr_99/curriculum-contents');
    expect(req.request.method).toBe('GET');

    req.flush({
      success: true,
      data: {
        unit: { _id: 'unit_corr_99', title_ar: 'الوحدة' },
        isSubscribed: true,
        lectures: [
          { _id: 'lec_first', lecture_title_ar: 'المحاضرة الأولى', order_index: 1 },
          { _id: 'lec_target', lecture_title_ar: 'المحاضرة المستهدفة', order_index: 2, youtube_video_id: 'vid_123' }
        ],
        assessments: []
      }
    });

    expect(component.selectedLectureId()).toBe('lec_target');
    expect(component.activeTab()).toBe('video');

    const tokenReq = httpMock.expectOne('/api/v1/lectures/lec_target/secure-playback');
    tokenReq.flush({ success: true, data: { token: 'mock_token', watchedChunksBitmap: '1100' } });
    expect(component.initialWatchedBitmap()).toBe('1100');
  });

  it('should scroll lecture viewport into view when selecting a lecture interactively', () => {
    const scrollIntoViewSpy = jasmine.createSpy('scrollIntoView');
    const originalGetById = document.getElementById.bind(document);
    spyOn(document, 'getElementById').and.callFake((id: string) => {
      if (id === 'lecture-viewport') {
        return { scrollIntoView: scrollIntoViewSpy } as unknown as HTMLElement;
      }
      return originalGetById(id);
    });

    const originalRaf = window.requestAnimationFrame;
    spyOn(window, 'requestAnimationFrame').and.callFake((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });

    component.workspaceData.update((w) => ({
      ...w,
      lectures: [
        {
          _id: 'lec_scroll_1',
          titleAr: 'المحاضرة 1',
          titleEn: 'Lecture 1',
          order: 1,
          durationMinutes: 20,
          encryptedVideoId: 'vid_scroll_1',
          isPrintAllowed: false,
          watchPercentage: 0,
          isCompleted: false,
          hasAssessment: false
        }
      ]
    }));

    component.selectLecture('lec_scroll_1', true);
    expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(originalRaf).toBeDefined();
  });

  it('should navigate directly to standalone assessment route when startAssessment is confirmed', async () => {
    spyOn(component.confirmDialogService, 'confirm').and.returnValue(Promise.resolve(true));
    const router = (component as any).router;
    const navigateSpy = spyOn(router, 'navigate');

    await component.startAssessment('asm_standalone_1', 'كويز تجريبي');
    expect(navigateSpy).toHaveBeenCalledWith(
      ['/student/assessments', 'asm_standalone_1'],
      { queryParams: undefined }
    );
  });

  it('should display quiz-lock theater screen for locked lectures with multiple blocking quizzes and unlimited retake CTA', async () => {
    component.loadUnitCurriculum('unit_gate_1');
    const req = httpMock.expectOne('/api/v1/units/unit_gate_1/curriculum-contents');
    req.flush({
      success: true,
      data: {
        unit: { _id: 'unit_gate_1', title_ar: 'وحدة التفاضل', title_en: 'Calculus Unit' },
        isSubscribed: true,
        lectures: [
          {
            _id: 'lec_1',
            order_index: 1,
            lecture_title_ar: 'المحاضرة الأولى',
            lecture_title_en: 'Lecture 1',
            youtube_video_id: 'dQw4w9WgXcQ',
            isAccessible: true,
            lockedByQuiz: false,
            linked_assessment_ids: ['quiz_1', 'quiz_2']
          },
          {
            _id: 'lec_2',
            order_index: 2,
            lecture_title_ar: 'المحاضرة الثانية',
            lecture_title_en: 'Lecture 2',
            isAccessible: false,
            lockedByQuiz: true,
            lockReason: 'QUIZ_REQUIRED',
            blockingAssessments: [
              {
                id: 'quiz_1',
                titleAr: 'كويز 1',
                titleEn: 'Quiz 1',
                lectureId: 'lec_1',
                lectureOrder: 1,
                lectureTitleAr: 'المحاضرة الأولى',
                lectureTitleEn: 'Lecture 1',
                passPercentage: 60,
                assessmentType: 'QUIZ'
              },
              {
                id: 'quiz_2',
                titleAr: 'كويز 2',
                titleEn: 'Quiz 2',
                lectureId: 'lec_1',
                lectureOrder: 1,
                lectureTitleAr: 'المحاضرة الأولى',
                lectureTitleEn: 'Lecture 1',
                passPercentage: 70,
                assessmentType: 'QUIZ'
              }
            ]
          }
        ],
        assessments: [
          {
            _id: 'quiz_1',
            lecture_id: 'lec_1',
            title_ar: 'كويز 1',
            title_en: 'Quiz 1',
            assessment_type: 'QUIZ',
            total_points: 10,
            time_limit_minutes: 15,
            max_attempts: 1,
            requires_pass_to_unlock_next: true,
            hasUnlimitedAttempts: true,
            studentAttemptStatus: {
              completedAttemptsCount: 2,
              inProgressSubmissionId: null,
              latestSubmissionId: 'sub_1',
              resultVisibility: 'PUBLISHED_TO_STUDENT_AND_PARENT',
              finalTotalScore: 4,
              timeWindowState: 'OPEN',
              isPassed: false,
              isGatingNextLecture: true
            }
          },
          {
            _id: 'quiz_2',
            lecture_id: 'lec_1',
            title_ar: 'كويز 2',
            title_en: 'Quiz 2',
            assessment_type: 'QUIZ',
            total_points: 10,
            time_limit_minutes: 15,
            max_attempts: 1,
            requires_pass_to_unlock_next: true,
            hasUnlimitedAttempts: true,
            studentAttemptStatus: {
              completedAttemptsCount: 0,
              inProgressSubmissionId: null,
              latestSubmissionId: null,
              resultVisibility: null,
              finalTotalScore: null,
              timeWindowState: 'OPEN',
              isPassed: false,
              isGatingNextLecture: true
            }
          }
        ]
      }
    });

    // Must land on Detailed Lessons Directory first without auto-loading Lecture 1
    expect(component.activeLecture()).toBeNull();
    httpMock.expectNone('/api/v1/lectures/lec_1/secure-playback');
    fixture.detectChanges();

    const directoryEl = fixture.nativeElement.querySelector('[data-testid="unit-lessons-directory"]');
    expect(directoryEl).toBeTruthy();
    expect(fixture.nativeElement.querySelectorAll('[data-testid="unit-lesson-directory-card"]').length).toBe(2);

    // Directory shows Quiz Locked badge on Lecture 2
    const lockedBadge = fixture.nativeElement.querySelector('[data-testid="playlist-quiz-locked-badge"]');
    expect(lockedBadge).toBeTruthy();

    // Selecting Lecture 2 must NOT request /secure-playback and must show both blocking quizzes
    component.selectLecture('lec_2');
    fixture.detectChanges();
    httpMock.expectNone('/api/v1/lectures/lec_2/secure-playback');

    const lockScreen = fixture.nativeElement.querySelector('[data-testid="lecture-quiz-lock-screen"]');
    expect(lockScreen).toBeTruthy();
    const ctaBtns = fixture.nativeElement.querySelectorAll('[data-testid="unlock-quiz-cta-btn"]');
    expect(ctaBtns.length).toBe(2);

    // Clicking Back to Lessons returns to the directory
    const backBtn = fixture.nativeElement.querySelector('[data-testid="back-to-lessons-btn"]') as HTMLButtonElement;
    expect(backBtn).toBeTruthy();
    backBtn.click();
    fixture.detectChanges();
    expect(component.activeLecture()).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="unit-lessons-directory"]')).toBeTruthy();
  });

  it('should fetch secure-playback and use opaque PDF IDs when curriculum-contents omits raw YouTube and Google Drive IDs', () => {
    component.loadUnitCurriculum('unit_opaque_1');
    const req = httpMock.expectOne('/api/v1/units/unit_opaque_1/curriculum-contents');
    req.flush({
      success: true,
      data: {
        unit: { _id: 'unit_opaque_1', title_ar: 'وحدة محمية', title_en: 'Protected Unit' },
        isSubscribed: true,
        lectures: [
          {
            _id: 'lec_vid_pdf',
            order_index: 1,
            lecture_title_ar: 'درس فيديو وملزمة',
            hasVideo: true,
            hasPdf: true,
            video_duration_sec: 600,
            isAccessible: true,
            pdf_materials: [
              { _id: 'opaque_pdf_1', id: 'opaque_pdf_1', title: 'ملزمة 1', isPrintAllowed: true, pagesCount: 5 }
            ]
          },
          {
            _id: 'lec_pdf_only',
            order_index: 2,
            lecture_title_ar: 'ملزمة فقط',
            hasVideo: false,
            hasPdf: true,
            video_duration_sec: 0,
            isAccessible: true,
            pdf_materials: [
              { _id: 'opaque_pdf_2', id: 'opaque_pdf_2', title: 'ملزمة 2', isPrintAllowed: false, pagesCount: 3 }
            ]
          }
        ],
        assessments: []
      }
    });

    expect(component.isMixedUnit()).toBeTrue();
    const mappedVidPdf = component.workspaceData().lectures[0];
    expect(mappedVidPdf.hasVideo).toBeTrue();
    expect(mappedVidPdf.hasPdf).toBeTrue();
    expect(mappedVidPdf.encryptedVideoId).toBe('');
    expect(mappedVidPdf.googleDrivePdfFileId).toBe('opaque_pdf_1');
    expect(mappedVidPdf.pdfMaterials?.[0]?.fileId).toBe('opaque_pdf_1');

    // Selecting video+PDF lecture with stripped YouTube ID MUST still open video tab and call /secure-playback
    component.selectLecture('lec_vid_pdf');
    expect(component.activeTab()).toBe('video');
    expect(component.isLoadingPlayback()).toBeTrue();
    expect(component.selectedPdfFileId()).toBe('opaque_pdf_1');

    const playbackReq = httpMock.expectOne('/api/v1/lectures/lec_vid_pdf/secure-playback');
    playbackReq.flush({
      success: true,
      data: {
        videoId: 'dQw4w9WgXcQ',
        watchedChunksBitmap: '111',
        pdfMaterials: [{ id: 'opaque_pdf_1', title: 'ملزمة 1', isPrintAllowed: true, pagesCount: 5 }]
      }
    });
    expect(component.isLoadingPlayback()).toBeFalse();
    expect(component.playbackToken()).toBe('dQw4w9WgXcQ');

    // Selecting PDF-only lecture opens PDF tab directly without calling /secure-playback
    component.selectLecture('lec_pdf_only');
    expect(component.activeTab()).toBe('pdf');
    expect(component.selectedPdfFileId()).toBe('opaque_pdf_2');
    httpMock.expectNone('/api/v1/lectures/lec_pdf_only/secure-playback');
  });

  it('should cancel in-flight playback when switching to PDF-only lecture and show PDF badge for locked PDF-only lectures in playlist sidebar', () => {
    component.loadUnitCurriculum('unit_sidebar_pdf');
    const req = httpMock.expectOne('/api/v1/units/unit_sidebar_pdf/curriculum-contents');
    req.flush({
      success: true,
      data: {
        unit: { _id: 'unit_sidebar_pdf', title_ar: 'وحدة ملازم', title_en: 'PDF Unit' },
        isSubscribed: false,
        lectures: [
          {
            _id: 'lec_free_vid',
            order_index: 1,
            lecture_title_ar: 'فيديو مجاني',
            hasVideo: true,
            hasPdf: false,
            video_duration_sec: 300,
            is_free_trial: true,
            isAccessible: true,
            pdf_materials: []
          },
          {
            _id: 'lec_locked_pdf',
            order_index: 2,
            lecture_title_ar: 'ملزمة مدفوعة مقفلة',
            hasVideo: false,
            hasPdf: true,
            video_duration_sec: 0,
            isAccessible: false,
            pdf_materials: []
          }
        ],
        assessments: []
      }
    });

    // Open free video lecture, then immediately switch to locked PDF lecture before playback resolves
    component.selectLecture('lec_free_vid');
    fixture.detectChanges();
    const inFlightReq = httpMock.expectOne('/api/v1/lectures/lec_free_vid/secure-playback');

    component.selectLecture('lec_locked_pdf');
    fixture.detectChanges();
    expect(inFlightReq.cancelled).toBeTrue();
    expect(component.isLectureLocked()).toBeTrue();

    // Playlist sidebar should still render the PDF badge on the locked PDF-only lecture (even with pdf_materials stripped)
    const sidebarText = fixture.nativeElement.textContent || '';
    expect(sidebarText).toMatch(/ملف|PDF/);
  });

  it('should call POST /api/v1/lectures/:id/pdf-complete once when a student loads a PDF lecture and mark it completed', () => {
    spyOn(component.authService, 'isStudent').and.returnValue(true);
    component.workspaceData.set({
      unitId: 'unit_pdf_1',
      titleAr: 'وحدة الملازم',
      titleEn: 'Handouts Unit',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_3',
      term: 'TERM_1',
      isSubscribed: true,
      lectures: [
        {
          _id: 'lec_pdf_only_1',
          order: 1,
          titleAr: 'ملزمة مراجعة',
          titleEn: 'Revision PDF',
          durationMinutes: 0,
          encryptedVideoId: '',
          isPrintAllowed: false,
          hasVideo: false,
          hasPdf: true,
          watchPercentage: 0,
          isCompleted: false,
          hasAssessment: false,
          isAccessible: true,
          pdfMaterials: [{ id: 'pdf_0', title: 'ملزمة 1', fileId: 'pdf_0', isPrintAllowed: false }]
        }
      ],
      assessments: []
    });

    component.onPdfDocumentLoaded('lec_pdf_only_1');
    // Calling twice for the same lecture should be deduplicated
    component.onPdfDocumentLoaded('lec_pdf_only_1');

    const req = httpMock.expectOne('/api/v1/lectures/lec_pdf_only_1/pdf-complete');
    expect(req.request.method).toBe('POST');
    req.flush({
      success: true,
      data: { recorded: true, completedPdfOnlyLecture: true }
    });

    const updated = component.workspaceData().lectures.find((l) => l._id === 'lec_pdf_only_1');
    expect(updated?.isCompleted).toBeTrue();
    expect(updated?.watchPercentage).toBe(100);
  });

  it('should NOT mark a video+PDF lecture completed when backend returns completedPdfOnlyLecture: false, and should NOT cancel prior PDF acknowledgments when switching lectures', () => {
    spyOn(component.authService, 'isStudent').and.returnValue(true);
    component.workspaceData.set({
      unitId: 'unit_pdf_mix',
      titleAr: 'وحدة مختلطة',
      titleEn: 'Mixed Unit',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_3',
      term: 'TERM_1',
      isSubscribed: true,
      lectures: [
        {
          _id: 'lec_vid_pdf',
          order: 1,
          titleAr: 'فيديو + ملزمة',
          titleEn: 'Video + PDF',
          durationMinutes: 20,
          encryptedVideoId: 'vid_1',
          isPrintAllowed: false,
          hasVideo: true,
          hasPdf: true,
          watchPercentage: 15,
          isCompleted: false,
          hasAssessment: false,
          isAccessible: true,
          pdfMaterials: [{ id: 'pdf_0', title: 'ملزمة 1', fileId: 'pdf_0', isPrintAllowed: false }]
        },
        {
          _id: 'lec_pdf_2',
          order: 2,
          titleAr: 'ملزمة ثانية',
          titleEn: 'Second PDF',
          durationMinutes: 0,
          encryptedVideoId: '',
          isPrintAllowed: false,
          hasVideo: false,
          hasPdf: true,
          watchPercentage: 0,
          isCompleted: false,
          hasAssessment: false,
          isAccessible: true,
          pdfMaterials: [{ id: 'pdf_0', title: 'ملزمة 2', fileId: 'pdf_0', isPrintAllowed: false }]
        }
      ],
      assessments: []
    });

    component.onPdfDocumentLoaded('lec_vid_pdf');
    component.onPdfDocumentLoaded('lec_pdf_2');

    const req1 = httpMock.expectOne('/api/v1/lectures/lec_vid_pdf/pdf-complete');
    const req2 = httpMock.expectOne('/api/v1/lectures/lec_pdf_2/pdf-complete');
    expect(req1.cancelled).toBeFalse();
    expect(req2.cancelled).toBeFalse();

    req1.flush({ success: true, data: { recorded: true, completedPdfOnlyLecture: false } });
    req2.flush({ success: true, data: { recorded: true, completedPdfOnlyLecture: true } });

    const videoPdfLec = component.workspaceData().lectures.find((l) => l._id === 'lec_vid_pdf');
    const pdfOnlyLec = component.workspaceData().lectures.find((l) => l._id === 'lec_pdf_2');
    expect(videoPdfLec?.isCompleted).toBeFalse();
    expect(videoPdfLec?.watchPercentage).toBe(15);
    expect(pdfOnlyLec?.isCompleted).toBeTrue();
    expect(pdfOnlyLec?.watchPercentage).toBe(100);
  });

  it('should NOT call POST /api/v1/lectures/:id/pdf-complete for non-student sessions', () => {
    spyOn(component.authService, 'isStudent').and.returnValue(false);
    component.onPdfDocumentLoaded('lec_pdf_only_2');
    httpMock.expectNone('/api/v1/lectures/lec_pdf_only_2/pdf-complete');
  });

  it('locks under-video quiz CTA when UPCOMING and auto-unlocks on focus/visibility resume once availableFrom passes', () => {
    const nowMs = Date.now();
    const soonOpenIso = new Date(nowMs + 5 * 60_000).toISOString();
    const laterCloseIso = new Date(nowMs + 60 * 60_000).toISOString();

    component.workspaceData.set({
      unitId: 'unit_sched_sim',
      titleAr: 'وحدة محاكاة الجدولة',
      titleEn: 'Scheduling Sim Unit',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_3',
      term: 'TERM_1',
      lectures: [
        {
          _id: 'lec_sched_1',
          order: 1,
          titleAr: 'الدرس الأول',
          titleEn: 'Lesson 1',
          durationMinutes: 15,
          encryptedVideoId: 'vid_sched_1',
          isPrintAllowed: false,
          hasVideo: true,
          hasPdf: false,
          watchPercentage: 0,
          isCompleted: false,
          hasAssessment: true,
          assessmentId: 'asm_lec_sched_1',
          isAccessible: true,
          pdfMaterials: []
        }
      ],
      assessments: [
        {
          _id: 'asm_lec_sched_1',
          lectureId: 'lec_sched_1',
          titleAr: 'كويز الدرس المجدول',
          titleEn: 'Scheduled Lesson Quiz',
          assessmentType: 'QUIZ',
          timeLimitMinutes: 20,
          totalPoints: 10,
          maxAttempts: 1,
          availableFrom: soonOpenIso,
          availableUntil: laterCloseIso,
          studentAttemptStatus: {
            completedAttemptsCount: 0,
            inProgressSubmissionId: null,
            latestSubmissionId: null,
            resultVisibility: null,
            finalTotalScore: null,
            timeWindowState: 'UPCOMING'
          }
        }
      ]
    });
    component.selectedLectureId.set('lec_sched_1');
    component.isLoading.set(false);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('[data-testid="assessment-cta-upcoming"]')).toBeTruthy();

    // Simulate exam opening 10 minutes later when student returns to mobile browser tab (focus event)
    spyOn(Date, 'now').and.returnValue(nowMs + 10 * 60_000);
    window.dispatchEvent(new Event('focus'));
    fixture.detectChanges();

    expect(component.workspaceData().assessments[0]?.studentAttemptStatus?.timeWindowState).toBe('OPEN');
    expect(host.querySelector('[data-testid="assessment-cta-upcoming"]')).toBeNull();
  });
});
