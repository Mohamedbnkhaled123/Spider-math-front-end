import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AssessmentStudioComponent } from './assessment-studio.component';
import { HttpClient } from '@angular/common/http';
import { of, throwError, TimeoutError } from 'rxjs';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AssessmentItem } from './assessment-studio.models';
import { AssessmentStudioService } from './services/assessment-studio.service';
import { AssessmentDraftService } from '../../../core/offline-db/assessment-draft.service';
import { AssessmentDraft } from '../../../core/offline-db/assessment-draft.models';
import { AiExtractionSessionService } from '../../../core/offline-db/ai-extraction-session.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';

describe('AssessmentStudioComponent', () => {
  let component: AssessmentStudioComponent;
  let fixture: ComponentFixture<AssessmentStudioComponent>;

  const mockHttpClient = {
    get: jasmine.createSpy('get').and.callFake((url: string) => {
      if (url.includes('/api/v1/public/active-grades')) {
        return of({
          success: true,
          data: {
            activeGrades: ['SEC_3', 'SEC_2'],
            curriculaTracks: [
              {
                code: 'EGYPTIAN',
                nameAr: 'المنهج المصري',
                grades: [{ code: 'SEC_3', titleAr: 'الصف الثالث الثانوي' }]
              }
            ]
          }
        });
      }
      return of({ success: true, data: [] });
    }),
    post: jasmine.createSpy('post').and.returnValue(of({ success: true, data: {} })),
    put: jasmine.createSpy('put').and.returnValue(of({ success: true, data: {} })),
    patch: jasmine.createSpy('patch').and.returnValue(of({ success: true, data: {} })),
    delete: jasmine.createSpy('delete').and.returnValue(of({ success: true, data: {} }))
  };

  const mockLangService = {
    isArabic: () => true,
    isRtl: () => true,
    isEnglish: () => false,
    currentLang: () => 'ar'
  };

  const sampleAssessment: AssessmentItem = {
    id: 'asm_123',
    titleAr: 'امتحان تفاضل وتكامل',
    titleEn: 'Calculus Exam',
    curriculum: 'EGYPTIAN',
    gradeLevel: 'SEC_3',
    term: 'TERM_1',
    calculatorType: 'NONE',
    durationMinutes: 60,
    passPercentage: 50,
    maxAttempts: 1,
    totalPoints: 10,
    isPublished: true,
    isPlacementTest: false,
    submissionsCount: 0,
    questions: [
      {
        id: 'q_1',
        order: 1,
        type: 'MCQ',
        textAr: 'أوجد نهاية د(س) عندما س تقترب من 0',
        options: ['1', '2', '0', 'غير موجودة'],
        correctOptionIndex: 0,
        points: 5
      },
      {
        id: 'q_2',
        order: 2,
        type: 'MCQ',
        textAr: 'اشتقاق س^2 هو',
        options: ['2س', 'س', '2', '0'],
        correctOptionIndex: 0,
        points: 5
      }
    ]
  };

  beforeEach(async () => {
    mockHttpClient.patch.calls.reset();
    mockHttpClient.patch.and.returnValue(of({ success: true, data: sampleAssessment }));
    mockHttpClient.post.calls.reset();
    mockHttpClient.post.and.returnValue(of({ success: true, data: {} }));
    mockHttpClient.delete.calls.reset();
    mockHttpClient.delete.and.returnValue(of({ success: true, data: {} }));

    await TestBed.configureTestingModule({
      imports: [AssessmentStudioComponent],
      providers: [
        { provide: HttpClient, useValue: mockHttpClient },
        { provide: LangService, useValue: mockLangService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AssessmentStudioComponent);
    component = fixture.componentInstance;
    await component.draftService.clearAllDrafts();
    fixture.detectChanges();
  });

  it('should create the assessment studio component', () => {
    expect(component).toBeTruthy();
  });

  describe('Question safe editor and live preview', () => {
    beforeEach(() => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      fixture.detectChanges();
    });

    it('should open editor and reset question form', () => {
      expect(component.isEditorOpen()).toBeTrue();
      expect(component.editorActiveTab()).toBe('QUESTIONS');
      expect(component.editingQuestionId()).toBeNull();
      expect(component.newQuestionTextAr()).toBe('');
      expect(component.newQuestionOptions()).toEqual(['', '', '', '']);
    });

    it('should render visual KaTeX math in ONE single editor box with zero raw LaTeX and zero live preview duplication', () => {
      component.newQuestionTextAr.set('$$\\frac{\\sqrt{x^2 + 1}}{2x - 5} = 10$$');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const surface = hostEl.querySelector('.question-input-wrapper [data-testid="visual-math-editor"]') as HTMLElement;
      expect(surface).toBeTruthy();
      expect(surface.querySelector('.katex')).toBeTruthy();
      expect(hostEl.textContent).not.toContain('معاينة حية');
      expect(surface.textContent).not.toContain('\\frac');
      expect(surface.textContent).not.toContain('$$');
    });

    it('should update newQuestionTextAr when typing into the single visual math editor box', async () => {
      const surface = fixture.nativeElement.querySelector('.question-input-wrapper [data-testid="visual-math-editor"]') as HTMLElement;
      expect(surface).toBeTruthy();
      surface.textContent = 'اختبار نص المسألة س + 1 = 0';
      surface.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(component.newQuestionTextAr()).toBe('اختبار نص المسألة س + 1 = 0');
      expect(fixture.nativeElement.textContent).not.toContain('معاينة حية');
    });

    it('should add a new MCQ question to the assessment', () => {
      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('ما هو تفاضل جتا(س)؟');
      component.newQuestionOptions.set(['-جا(س)', 'جا(س)', 'ظا(س)', 'صفر']);
      component.newQuestionCorrectIndex.set(0);
      component.newQuestionPoints.set(10);

      component.saveQuestion();

      const questions = component.activeAssessment()?.questions || [];
      expect(questions.length).toBe(3);
      expect(questions[2].textAr).toBe('ما هو تفاضل جتا(س)؟');
      expect(questions[2].points).toBe(10);
      expect(component.activeAssessment()?.totalPoints).toBe(20);
      expect(component.editingQuestionId()).toBeNull();
      expect(component.newQuestionTextAr()).toBe('');
    });

    it('should preserve newly added question when closing and reopening the exam editor and auto-persist to backend', () => {
      component.assessmentsList.set([sampleAssessment]);
      component.openEditor(component.assessmentsList()[0], 'QUESTIONS');
      mockHttpClient.patch.calls.reset();

      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('سؤال محفوظ بعد الإغلاق وإعادة الفتح');
      component.newQuestionOptions.set(['أ', 'ب', 'ج', 'د']);
      component.newQuestionCorrectIndex.set(1);
      component.newQuestionPoints.set(5);

      component.saveQuestion();

      expect(mockHttpClient.patch).toHaveBeenCalled();
      expect(component.assessmentsList()[0].questions.length).toBe(3);

      // Teacher closes the exam modal without clicking the bottom Save button
      component.closeEditor();
      expect(component.isEditorOpen()).toBeFalse();

      // Teacher reopens the exam from the list
      component.openEditor(component.assessmentsList()[0], 'QUESTIONS');
      const reopenedQuestions = component.activeAssessment()?.questions || [];
      expect(reopenedQuestions.length).toBe(3);
      expect(reopenedQuestions[2].textAr).toBe('سؤال محفوظ بعد الإغلاق وإعادة الفتح');
    });

    it('should enter edit mode when editQuestion is invoked', () => {
      const qToEdit = sampleAssessment.questions[0];
      component.editQuestion(qToEdit);
      fixture.detectChanges();

      expect(component.editingQuestionId()).toBe('q_1');
      expect(component.newQuestionTextAr()).toBe(qToEdit.textAr);
      expect(component.newQuestionOptions()).toEqual(qToEdit.options);
      expect(component.newQuestionCorrectIndex()).toBe(qToEdit.correctOptionIndex);
      expect(component.newQuestionPoints()).toBe(qToEdit.points);

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.textContent).toContain('تعديل السؤال الحالي بالامتحان');
      expect(hostEl.textContent).toContain('حفظ تعديلات السؤال');
    });

    it('should save updated question in place without duplicating', () => {
      const qToEdit = sampleAssessment.questions[0];
      component.editQuestion(qToEdit);

      component.newQuestionTextAr.set('نص السؤال المعدل مع الرموز $x^2 + 1$');
      component.newQuestionOptions.set(['خيار 1', 'خيار 2', 'خيار 3', 'خيار 4']);
      component.newQuestionCorrectIndex.set(2);
      component.newQuestionPoints.set(8);

      component.saveQuestion();

      const questions = component.activeAssessment()?.questions || [];
      expect(questions.length).toBe(2); // Still 2 questions, no duplicates!
      expect(questions[0].id).toBe('q_1');
      expect(questions[0].textAr).toBe('نص السؤال المعدل مع الرموز $x^2 + 1$');
      expect(questions[0].correctOptionIndex).toBe(2);
      expect(questions[0].points).toBe(8);
      expect(component.activeAssessment()?.totalPoints).toBe(13); // 8 + 5
      expect(component.editingQuestionId()).toBeNull();
    });

    it('should cancel question edit and restore form to blank state', () => {
      const qToEdit = sampleAssessment.questions[0];
      component.editQuestion(qToEdit);
      expect(component.editingQuestionId()).toBe('q_1');

      component.cancelQuestionEdit();

      expect(component.editingQuestionId()).toBeNull();
      expect(component.newQuestionTextAr()).toBe('');
      expect(component.newQuestionOptions()).toEqual(['', '', '', '']);
      // Original questions unchanged
      expect(component.activeAssessment()?.questions[0].textAr).toBe(qToEdit.textAr);
    });

    it('should reset question form if currently edited question is deleted', () => {
      const qToEdit = sampleAssessment.questions[0];
      component.editQuestion(qToEdit);
      expect(component.editingQuestionId()).toBe('q_1');

      // deleteQuestion opens confirm dialog and calls callback
      spyOn(component, 'openConfirm').and.callFake((title, msg, onConfirm) => {
        onConfirm();
      });

      component.deleteQuestion(1);

      expect(component.editingQuestionId()).toBeNull();
      expect(component.newQuestionTextAr()).toBe('');
      expect(component.activeAssessment()?.questions.length).toBe(1);
    });

    it('should reject MCQ question with empty options', () => {
      let emittedToast: any = null;
      component.toastTriggered.subscribe((t) => (emittedToast = t));

      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('سؤال ناقص خيارات');
      component.newQuestionOptions.set(['خيار 1', '', 'خيار 3', 'خيار 4']);

      component.saveQuestion();

      expect(emittedToast?.type).toBe('error');
      expect(component.activeAssessment()?.questions.length).toBe(2); // not added
    });

    it('should reject MCQ question with duplicate options', () => {
      let emittedToast: any = null;
      component.toastTriggered.subscribe((t) => (emittedToast = t));

      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('سؤال بخيارات مكررة');
      component.newQuestionOptions.set(['خيار 1', 'خيار 1', 'خيار 3', 'خيار 4']);

      component.saveQuestion();

      expect(emittedToast?.type).toBe('error');
      expect(component.activeAssessment()?.questions.length).toBe(2); // not added
    });

    it('should render visual KaTeX inside option editor without separate preview label', () => {
      component.updateOption(0, '\\sqrt{16} = 4');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const optSurface = hostEl.querySelector('[data-opt-index="0"]');
      expect(optSurface).toBeTruthy();
      expect(hostEl.textContent).not.toContain('معاينة فورية:');
    });

    it('should trigger autoRegradeWarning when editing question in assessment with existing submissions', () => {
      component.activeAssessment.set({
        ...sampleAssessment,
        submissionsCount: 5
      });
      expect(component.autoRegradeWarning()).toBeFalse();

      const qToEdit = sampleAssessment.questions[0];
      component.editQuestion(qToEdit);
      component.newQuestionPoints.set(20);
      component.saveQuestion();

      expect(component.autoRegradeWarning()).toBeTrue();
    });

    it('should edit essay question properly without requiring options', () => {
      const essayAsm: AssessmentItem = {
        ...sampleAssessment,
        questions: [
          {
            id: 'q_essay_1',
            order: 1,
            type: 'ESSAY',
            textAr: 'ارسم منحنى الدالة د(س) = س^3',
            options: [],
            correctOptionIndex: -1,
            points: 10
          }
        ]
      };
      component.openEditor(essayAsm, 'QUESTIONS');

      component.editQuestion(essayAsm.questions[0]);
      expect(component.newQuestionType()).toBe('ESSAY');
      expect(component.newQuestionTextAr()).toBe('ارسم منحنى الدالة د(س) = س^3');

      component.newQuestionTextAr.set('ارسم منحنى الدالة د(س) = س^3 ومحدداتها');
      component.saveQuestion();

      const questions = component.activeAssessment()?.questions || [];
      expect(questions.length).toBe(1);
      expect(questions[0].textAr).toBe('ارسم منحنى الدالة د(س) = س^3 ومحدداتها');
      expect(questions[0].type).toBe('ESSAY');
    });

    it('should normalize ESSAY_PHOTO type to ESSAY when editQuestion is called', () => {
      const essayPhotoQ = {
        id: 'q_photo_1',
        order: 1,
        type: 'ESSAY_PHOTO' as any,
        textAr: 'مسألة مقالية مصورة',
        options: [],
        correctOptionIndex: -1,
        points: 10
      };
      component.editQuestion(essayPhotoQ);
      expect(component.newQuestionType()).toBe('ESSAY');
    });

    it('should handle rapid switching between editing multiple questions', () => {
      component.editQuestion(sampleAssessment.questions[0]);
      expect(component.editingQuestionId()).toBe('q_1');
      expect(component.newQuestionTextAr()).toBe(sampleAssessment.questions[0].textAr);

      // Switch to question 2 without saving
      component.editQuestion(sampleAssessment.questions[1]);
      expect(component.editingQuestionId()).toBe('q_2');
      expect(component.newQuestionTextAr()).toBe(sampleAssessment.questions[1].textAr);

      // Question 1 in activeAssessment remains unmodified
      const q1 = component.activeAssessment()?.questions[0];
      expect(q1?.textAr).toBe(sampleAssessment.questions[0].textAr);
    });

    it('should clamp points to valid range [1, 50] on edit and save', () => {
      component.editQuestion(sampleAssessment.questions[0]);
      component.newQuestionPoints.set(999);
      component.saveQuestion();

      let q1 = component.activeAssessment()?.questions[0];
      expect(q1?.points).toBe(50);

      component.editQuestion(sampleAssessment.questions[0]);
      component.newQuestionPoints.set(-5);
      component.saveQuestion();

      q1 = component.activeAssessment()?.questions[0];
      expect(q1?.points).toBe(1);
    });

    it('should handle question image preview and removal in edit mode', () => {
      const qWithImage = {
        ...sampleAssessment.questions[0],
        questionImageUrl: 'https://cdn.example.com/question.webp'
      };
      component.editQuestion(qWithImage);
      expect(component.newQuestionImageUrl()).toBe('https://cdn.example.com/question.webp');

      fixture.detectChanges();
      const hostEl: HTMLElement = fixture.nativeElement;
      const img = hostEl.querySelector('img[alt="صورة المسألة المرفقة"]') as HTMLImageElement;
      expect(img).toBeTruthy();
      expect(img.src).toContain('question.webp');

      // Clear image
      component.newQuestionImageUrl.set(null);
      component.saveQuestion();

      const q1 = component.activeAssessment()?.questions[0];
      expect(q1?.questionImageUrl).toBeNull();
    });

    it('should open AI extraction modal when openAiExtractionModal is invoked', () => {
      expect(component.isAiExtractionModalOpen()).toBe(false);
      component.openAiExtractionModal();
      expect(component.isAiExtractionModalOpen()).toBe(true);
    });

    it('should bulk insert AI-extracted questions with sequential orders and update totalPoints', () => {
      component.openEditor(sampleAssessment);
      const initialCount = component.activeAssessment()!.questions.length;

      const aiQuestions: any[] = [
        {
          id: 'q_ai_1',
          order: 0,
          type: 'MCQ',
          textAr: 'سؤال ذكاء اصطناعي 1 $x^2$',
          options: ['أ', 'ب', 'ج', 'د'],
          correctOptionIndex: 1,
          points: 3
        },
        {
          id: 'q_ai_2',
          order: 0,
          type: 'ESSAY',
          textAr: 'سؤال مقالي ذكاء اصطناعي',
          options: [],
          correctOptionIndex: 0,
          points: 5
        }
      ];

      component.onQuestionsExtracted(aiQuestions);

      const updatedAsm = component.activeAssessment()!;
      expect(updatedAsm.questions.length).toBe(initialCount + 2);
      expect(updatedAsm.questions[initialCount].order).toBe(initialCount + 1);
      expect(updatedAsm.questions[initialCount].textAr).toBe('سؤال ذكاء اصطناعي 1 $x^2$');
      expect(updatedAsm.questions[initialCount + 1].order).toBe(initialCount + 2);
      expect(updatedAsm.totalPoints).toBe(sampleAssessment.totalPoints + 3 + 5);
    });

    it('should cache file session and enable manual slicer for existing question', () => {
      component.openEditor(sampleAssessment);

      const mockSession: any = {
        fileName: 'exam_2026.pdf',
        fileType: 'pdf',
        file: null,
        pageNumber: 3,
        canvas: document.createElement('canvas'),
        dataUrl: 'data:image/webp;base64,mockCanvas'
      };

      component.onFileSessionCached(mockSession);
      expect(component.cachedFileSession()).toBe(mockSession);

      const targetQ = component.activeAssessment()!.questions[0];
      component.openManualSlicerForExistingQuestion(targetQ);

      expect(component.isManualSlicerOpen()).toBe(true);
      expect(component.activeQuestionForSlicing()).toBe(targetQ);

      component.onManualSliceSaved({
        imageUrl: 'https://cloudinary.com/cropped_q1.webp',
        blob: new Blob(['cropped']),
        dataUrl: 'data:image/webp;base64,cropped',
        sizeKb: 45,
        width: 300,
        height: 200
      });

      expect(targetQ.questionImageUrl).toBe('https://cloudinary.com/cropped_q1.webp');
      expect(component.isManualSlicerOpen()).toBe(false);
      expect(component.activeQuestionForSlicing()).toBeNull();
    });

    it('should open manual slicer for composer when manual slicing is requested from extraction modal', () => {
      component.openEditor(sampleAssessment);

      const mockSession: any = {
        fileName: 'exam_page2.pdf',
        fileType: 'pdf',
        file: null,
        pageNumber: 2,
        canvas: document.createElement('canvas'),
        dataUrl: 'data:image/webp;base64,mockPage2'
      };

      component.onManualSlicingRequestedFromExtraction(mockSession);
      expect(component.cachedFileSession()).toBe(mockSession);
      expect(component.isManualSlicerOpen()).toBe(true);
      expect(component.activeQuestionForSlicing()).toBeNull();
    });

    it('should suppress footer on init and restore on destroy', () => {
      const uiLayout = (component as any).uiLayoutService;
      expect(uiLayout.isFooterSuppressed()).toBe(true);

      component.ngOnDestroy();
      expect(uiLayout.isFooterSuppressed()).toBe(false);
    });
  });

  describe('Teacher Assessment Auto-Save in Dexie & 1-Click Restoration (Milestone 2 - R2 & R4)', () => {
    const mockDraft: AssessmentDraft = {
      draftId: 'asm_draft_test',
      assessmentId: 'asm_123',
      draftType: 'EDIT',
      titleAr: 'مسودة اختبار تفاضل مستعادة',
      titleEn: 'Restored Calculus Draft',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'SEC_3',
      term: 'TERM_1',
      calculatorType: 'DESMOS',
      referenceSheetUrl: null,
      durationMinutes: 50,
      passPercentage: 65,
      maxAttempts: 2,
      isScheduled: false,
      isPlacementTest: false,
      requiresTeacherReview: false,
      totalPoints: 15,
      questions: [
        {
          id: 'q_draft_1',
          order: 1,
          type: 'MCQ',
          textAr: 'أوجد مشتقة $f(x) = \\sin(x)$',
          options: ['$\\cos(x)$', '$-\\cos(x)$', '$\\tan(x)$', '$1$'],
          correctOptionIndex: 0,
          points: 5
        }
      ],
      composerSnapshot: {
        editingQuestionId: null,
        type: 'MCQ',
        textAr: 'مسألة قيد الكتابة أثناء الحفظ التلقائي',
        imageUrl: null,
        options: ['أ', 'ب', 'ج', 'د'],
        correctIndex: 2,
        points: 5,
        youtubeUrl: ''
      },
      createdAt: 1700000000000,
      updatedAt: 1700000050000
    };

    it('should check for pending drafts on ngOnInit and set pendingDraft signal', async () => {
      spyOn(component.draftService, 'getLatestDraft').and.returnValue(Promise.resolve(mockDraft));

      await component.checkForPendingDrafts();

      expect(component.pendingDraft()).toEqual(mockDraft);
    });

    it('should render the restorable draft banner with 1-click restore and discard buttons', () => {
      component.pendingDraft.set(mockDraft);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const banner = hostEl.querySelector('[data-testid="draft-restore-banner"]');
      expect(banner).toBeTruthy();
      expect(banner?.textContent).toContain('مسودة اختبار تفاضل مستعادة');
      expect(banner?.textContent).toContain('استعادة المسودة بنقرة واحدة');
      expect(banner?.textContent).toContain('تجاهل المسودة');

      const restoreBtn = hostEl.querySelector('[data-testid="restore-draft-btn"]');
      const discardBtn = hostEl.querySelector('[data-testid="discard-draft-btn"]');
      expect(restoreBtn).toBeTruthy();
      expect(discardBtn).toBeTruthy();
    });

    it('should restore draft questions, options, settings, and composer state in 1 click and open editor in QUESTIONS tab', () => {
      component.pendingDraft.set(mockDraft);
      fixture.detectChanges();

      let toastEmitted: any = null;
      component.toastTriggered.subscribe((t) => (toastEmitted = t));

      component.restoreDraft(mockDraft);

      // Verify activeAssessment is restored
      const asm = component.activeAssessment();
      expect(asm).toBeTruthy();
      expect(asm?.titleAr).toBe('مسودة اختبار تفاضل مستعادة');
      expect(asm?.durationMinutes).toBe(50);
      expect(asm?.questions.length).toBe(1);
      expect(asm?.questions[0].textAr).toBe('أوجد مشتقة $f(x) = \\sin(x)$');

      // Verify composer snapshot is restored
      expect(component.newQuestionTextAr()).toBe('مسألة قيد الكتابة أثناء الحفظ التلقائي');
      expect(component.newQuestionOptions()).toEqual(['أ', 'ب', 'ج', 'د']);
      expect(component.newQuestionCorrectIndex()).toBe(2);

      // Verify editor is opened to QUESTIONS tab
      expect(component.isEditorOpen()).toBeTrue();
      expect(component.editorActiveTab()).toBe('QUESTIONS');

      // Verify banner is dismissed
      expect(component.pendingDraft()).toBeNull();
      expect(toastEmitted?.type).toBe('success');
    });

    it('should discard draft, delete it from Dexie via draftService.deleteDraft, and dismiss banner', async () => {
      component.pendingDraft.set(mockDraft);
      spyOn(component.draftService, 'deleteDraft').and.returnValue(Promise.resolve());

      let toastEmitted: any = null;
      component.toastTriggered.subscribe((t) => (toastEmitted = t));

      await component.discardDraft(mockDraft.draftId);

      expect(component.draftService.deleteDraft).toHaveBeenCalledWith(mockDraft.draftId);
      expect(component.pendingDraft()).toBeNull();
      expect(toastEmitted?.type).toBe('warning');
    });

    it('should trigger debounced draft auto-save when typing into question text or options', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      fixture.detectChanges();
      spyOn(component, 'triggerDraftAutoSave');

      const surface = fixture.nativeElement.querySelector('.question-input-wrapper [data-testid="visual-math-editor"]') as HTMLElement;
      expect(surface).toBeTruthy();
      surface.textContent = 'تعديل نص السؤال التلقائي';
      surface.dispatchEvent(new Event('input', { bubbles: true }));

      expect(component.triggerDraftAutoSave).toHaveBeenCalledWith(false);

      const optionSurface = fixture.nativeElement.querySelector('[data-opt-index="0"]') as HTMLElement;
      if (optionSurface) {
        optionSurface.textContent = 'خيار جديد';
        optionSurface.dispatchEvent(new Event('input', { bubbles: true }));
        expect(component.triggerDraftAutoSave).toHaveBeenCalledWith(false);
      }
    });

    it('should trigger immediate draft auto-save when adding, updating, or deleting questions', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      spyOn(component, 'triggerDraftAutoSave');

      // Test addQuestion
      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('سؤال جديد للاختبار');
      component.newQuestionOptions.set(['1', '2', '3', '4']);
      component.saveQuestion();
      expect(component.triggerDraftAutoSave).toHaveBeenCalledWith(true);

      // Test deleteQuestion
      spyOn(component, 'openConfirm').and.callFake((title, msg, onConfirm) => onConfirm());
      component.deleteQuestion(1);
      expect(component.triggerDraftAutoSave).toHaveBeenCalledWith(true);
    });

    it('should completely delete draft from Dexie upon successful saveAssessmentEditor', async () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      spyOn(component.draftService, 'deleteDraft').and.returnValue(Promise.resolve());
      component.pendingDraft.set(mockDraft);

      component.saveAssessmentEditor();
      await Promise.resolve();

      expect(mockHttpClient.patch).toHaveBeenCalled();
      expect(component.draftService.deleteDraft).toHaveBeenCalledWith(sampleAssessment.id);
      expect(component.pendingDraft()).toBeNull();
    });

    it('should trigger immediate auto-save on window:beforeunload if editor is open', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      spyOn(component, 'triggerDraftAutoSave');

      component.onBeforeUnload();

      expect(component.triggerDraftAutoSave).toHaveBeenCalledWith(true);
    });

    it('should strictly comply with R4: zero Unicode emojis across all draft messages, badges, and templates', () => {
      component.pendingDraft.set(mockDraft);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const htmlText = hostEl.innerHTML;

      // Unicode Emoji regex range
      const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
      const hasEmoji = emojiRegex.test(htmlText);
      expect(hasEmoji).toBeFalse();

      // Verify standard SVG <app-icon> components are used
      const banner = hostEl.querySelector('[data-testid="draft-restore-banner"]');
      const icons = banner?.querySelectorAll('app-icon');
      expect(icons?.length).toBeGreaterThanOrEqual(3); // clock, rotate-ccw, trash
    });
  });

  describe('Assessment Preview Removal (Unified in Curriculum Studio)', () => {
    it('should not render standalone preview buttons on assessment cards or inside the editor drawer', () => {
      component.assessmentsList.set([sampleAssessment]);
      component.selectedCurriculum.set(sampleAssessment.curriculum);
      component.selectedGrade.set(sampleAssessment.gradeLevel);
      component.selectedTerm.set(sampleAssessment.term);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.querySelector('[data-testid="card-preview-btn"]')).toBeNull();

      component.openEditor(sampleAssessment, 'QUESTIONS');
      fixture.detectChanges();
      expect(hostEl.querySelector('[data-testid="drawer-preview-btn"]')).toBeNull();
    });
  });

  describe('Assessment Save & Question Composer Fixes', () => {
    it('should automatically commit unsaved composer question with uploaded image when saveAssessmentEditor is triggered', async () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      expect(component.activeAssessment()?.questions.length).toBe(2);

      // Simulate teacher uploading question image and filling choices in composer without clicking Add Question
      component.newQuestionType.set('MCQ');
      component.newQuestionImageUrl.set('https://storage.googleapis.com/spider-math-bucket/questions/uploaded_crop.webp');
      component.newQuestionOptions.set(['خيار 1', 'خيار 2', 'خيار 3', 'خيار 4']);
      component.newQuestionCorrectIndex.set(1);
      component.newQuestionPoints.set(5);

      mockHttpClient.patch.calls.reset();
      component.saveAssessmentEditor();
      await Promise.resolve();

      expect(mockHttpClient.patch).toHaveBeenCalled();
      const patchArgs = mockHttpClient.patch.calls.mostRecent().args;
      const patchUrl = patchArgs[0];
      const patchPayload = patchArgs[1];

      expect(patchUrl).toBe(`/api/v1/admin/assessments/${sampleAssessment.id}`);
      expect(patchPayload.questions.length).toBe(3);

      const addedQ = patchPayload.questions[2];
      expect(addedQ.question_image_url).toBe('https://storage.googleapis.com/spider-math-bucket/questions/uploaded_crop.webp');
      expect(addedQ.options).toEqual(['خيار 1', 'خيار 2', 'خيار 3', 'خيار 4']);
      expect(addedQ.correct_option_index).toBe(1);
      expect(addedQ.points).toBe(5);
      expect(component.isSaving()).toBeFalse();
    });

    it('should update existing question if editingQuestionId is active when saveAssessmentEditor is clicked', async () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      const targetQ = sampleAssessment.questions[0];
      component.editQuestion(targetQ);

      // Modify question text and options in composer
      component.newQuestionTextAr.set('تعديل نص السؤال رقم 1');
      component.newQuestionOptions.set(['10', '20', '30', '40']);
      component.newQuestionCorrectIndex.set(2);

      mockHttpClient.patch.calls.reset();
      component.saveAssessmentEditor();
      await Promise.resolve();

      expect(mockHttpClient.patch).toHaveBeenCalled();
      const patchPayload = mockHttpClient.patch.calls.mostRecent().args[1];
      const editedQ = patchPayload.questions.find((q: any) => q.order === targetQ.order);

      expect(editedQ.question_text).toBe('تعديل نص السؤال رقم 1');
      expect(editedQ.options).toEqual(['10', '20', '30', '40']);
      expect(editedQ.correct_option_index).toBe(2);
      expect(component.isSaving()).toBeFalse();
    });

    it('should abort save and never set isSaving to true if composer validation fails', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');

      // Invalid composer state: empty options for MCQ
      component.newQuestionTextAr.set('سؤال بدون خيارات صحيحة');
      component.newQuestionOptions.set(['', '', '', '']);

      mockHttpClient.patch.calls.reset();
      component.saveAssessmentEditor();

      expect(mockHttpClient.patch).not.toHaveBeenCalled();
      expect(component.isSaving()).toBeFalse();
    });

    it('should reliably reset isSaving to false and show error message if HTTP patch fails', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');

      mockHttpClient.patch.and.returnValue(
        throwError(() => ({
          error: { message: 'فشل حفظ الامتحان في الخادم' }
        }))
      );

      component.saveAssessmentEditor();

      expect(component.isSaving()).toBeFalse();
      expect(component.editorErrorMessage()).toBe('فشل حفظ الامتحان في الخادم');
    });

    it('should reset isSaving to false on request timeout error', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');

      const timeoutErr = new TimeoutError();
      mockHttpClient.patch.and.returnValue(throwError(() => timeoutErr));

      component.saveAssessmentEditor();

      expect(component.isSaving()).toBeFalse();
      expect(component.editorErrorMessage()).toContain('انتهت مهلة حفظ الامتحان');
    });

    it('should reliably reset isSaving to false even if draftService.deleteDraft throws', async () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      mockHttpClient.patch.and.returnValue(of({ success: true, data: sampleAssessment }));
      spyOn(component.draftService, 'deleteDraft').and.returnValue(Promise.reject(new Error('IndexedDB failure')));

      component.saveAssessmentEditor();
      await Promise.resolve();

      expect(component.isSaving()).toBeFalse();
      expect(component.isEditorOpen()).toBeFalse();
    });

    it('should upload question image via onQuestionImageUploaded, auto-commit it, and save assessment cleanly', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      expect(component.activeAssessment()?.questions.length).toBe(2);

      // Teacher uploads an image using the uploader callback
      const uploadedUrl = 'https://storage.googleapis.com/spider-math-bucket/questions/geometry_crop_verified.webp';
      component.onQuestionImageUploaded(uploadedUrl);
      expect(component.newQuestionImageUrl()).toBe(uploadedUrl);

      // Fill options for MCQ without text (visual math problem)
      component.newQuestionType.set('MCQ');
      component.newQuestionOptions.set(['12 سم', '24 سم', '36 سم', '48 سم']);
      component.newQuestionCorrectIndex.set(2);
      component.newQuestionPoints.set(10);

      let toastEmitted: any = null;
      component.toastTriggered.subscribe((t) => (toastEmitted = t));

      mockHttpClient.patch.calls.reset();
      component.saveAssessmentEditor();

      expect(mockHttpClient.patch).toHaveBeenCalled();
      const patchPayload = mockHttpClient.patch.calls.mostRecent().args[1];
      expect(patchPayload.questions.length).toBe(3);

      const uploadedQ = patchPayload.questions[2];
      expect(uploadedQ.question_image_url).toBe(uploadedUrl);
      expect(uploadedQ.question_text).toBe('مسألة رياضية مصورة');
      expect(uploadedQ.options).toEqual(['12 سم', '24 سم', '36 سم', '48 سم']);
      expect(uploadedQ.correct_option_index).toBe(2);
      expect(uploadedQ.points).toBe(10);

      expect(component.isSaving()).toBeFalse();
      expect(component.isEditorOpen()).toBeFalse();
      expect(toastEmitted?.type).toBe('success');
    });

    it('should shield against rapid double clicks by ignoring saveAssessmentEditor when isSaving is already true', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      component.isSaving.set(true);

      mockHttpClient.patch.calls.reset();
      component.saveAssessmentEditor();

      expect(mockHttpClient.patch).not.toHaveBeenCalled();
    });

    it('should wait for in-flight background autoPersistSub instead of unsubscribing before explicit saveAssessmentEditor', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');

      const mockSub = jasmine.createSpyObj('Subscription', ['unsubscribe'], { closed: false });
      (component as any).autoPersistSub = mockSub;

      mockHttpClient.patch.calls.reset();
      component.saveAssessmentEditor();

      expect(mockSub.unsubscribe).not.toHaveBeenCalled();
      expect(mockHttpClient.patch).not.toHaveBeenCalled();
      expect(component.isSaving()).toBeTrue();
    });

    it('should NOT send a blind PATCH when closing the editor without making any changes', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      mockHttpClient.patch.calls.reset();

      component.closeEditor();

      expect(mockHttpClient.patch).not.toHaveBeenCalled();
    });

    it('should ignore stale local drafts older than server updatedAt when reopening editor', () => {
      const draftSvc = TestBed.inject(AssessmentDraftService);
      const serverUpdatedAt = '2026-12-22T18:10:00.000Z';
      const freshServerAsm = {
        ...sampleAssessment,
        updatedAt: serverUpdatedAt,
        questions: [
          {
            ...sampleAssessment.questions[0],
            textAr: 'النسخة الأحدث من السيرفر'
          }
        ]
      };
      spyOn(draftSvc, 'getDraftSync').and.returnValue({
        draftId: freshServerAsm.id,
        assessmentId: freshServerAsm.id,
        draftType: 'EDIT',
        titleAr: freshServerAsm.titleAr,
        titleEn: freshServerAsm.titleEn || '',
        curriculum: freshServerAsm.curriculum,
        gradeLevel: freshServerAsm.gradeLevel,
        term: freshServerAsm.term,
        calculatorType: 'NONE',
        durationMinutes: 30,
        passPercentage: 60,
        maxAttempts: 1,
        isScheduled: false,
        isPlacementTest: false,
        requiresTeacherReview: false,
        totalPoints: 5,
        questions: [
          {
            ...sampleAssessment.questions[0],
            textAr: 'مسودة قديمة جداً يجب تجاهلها'
          }
        ],
        createdAt: new Date('2026-12-22T18:00:00.000Z').getTime(),
        updatedAt: new Date('2026-12-22T18:00:00.000Z').getTime()
      });
      const deleteSpy = spyOn(draftSvc, 'deleteDraft').and.resolveTo();

      component.openEditor(freshServerAsm, 'QUESTIONS');

      expect(component.activeAssessment()?.questions[0].textAr).toBe('النسخة الأحدث من السيرفر');
      expect(deleteSpy).toHaveBeenCalledWith(freshServerAsm.id);
    });

    it('should successfully update an existing question with a newly uploaded question image and save', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      const targetQ = sampleAssessment.questions[1];
      component.editQuestion(targetQ);

      const replacementImageUrl = 'https://storage.googleapis.com/spider-math-bucket/questions/derivative_graph.webp';
      component.onQuestionImageUploaded(replacementImageUrl);
      component.newQuestionPoints.set(8);

      mockHttpClient.patch.calls.reset();
      component.saveAssessmentEditor();

      expect(mockHttpClient.patch).toHaveBeenCalled();
      const patchPayload = mockHttpClient.patch.calls.mostRecent().args[1];
      const updatedQ = patchPayload.questions.find((q: any) => q.order === targetQ.order);

      expect(updatedQ.question_image_url).toBe(replacementImageUrl);
      expect(updatedQ.points).toBe(8);
      expect(component.isSaving()).toBeFalse();
      expect(component.isEditorOpen()).toBeFalse();
    });

    it('should assign z-layer-modal and navbar safe clearance to edit assessment modal', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const modalBackdrop = hostEl.querySelector('.z-layer-modal');
      expect(modalBackdrop).toBeTruthy();
      expect(modalBackdrop?.classList.contains('fixed')).toBeTrue();
      expect(modalBackdrop?.classList.contains('inset-0')).toBeTrue();
      expect(modalBackdrop?.classList.contains('pt-16')).toBeTrue();
      expect(modalBackdrop?.classList.contains('sm:pt-20')).toBeTrue();
    });

    it('should use clean translucent frosted glass backdrop and preserve documentElement scroll context', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const modalBackdrop = hostEl.querySelector('.z-layer-modal');
      expect(modalBackdrop).toBeTruthy();
      expect(modalBackdrop?.classList.contains('bg-black/35')).toBeTrue();
      expect(modalBackdrop?.classList.contains('backdrop-blur-sm')).toBeTrue();
      expect(modalBackdrop?.classList.contains('bg-black/85')).toBeFalse();

      // documentElement overflow must NOT be locked to hidden, preserving sticky navbar
      expect(document.documentElement.style.overflow).not.toBe('hidden');
    });

    it('should configure inner scrollable container to eliminate double scrolling', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const modalContainer = hostEl.querySelector('.z-layer-modal > div');
      expect(modalContainer).toBeTruthy();
      expect(modalContainer?.classList.contains('overflow-hidden')).toBeTrue();
      expect(modalContainer?.classList.contains('h-full')).toBeTrue();
      expect(modalContainer?.classList.contains('max-h-full')).toBeTrue();

      const innerBody = modalContainer?.querySelector('.overflow-y-auto');
      expect(innerBody).toBeTruthy();
      expect(innerBody?.classList.contains('flex-1')).toBeTrue();
      expect(innerBody?.classList.contains('min-h-0')).toBeTrue();
    });
  });

  describe('Hierarchical Gulf Country and International Division Parity', () => {
    it('should render Gulf country selector and group Gulf grades by country stages', () => {
      component.selectCurriculum('GULF');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.textContent).toContain('المملكة العربية السعودية');
      expect(hostEl.textContent).toContain('دولة قطر');
      expect(hostEl.textContent).toContain('الإمارات العربية المتحدة');
      expect(hostEl.textContent).toContain('دولة الكويت');

      const optgroups = Array.from(hostEl.querySelectorAll('optgroup')).map((g) => g.getAttribute('label'));
      expect(optgroups).toContain('المرحلة الثانوية');
      expect(optgroups).toContain('المرحلة المتوسطة');

      // Switch to UAE and verify UAE Cycle stages appear
      component.selectGulfCountry('AE');
      fixture.detectChanges();
      const uaeOptgroups = Array.from(hostEl.querySelectorAll('optgroup')).map((g) => g.getAttribute('label'));
      expect(uaeOptgroups).toContain('الحلقة الثالثة');
      expect(uaeOptgroups).toContain('الحلقة الثانية');
    });

    it('should render International divisions selector and strictly scope American vs British grades', () => {
      component.selectCurriculum('INTERNATIONAL');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.textContent).toContain('المنهج الأمريكي');
      expect(hostEl.textContent).toContain('المنهج البريطاني');
      expect(component.currentCurriculumHasTerms()).toBeFalse();

      // American division grades should start with US_GRADE_*
      expect(component.selectedIntlDivision()).toBe('AMERICAN_CURRICULUM');
      expect(component.gradeOptions().some((g) => g.code.startsWith('US_GRADE_'))).toBeTrue();
      expect(component.gradeOptions().some((g) => g.code.startsWith('IGCSE_'))).toBeFalse();

      // Switching to British division scopes exclusively to British/IGCSE grades
      component.selectIntlDivision('BRITISH_CURRICULUM');
      fixture.detectChanges();
      expect(component.selectedGrade().startsWith('IGCSE_')).toBeTrue();
      expect(component.gradeOptions().some((g) => g.code.startsWith('IGCSE_'))).toBeTrue();
      expect(component.gradeOptions().some((g) => g.code.startsWith('US_GRADE_'))).toBeFalse();
    });

    it('should provide Gulf/International division controls and accurate term visibility inside Create Modal', () => {
      component.selectCurriculum('EGYPTIAN');
      component.openCreateModal();
      fixture.detectChanges();
      expect(component.hasCurriculumTerms(component.createForm().curriculum)).toBeTrue();

      component.onCurriculumChangeInCreate('INTERNATIONAL');
      fixture.detectChanges();
      expect(component.hasCurriculumTerms(component.createForm().curriculum)).toBeFalse();

      component.selectCreateIntlDivision('BRITISH_CURRICULUM');
      fixture.detectChanges();
      expect(component.createForm().gradeLevel.startsWith('IGCSE_')).toBeTrue();

      component.onCurriculumChangeInCreate('GULF');
      fixture.detectChanges();
      expect(component.hasCurriculumTerms(component.createForm().curriculum)).toBeTrue();
      component.selectCreateGulfCountry('KW');
      fixture.detectChanges();
      expect(component.createGulfCountry()).toBe('KW');
    });
  });

  describe('Question 8 & Question 9 Image Isolation During Creation and Auto-Persist', () => {
    it('should keep Question 8 and Question 9 images isolated and sync editingQuestionId on auto-persist _id update', () => {
      component.openEditor({ ...sampleAssessment, questions: [] });

      // Add Question 8 WITH an image
      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('السؤال الثامن بالصورة');
      component.newQuestionImageUrl.set('https://cdn.example.com/q8_diagram.webp');
      component.newQuestionOptions.set(['1', '2', '3', '4']);
      component.addQuestion(false);

      // Composer image must reset so Question 9 starts clean
      expect(component.newQuestionImageUrl()).toBeNull();

      // Add Question 9 WITH its own distinct image
      component.newQuestionTextAr.set('السؤال التاسع بالصورة');
      component.newQuestionImageUrl.set('https://cdn.example.com/q9_diagram.webp');
      component.newQuestionOptions.set(['5', '6', '7', '8']);
      component.addQuestion(false);

      const asm = component.activeAssessment()!;
      expect(asm.questions.length).toBe(2);
      expect(asm.questions[0].id).not.toBe(asm.questions[1].id);
      expect(asm.questions[0].questionImageUrl).toBe('https://cdn.example.com/q8_diagram.webp');
      expect(asm.questions[1].questionImageUrl).toBe('https://cdn.example.com/q9_diagram.webp');

      // Simulate active edit session on temporary Question 8 while autoPersist resolves with server MongoDB _id
      const tempQ8 = asm.questions[0];
      component.editQuestion(tempQ8);
      mockHttpClient.patch.and.returnValue(of({
        success: true,
        data: {
          ...asm,
          questions: [
            { _id: '673000000000000000000008', order: 1 },
            { _id: '673000000000000000000009', order: 2 }
          ]
        }
      }));
      component.autoPersistAssessmentToBackend(asm);

      expect(component.editingQuestionId()).toBe('673000000000000000000008');
      expect(component.activeAssessment()!.questions[0].questionImageUrl).toBe('https://cdn.example.com/q8_diagram.webp');
      expect(component.activeAssessment()!.questions[1].questionImageUrl).toBe('https://cdn.example.com/q9_diagram.webp');
    });

    it('should auto-persist AI-extracted questions, sync swrCache, and restore persisted file session after refresh', async () => {
      const sessionService = TestBed.inject(AiExtractionSessionService);
      const swrCache = TestBed.inject(SwrCacheService);
      const baseAsm: AssessmentItem = { ...sampleAssessment, questions: [], totalPoints: 0 };
      component.assessmentsList.set([baseAsm]);
      component.openEditor(baseAsm, 'QUESTIONS');
      mockHttpClient.patch.calls.reset();

      const pdfBlob = new Blob(['%PDF-1.4 saved'], { type: 'application/pdf' });
      await sessionService.saveSession({
        assessmentId: baseAsm.id,
        fileName: 'saved_revision.pdf',
        fileType: 'pdf',
        fileBlob: pdfBlob,
        uploadedImages: [],
        pageNumber: 9,
        totalPages: 25,
        currentDataUrl: 'data:image/webp;base64,page9',
        pageScopeMode: 'CURRENT_PAGE',
        extractionMode: 'SMART_HYBRID',
        stagedQuestions: [],
        currentStep: 'PREVIEW_AND_PAGE',
        updatedAt: Date.now()
      });

      component.onQuestionsExtracted([
        {
          id: 'q_ext_1',
          order: 0,
          type: 'MCQ',
          textAr: 'سؤال مستخرج من الملف',
          options: ['أ', 'ب', 'ج', 'د'],
          correctOptionIndex: 0,
          points: 5
        }
      ]);

      expect(mockHttpClient.patch).toHaveBeenCalled();
      const cachedList = swrCache.get<AssessmentItem[]>(`admin_asm_${baseAsm.curriculum}_${baseAsm.gradeLevel}_${baseAsm.term}`);
      expect(cachedList?.find((a) => a.id === baseAsm.id)?.questions.length).toBe(1);

      component.closeEditor();
      (component as any).assessmentFileSessions.set({});
      sessionService.clearMemoryCache();

      component.openEditor(component.assessmentsList()[0], 'QUESTIONS');
      await new Promise((r) => setTimeout(r, 80));

      expect(component.activeAssessment()?.questions.length).toBe(1);
      expect(component.activeAssessment()?.questions[0].textAr).toBe('سؤال مستخرج من الملف');
      expect(component.cachedFileSession()?.fileName).toBe('saved_revision.pdf');
      expect(component.cachedFileSession()?.pageNumber).toBe(9);

      await sessionService.deleteSession(baseAsm.id);
    });

    it('should preserve Module 2 target across consecutive adds on ALL tab and assign AI extracted questions to Module 2', async () => {
      const asmId = 'asm_studio_m2_flow_1';
      const baseAsm: AssessmentItem = {
        ...sampleAssessment,
        id: asmId,
        titleAr: 'امتحان شامل موديولين',
        assessmentType: 'COMPREHENSIVE_EXAM',
        isMultiModule: false,
        questions: [],
        totalPoints: 0
      };

      component.openEditor(baseAsm, 'QUESTIONS');
      component.toggleEditorMultiModule();
      expect(component.activeAssessment()?.isMultiModule).toBeTrue();

      // Clicking filter tab 2 syncs composer target to 2
      component.selectModuleFilterTab(2);
      expect(component.newQuestionModuleIndex()).toBe(2);

      // Staying on ALL tab and adding consecutive Module 2 questions must not reset target to 1
      component.selectModuleFilterTab('ALL');
      component.selectComposerModule(2);
      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('مسألة موديول 2 أولى');
      component.newQuestionOptions.set(['أ', 'ب', 'ج', 'د']);
      expect(component.saveQuestion()).toBeTrue();
      expect(component.newQuestionModuleIndex()).toBe(2);

      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('مسألة موديول 2 ثانية');
      component.newQuestionOptions.set(['1', '2', '3', '4']);
      expect(component.saveQuestion()).toBeTrue();

      expect(component.module2QuestionsCount()).toBe(2);
      expect(component.module1QuestionsCount()).toBe(0);

      // Extracting AI questions while filter is narrowed to 1 and target is 2 routes them to M2 and switches filter to 2
      component.selectModuleFilterTab(1);
      component.selectComposerModule(2);
      component.onQuestionsExtracted([
        {
          id: 'q_ai_studio_m2',
          order: 0,
          type: 'MCQ',
          textAr: 'مسألة AI في الموديول الثاني',
          options: ['10', '20', '30', '40'],
          correctOptionIndex: 1,
          points: 5
        }
      ]);

      expect(component.module2QuestionsCount()).toBe(3);
      expect(component.moduleFilterTab()).toBe(2);
      expect(component.editorFilteredQuestions().length).toBe(3);

      await component.draftService.deleteDraft(asmId);
    });
  });

  describe('Responsive Assessment Card Badges', () => {
    it('should split status and feature badges into wrapping flex-wrap rows with whitespace-nowrap pills', () => {
      const fullBadgeAsm: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_sat_full_badges',
        curriculum: 'AMERICAN',
        gradeLevel: 'SAT_MATH',
        titleAr: 'OCT A',
        calculatorType: 'DESMOS',
        referenceSheetUrl: 'https://example.com/ref.pdf',
        isPlacementTest: true,
        isFree: true,
        isPublished: true
      };

      component.selectedCurriculum.set('AMERICAN');
      component.selectedGrade.set('SAT_MATH');
      component.assessmentsList.set([fullBadgeAsm]);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const headerRow = hostEl.querySelector('[data-testid="assessment-card-header-badges"]') as HTMLElement | null;
      const featureRow = hostEl.querySelector('[data-testid="assessment-card-feature-badges"]') as HTMLElement | null;

      expect(headerRow).toBeTruthy();
      expect(headerRow?.classList.contains('flex-wrap')).toBeTrue();
      expect(headerRow?.classList.contains('min-w-0')).toBeTrue();
      expect(headerRow?.textContent).toContain('Digital SAT Math');
      expect(headerRow?.textContent).not.toContain('SAT_MATH');
      expect(headerRow?.textContent).toContain('مجاني');
      expect(headerRow?.textContent).toContain('منشور');

      expect(featureRow).toBeTruthy();
      expect(featureRow?.classList.contains('flex-wrap')).toBeTrue();
      expect(featureRow?.classList.contains('min-w-0')).toBeTrue();
      expect(featureRow?.textContent).toContain('ديسموس');
      expect(featureRow?.textContent).toContain('ورقة قوانين');
      expect(featureRow?.textContent).toContain('تحديد مستوى');

      const pills = [
        ...Array.from(headerRow?.querySelectorAll('span.rounded-full') ?? []),
        ...Array.from(featureRow?.querySelectorAll('span.rounded-full') ?? [])
      ];
      expect(pills.length).toBeGreaterThanOrEqual(6);
      for (const pill of pills) {
        expect(pill.classList.contains('whitespace-nowrap')).toBeTrue();
        expect(pill.classList.contains('shrink-0')).toBeTrue();
      }
    });
  });

  describe('Single-Target Undo to Original & Cloudinary Safety (Milestone 4 - R4 Flows B & C)', () => {
    it('Flow B: should capture originalSnapshot on editQuestion, guard undo with warning confirm dialog, and prevent premature PATCH on inline re-crop', async () => {
      const asmWithImg: AssessmentItem = {
        ...sampleAssessment,
        questions: [
          {
            id: 'q_img_1',
            order: 1,
            type: 'MCQ',
            textAr: 'Original question text $x + 1 = 2$',
            questionImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/original_q1.webp',
            options: ['1', '2', '3', '4'],
            correctOptionIndex: 0,
            points: 5,
            youtubeSolutionUrl: 'https://www.youtube.com/post/abc123'
          }
        ]
      };

      component.openEditor(asmWithImg, 'QUESTIONS');
      fixture.detectChanges();

      const targetQ = component.activeAssessment()!.questions[0];
      component.editQuestion(targetQ);
      fixture.detectChanges();

      expect(component.newQuestionSolutionType()).toBe('POST');
      const snap = component.editorStore.composerOriginalSnapshot();
      expect(snap).toBeTruthy();
      expect(snap?.textAr).toBe('Original question text $x + 1 = 2$');
      expect(snap?.imageUrl).toBe('https://res.cloudinary.com/demo/image/upload/v1/original_q1.webp');
      expect(snap?.solutionType).toBe('POST');
      expect(component.editorStore.isComposerDirtyFromOriginal()).toBeFalse();

      const hostEl = fixture.nativeElement as HTMLElement;
      expect(hostEl.querySelectorAll('[data-testid="composer-undo-original-btn"]').length).toBe(1);
      let undoBtn = hostEl.querySelector('[data-testid="composer-undo-original-btn"]') as HTMLButtonElement;
      expect(undoBtn).toBeTruthy();
      expect(undoBtn.disabled).toBeTrue();

      // Re-crop in-place while editingQuestionId === targetQ.id: must NOT mutate asm.questions or PATCH backend
      mockHttpClient.patch.calls.reset();
      component.editorStore.activeQuestionForSlicing.set(targetQ);
      component.onManualSliceSaved({
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/new_recrop.webp',
        blob: new Blob(['new'], { type: 'image/webp' }),
        dataUrl: 'data:image/webp;base64,new',
        sizeKb: 20,
        width: 200,
        height: 200
      });
      fixture.detectChanges();

      expect(mockHttpClient.patch).not.toHaveBeenCalled();
      expect(component.newQuestionImageUrl()).toBe('https://res.cloudinary.com/demo/image/upload/v1/new_recrop.webp');
      expect(component.activeAssessment()!.questions[0].questionImageUrl).toBe(
        'https://res.cloudinary.com/demo/image/upload/v1/original_q1.webp'
      );

      // Modify text, options, solutionType, points -> originalSnapshot stays intact
      component.newQuestionTextAr.set('Modified question text');
      component.newQuestionOptions.set(['10', '20', '30', '40']);
      component.newQuestionSolutionType.set('VIDEO');
      component.newQuestionPoints.set(15);
      fixture.detectChanges();

      expect(component.editorStore.composerOriginalSnapshot()?.textAr).toBe('Original question text $x + 1 = 2$');
      expect(component.editorStore.isComposerDirtyFromOriginal()).toBeTrue();

      undoBtn = hostEl.querySelector('[data-testid="composer-undo-original-btn"]') as HTMLButtonElement;
      expect(undoBtn.disabled).toBeFalse();

      // Click Undo -> opens warning confirmation dialog
      undoBtn.click();
      fixture.detectChanges();

      const dialog = hostEl.querySelector('[data-testid="undo-original-confirm-dialog"]') as HTMLElement;
      expect(dialog).toBeTruthy();
      expect(dialog.textContent).toContain('التراجع عن التعديلات');
      const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
      expect(emojiRegex.test(dialog.textContent || '')).toBeFalse();

      // Cancel preserves current edits
      (hostEl.querySelector('[data-testid="undo-original-cancel-btn"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(hostEl.querySelector('[data-testid="undo-original-confirm-dialog"]')).toBeNull();
      expect(component.newQuestionTextAr()).toBe('Modified question text');

      // Re-open and confirm -> restores all fields including original image and solutionType
      undoBtn = hostEl.querySelector('[data-testid="composer-undo-original-btn"]') as HTMLButtonElement;
      undoBtn.click();
      fixture.detectChanges();
      (hostEl.querySelector('[data-testid="undo-original-confirm-btn"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(component.newQuestionTextAr()).toBe('Original question text $x + 1 = 2$');
      expect(component.newQuestionImageUrl()).toBe('https://res.cloudinary.com/demo/image/upload/v1/original_q1.webp');
      expect(component.newQuestionOptions()).toEqual(['1', '2', '3', '4']);
      expect(component.newQuestionSolutionType()).toBe('POST');
      expect(component.newQuestionPoints()).toBe(5);
      expect(component.editorStore.isComposerDirtyFromOriginal()).toBeFalse();
      expect(mockHttpClient.patch).not.toHaveBeenCalled();

      // Persist & restore composerSnapshot with solutionType and originalSnapshot
      component.newQuestionTextAr.set('Unsaved after undo');
      component.editorStore.executeDraftAutoSave(true);
      const savedDraft = await component.draftService.getDraft(asmWithImg.id);
      expect(savedDraft?.composerSnapshot?.solutionType).toBe('POST');
      expect(savedDraft?.composerSnapshot?.originalSnapshot?.textAr).toBe('Original question text $x + 1 = 2$');

      component.editorStore.resetQuestionForm();
      expect(component.editorStore.composerOriginalSnapshot()).toBeNull();
      component.editorStore.restoreComposerFromSnapshot(savedDraft?.composerSnapshot);
      expect(component.newQuestionSolutionType()).toBe('POST');
      expect(component.editorStore.composerOriginalSnapshot()?.textAr).toBe('Original question text $x + 1 = 2$');
      expect(component.newQuestionTextAr()).toBe('Unsaved after undo');
    });

    it('Flow C: should capture initial pasted question into empty composer as originalSnapshot and restore on Undo confirmation', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      fixture.detectChanges();

      const hostEl = fixture.nativeElement as HTMLElement;
      expect(component.editorStore.composerOriginalSnapshot()).toBeNull();
      expect(hostEl.querySelectorAll('[data-testid="composer-undo-original-btn"]').length).toBe(0);

      // Paste into empty question visual math editor
      const surface = hostEl.querySelector('.question-input-wrapper .vme-surface') as HTMLElement;
      expect(surface).toBeTruthy();
      const pasteData = {
        getData: (type: string) => (type === 'text/plain' ? 'Pasted initial question: $x^2 + 5$' : '')
      };
      const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
      Object.defineProperty(pasteEvent, 'clipboardData', { value: pasteData });
      surface.dispatchEvent(pasteEvent);
      fixture.detectChanges();

      expect(component.newQuestionTextAr()).toContain('Pasted initial question:');
      const initialPastedSnap = component.editorStore.composerOriginalSnapshot();
      expect(initialPastedSnap).toBeTruthy();
      expect(initialPastedSnap?.textAr).toBe(component.newQuestionTextAr());
      expect(component.editorStore.isComposerDirtyFromOriginal()).toBeFalse();

      // Edit the pasted question and paste a second time -> originalSnapshot must NOT be overwritten
      component.newQuestionTextAr.set('Accidentally mangled question');
      component.newQuestionOptions.set(['A', 'B', 'C', 'D']);
      fixture.detectChanges();

      const secondPaste = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
      Object.defineProperty(secondPaste, 'clipboardData', {
        value: { getData: (type: string) => (type === 'text/plain' ? 'extra' : '') }
      });
      surface.dispatchEvent(secondPaste);
      fixture.detectChanges();

      expect(component.editorStore.composerOriginalSnapshot()?.textAr).toBe(initialPastedSnap?.textAr);
      expect(component.editorStore.isComposerDirtyFromOriginal()).toBeTrue();
      expect(hostEl.querySelectorAll('[data-testid="composer-undo-original-btn"]').length).toBe(1);

      const undoBtn = hostEl.querySelector('[data-testid="composer-undo-original-btn"]') as HTMLButtonElement;
      expect(undoBtn).toBeTruthy();
      expect(undoBtn.disabled).toBeFalse();

      undoBtn.click();
      fixture.detectChanges();
      (hostEl.querySelector('[data-testid="undo-original-confirm-btn"]') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(component.newQuestionTextAr()).toBe(initialPastedSnap!.textAr);
      expect(component.newQuestionOptions()).toEqual(['', '', '', '']);
      expect(component.editorStore.isComposerDirtyFromOriginal()).toBeFalse();

      // Resetting form clears originalSnapshot; manual typing alone does not create one
      component.editorStore.resetQuestionForm();
      expect(component.editorStore.composerOriginalSnapshot()).toBeNull();
      surface.textContent = 'Typed manually without paste';
      surface.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
      expect(component.editorStore.composerOriginalSnapshot()).toBeNull();
      expect(hostEl.querySelectorAll('[data-testid="composer-undo-original-btn"]').length).toBe(0);
    });

    it('should copy question text and options without correct answer when clicking copy-question-options-btn', async () => {
      const asmWithMath: AssessmentItem = {
        ...sampleAssessment,
        questions: [
          {
            id: 'q_copy_1',
            order: 1,
            type: 'MCQ',
            textAr: 'أوجد قيمة $\\frac{3}{5} + x$',
            options: ['$1$', '$2$', '$3$', '$4$'],
            correctOptionIndex: 2,
            points: 5,
            explanationAr: 'شرح مخفي',
            youtubeSolutionUrl: 'https://www.youtube.com/watch?v=test123'
          }
        ]
      };

      let capturedItems: ClipboardItem[] = [];
      let fallbackWrittenText = '';
      const fakeWrite = async (items: ClipboardItem[]): Promise<void> => {
        capturedItems = items;
      };
      const fakeWriteText = async (txt: string): Promise<void> => {
        fallbackWrittenText = txt;
      };

      const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
      let definedCustomClipboard = false;
      if (navigator.clipboard) {
        spyOn(navigator.clipboard, 'write').and.callFake(fakeWrite);
        spyOn(navigator.clipboard, 'writeText').and.callFake(fakeWriteText);
      } else {
        definedCustomClipboard = true;
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            write: jasmine.createSpy('write').and.callFake(fakeWrite),
            writeText: jasmine.createSpy('writeText').and.callFake(fakeWriteText)
          }
        });
      }

      try {
        component.openEditor(asmWithMath, 'QUESTIONS');
        fixture.detectChanges();

        const hostEl = fixture.nativeElement as HTMLElement;
        const copyBtn = hostEl.querySelector('[data-testid="copy-question-options-btn"]') as HTMLButtonElement;
        expect(copyBtn).toBeTruthy();

        let emittedToast: any = null;
        const sub = component.toastTriggered.subscribe((t) => (emittedToast = t));

        copyBtn.click();
        for (let i = 0; i < 40 && !emittedToast; i++) {
          await new Promise((r) => setTimeout(r, 10));
        }
        fixture.detectChanges();

        let writtenPlain = fallbackWrittenText;
        let writtenHtml = '';
        if (capturedItems.length > 0) {
          const plainBlob = await capturedItems[0].getType('text/plain');
          const htmlBlob = await capturedItems[0].getType('text/html');
          writtenPlain = await plainBlob.text();
          writtenHtml = await htmlBlob.text();
        }

        expect(writtenPlain).toContain('أوجد قيمة');
        expect(writtenPlain).toContain('a: 1');
        expect(writtenPlain).toContain('b: 2');
        expect(writtenPlain).toContain('c: 3');
        expect(writtenPlain).toContain('d: 4');
        expect(writtenPlain).not.toContain('الإجابة الصحيحة');
        expect(writtenPlain).not.toContain('Correct Answer');
        expect(writtenPlain).not.toContain('شرح مخفي');
        expect(writtenPlain).not.toContain('youtube.com');

        if (writtenHtml) {
          expect(writtenHtml).toContain('data-spider-math=');
          expect(decodeURIComponent(writtenHtml)).toContain('\\frac{3}{5}');
        }
        expect(emittedToast?.type).toBe('success');
        sub.unsubscribe();
      } finally {
        if (definedCustomClipboard) {
          if (originalClipboardDescriptor) {
            Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor);
          } else {
            delete (navigator as unknown as { clipboard?: unknown }).clipboard;
          }
        }
      }
    });
  });

  describe('Incremental See More (+4) pagination for teacher assessments', () => {
    function buildScopedAssessments(count: number): AssessmentItem[] {
      return Array.from({ length: count }, (_, idx) => ({
        ...sampleAssessment,
        id: `asm_page_${idx + 1}`,
        titleAr: `كويز بنك رقم ${idx + 1}`,
        curriculum: component.selectedCurriculum(),
        gradeLevel: component.selectedGrade(),
        term: component.selectedTerm()
      }));
    }

    it('should show 4 assessments initially and reveal 4 more per See More click', () => {
      component.assessmentsList.set(buildScopedAssessments(10));
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(component.visibleAssessments().length).toBe(4);
      expect(hostEl.textContent).toContain('كويز بنك رقم 4');
      expect(hostEl.textContent).not.toContain('كويز بنك رقم 5');

      const seeMoreBtn = hostEl.querySelector('[data-testid="assessment-studio-see-more-btn"]') as HTMLButtonElement | null;
      expect(seeMoreBtn).toBeTruthy();
      seeMoreBtn!.click();
      fixture.detectChanges();

      expect(component.visibleAssessments().length).toBe(8);
      expect(hostEl.textContent).toContain('كويز بنك رقم 8');
      expect(hostEl.textContent).not.toContain('كويز بنك رقم 9');

      const seeMoreBtn2 = hostEl.querySelector('[data-testid="assessment-studio-see-more-btn"]') as HTMLButtonElement | null;
      expect(seeMoreBtn2).toBeTruthy();
      seeMoreBtn2!.click();
      fixture.detectChanges();

      expect(component.visibleAssessments().length).toBe(10);
      expect(hostEl.textContent).toContain('كويز بنك رقم 10');
      expect(hostEl.querySelector('[data-testid="assessment-studio-see-more-btn"]')).toBeNull();

      const showLessBtn = hostEl.querySelector('[data-testid="assessment-studio-show-less-btn"]') as HTMLButtonElement | null;
      expect(showLessBtn).toBeTruthy();
      showLessBtn!.click();
      fixture.detectChanges();

      expect(component.visibleAssessments().length).toBe(4);
      expect(hostEl.textContent).not.toContain('كويز بنك رقم 5');
    });

    it('should reset visibleCount back to 4 when changing grade filter and hide See More for <= 4 items', () => {
      component.assessmentsList.set(buildScopedAssessments(9));
      component.showMoreAssessments();
      expect(component.visibleCount()).toBe(8);

      component.selectGrade('SEC_2');
      expect(component.visibleCount()).toBe(4);

      component.assessmentsList.set(buildScopedAssessments(4));
      fixture.detectChanges();
      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.querySelector('[data-testid="assessment-studio-see-more-btn"]')).toBeNull();
    });
  });

  describe('Live total score badge at top of quiz editor', () => {
    it('should display live total points in modal header and questions toolbar and update dynamically as questions are added or edited', () => {
      component.openEditor(sampleAssessment, 'QUESTIONS');
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const headerBadge = hostEl.querySelector('[data-testid="editor-header-total-points-badge"]') as HTMLElement | null;
      const toolbarBadge = hostEl.querySelector('[data-testid="questions-toolbar-total-points-badge"]') as HTMLElement | null;

      expect(headerBadge?.textContent).toContain('10');
      expect(toolbarBadge?.textContent).toContain('10');

      // Add a new question worth 7 points -> total becomes 17
      component.newQuestionType.set('MCQ');
      component.newQuestionTextAr.set('سؤال جديد بـ 7 درجات');
      component.newQuestionOptions.set(['1', '2', '3', '4']);
      component.newQuestionCorrectIndex.set(0);
      component.newQuestionPoints.set(7);
      component.saveQuestion();
      fixture.detectChanges();

      expect(headerBadge?.textContent).toContain('17');
      expect(toolbarBadge?.textContent).toContain('17');

      // Edit first question (was 5 pts) to 12 pts -> live total updates immediately to 24
      component.editQuestion(component.activeAssessment()!.questions[0]);
      component.newQuestionPoints.set(12);
      fixture.detectChanges();

      expect(headerBadge?.textContent).toContain('24');
      expect(toolbarBadge?.textContent).toContain('24');
    });
  });

  describe('Quiz studio filtering & default draft regressions', () => {
    it('should default newly created assessments to is_published: false', () => {
      const svc = TestBed.inject(AssessmentStudioService);
      const payload = svc.buildCreatePayload({
        assessmentType: 'QUIZ',
        titleAr: 'كويز جديد',
        titleEn: 'New Quiz',
        curriculum: 'EGYPTIAN',
        gradeLevel: 'SEC_3',
        term: 'TERM_1',
        unitPackageId: null,
        lectureId: null,
        durationMinutes: 20,
        isMultiModule: false,
        module1TimeMinutes: 35,
        module2TimeMinutes: 35,
        passPercentage: 60,
        maxAttempts: 1,
        isScheduled: false,
        availableFrom: null,
        availableUntil: null,
        calculatorType: 'NONE',
        referenceSheetUrl: null,
        isPlacementTest: false,
        requiresTeacherReview: false
      });
      expect(payload['is_published']).toBeFalse();
    });

    it('should preserve ALL_TERMS and compatible AMERICAN quizzes in scopedAssessments and reset category filter on scope change', () => {
      component.selectedCurriculum.set('EGYPTIAN');
      component.selectedGrade.set('SEC_3');
      component.selectedTerm.set('TERM_2');
      component.assessmentsList.set([
        { ...sampleAssessment, id: 'term2_q', term: 'TERM_2' },
        { ...sampleAssessment, id: 'all_terms_q', term: 'TERM_1', matchesAllTerms: true },
        { ...sampleAssessment, id: 'term1_only_q', term: 'TERM_1', matchesAllTerms: false }
      ]);

      expect(component.scopedAssessments().map((a) => a.id)).toEqual(['term2_q', 'all_terms_q']);

      component.selectedCurriculum.set('INTERNATIONAL');
      component.selectedGrade.set('US_GRADE_10');
      component.assessmentsList.set([
        { ...sampleAssessment, id: 'us_intl', curriculum: 'INTERNATIONAL', gradeLevel: 'US_GRADE_10' },
        {
          ...sampleAssessment,
          id: 'us_legacy_american',
          curriculum: 'AMERICAN' as unknown as AssessmentItem['curriculum'],
          gradeLevel: 'US_GRADE_10'
        }
      ]);
      expect(component.scopedAssessments().map((a) => a.id)).toEqual(['us_intl', 'us_legacy_american']);

      component.filtersStore.setCategoryFilter('HOMEWORK');
      expect(component.filtersStore.selectedCategoryFilter()).toBe('HOMEWORK');
      component.selectGrade('US_GRADE_11');
      expect(component.filtersStore.selectedCategoryFilter()).toBe('ALL');
    });

    it('should not falsely mark term-specific assessments as matchesAllTerms and should auto-recover from stale unit filters', () => {
      const svc = TestBed.inject(AssessmentStudioService);
      const mappedCamelTerm = svc.mapDocToAssessmentItem({
        id: 'camel_term_2',
        title_ar: 'كويز ترم 2',
        curriculum: 'EGYPTIAN',
        grade_level: 'SEC_3',
        term: 'TERM_2',
        questions: []
      });
      expect(mappedCamelTerm.term).toBe('TERM_2');
      expect(mappedCamelTerm.matchesAllTerms).toBeFalse();

      const mappedMissingTerm = svc.mapDocToAssessmentItem({
        id: 'missing_term',
        title_ar: 'كويز شامل',
        curriculum: 'EGYPTIAN',
        grade_level: 'SEC_3',
        questions: []
      });
      expect(mappedMissingTerm.matchesAllTerms).toBeTrue();

      component.selectedCurriculum.set('EGYPTIAN');
      component.selectedGrade.set('SEC_3');
      component.selectedTerm.set('TERM_1');
      component.assessmentsList.set([
        { ...sampleAssessment, id: 'u1_quiz', unitId: 'unit_1', unitTitle: 'الوحدة الأولى', term: 'TERM_1' },
        { ...sampleAssessment, id: 'u2_quiz', unitId: 'unit_2', unitTitle: 'الوحدة الثانية', term: 'TERM_1' }
      ]);

      component.filtersStore.setUnitFilter('unit_1');
      expect(component.filtersStore.effectiveUnitFilter()).toBe('unit_1');
      expect(component.filtersStore.filteredAssessments().map((a) => a.id)).toEqual(['u1_quiz']);

      // Simulate deleting or moving the only assessment out of unit_1 -> filter recovers to ALL instead of showing empty state
      component.assessmentsList.set([
        { ...sampleAssessment, id: 'u2_quiz', unitId: 'unit_2', unitTitle: 'الوحدة الثانية', term: 'TERM_1' }
      ]);
      expect(component.filtersStore.effectiveUnitFilter()).toBe('ALL');
      expect(component.filtersStore.filteredAssessments().map((a) => a.id)).toEqual(['u2_quiz']);
    });

    it('should open the exact question sourcePageNumber and sourceBox2d on Day-2 recrop instead of last visited page', () => {
      const asmMultiPage: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_recrop_day2',
        questions: [
          {
            id: 'q_from_p1',
            order: 1,
            type: 'MCQ',
            textAr: 'سؤال من صفحة 1',
            questionImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/q1.webp',
            options: ['1', '2', '3', '4'],
            correctOptionIndex: 0,
            points: 2,
            sourcePageNumber: 1,
            sourceBox2d: [120, 640, 300, 920]
          }
        ]
      };

      component.openEditor(asmMultiPage, 'QUESTIONS');
      // Simulate Day-2 session where teacher finished Day 1 on Page 4 of 4 uploaded images
      component.editorStore.onFileSessionCached({
        fileName: 'exam_pages',
        fileType: 'image',
        file: null,
        pageNumber: 4,
        totalPages: 4,
        canvas: null,
        dataUrl: 'data:image/webp;base64,PAGE_4_WRONG',
        uploadedImages: [
          { fileName: 'p1.webp', dataUrl: 'data:image/webp;base64,PAGE_1_CORRECT' },
          { fileName: 'p2.webp', dataUrl: 'data:image/webp;base64,PAGE_2' },
          { fileName: 'p3.webp', dataUrl: 'data:image/webp;base64,PAGE_3' },
          { fileName: 'p4.webp', dataUrl: 'data:image/webp;base64,PAGE_4_WRONG' }
        ]
      });
      fixture.detectChanges();

      const q1 = component.activeAssessment()!.questions[0];
      component.editorStore.openManualSlicerForExistingQuestion(q1);
      fixture.detectChanges();

      expect(component.editorStore.isManualSlicerOpen()).toBeTrue();
      expect(component.editorStore.manualSlicerPageNumber()).toBe(1);
      expect(component.editorStore.manualSlicerTotalPages()).toBe(4);
      expect(component.editorStore.getManualSlicerImageSource()).toBe('data:image/webp;base64,PAGE_1_CORRECT');
      expect(component.editorStore.manualSlicerInitialBox2d()).toEqual([120, 640, 300, 920]);

      // Switching pages inside slicer opens Page 2 and clears the Page 1 bounding box
      component.editorStore.changeManualSlicerPage(2);
      expect(component.editorStore.manualSlicerPageNumber()).toBe(2);
      expect(component.editorStore.getManualSlicerImageSource()).toBe('data:image/webp;base64,PAGE_2');
      expect(component.editorStore.manualSlicerInitialBox2d()).toBeNull();

      // Saving crop from Page 2 updates question's sourcePageNumber & sourceBox2d
      component.editorStore.onManualSliceSaved({
        imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/q1_recropped_p2.webp',
        blob: new Blob(['img'], { type: 'image/webp' }),
        dataUrl: 'data:image/webp;base64,CROPPED',
        sizeKb: 18,
        width: 300,
        height: 220,
        box_2d: [200, 500, 410, 880]
      });

      const updatedQ1 = component.activeAssessment()!.questions[0];
      expect(updatedQ1.sourcePageNumber).toBe(2);
      expect(updatedQ1.sourceBox2d).toEqual([200, 500, 410, 880]);
      expect(updatedQ1.questionImageUrl).toBe('https://res.cloudinary.com/demo/image/upload/v1/q1_recropped_p2.webp');
    });

    it('should render subtle distinct teal tint on model answer box and reorder quizzes via PUT /api/v1/admin/assessments/reorder', () => {
      const q1Asm: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_order_1',
        titleAr: 'كويز أول',
        questions: [
          {
            id: 'q_ma_1',
            order: 1,
            type: 'ESSAY',
            textAr: 'احسب الوسط الحسابي',
            options: [],
            correctOptionIndex: 0,
            points: 1,
            explanationAr: 'Mean = 4.76'
          }
        ]
      };
      const q2Asm: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_order_2',
        titleAr: 'كويز ثاني'
      };
      component.assessmentsList.set([q1Asm, q2Asm]);
      fixture.detectChanges();

      mockHttpClient.put.calls.reset();
      component.moveAssessment([q1Asm, q2Asm], 1, -1);
      expect(mockHttpClient.put).toHaveBeenCalledWith(
        '/api/v1/admin/assessments/reorder',
        jasmine.objectContaining({
          assessmentIds: ['asm_order_2', 'asm_order_1']
        })
      );

      expect(component.assessmentsList().map((a) => a.id)).toEqual(['asm_order_2', 'asm_order_1']);

      component.openEditor(q1Asm, 'QUESTIONS');
      fixture.detectChanges();
      const box = (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="question-model-answer-box"]'
      );
      expect(box).toBeTruthy();
      expect(box?.className).toContain('bg-teal-500/[0.07]');
    });
  });

  describe('Per-group See More pagination, question bulk delete, and model-answer status badge', () => {
    it('should expand ONLY the clicked group in place and show true total count in group headers', () => {
      const unitAItems: AssessmentItem[] = Array.from({ length: 6 }, (_, i) => ({
        ...sampleAssessment,
        id: `ua_${i + 1}`,
        titleAr: `دقهلية ${i + 1}`,
        unitId: 'unit_a',
        unitTitle: 'الدقهلية',
        curriculum: component.selectedCurriculum(),
        gradeLevel: component.selectedGrade(),
        term: component.selectedTerm()
      }));
      const unitBItems: AssessmentItem[] = Array.from({ length: 6 }, (_, i) => ({
        ...sampleAssessment,
        id: `ub_${i + 1}`,
        titleAr: `شرقية ${i + 1}`,
        unitId: 'unit_b',
        unitTitle: 'الشرقية',
        curriculum: component.selectedCurriculum(),
        gradeLevel: component.selectedGrade(),
        term: component.selectedTerm()
      }));

      component.filtersStore.setGroupMode('UNIT');
      component.assessmentsList.set([...unitAItems, ...unitBItems]);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const groupA = el.querySelector('[data-testid="assessment-group-UNIT_unit_a"]') as HTMLElement;
      const groupB = el.querySelector('[data-testid="assessment-group-UNIT_unit_b"]') as HTMLElement;
      expect(groupA).toBeTruthy();
      expect(groupB).toBeTruthy();
      // Header badges show true total count (6), while initially displaying 4 cards each
      expect(groupA.textContent).toContain('6');
      expect(groupB.textContent).toContain('6');
      expect(groupA.textContent).not.toContain('دقهلية 5');
      expect(groupB.textContent).not.toContain('شرقية 5');

      // Click See More inside Group B (Sharqia) ONLY
      const btnB = groupB.querySelector('[data-testid="assessment-studio-see-more-btn"]') as HTMLButtonElement;
      expect(btnB).toBeTruthy();
      btnB.click();
      fixture.detectChanges();

      expect(groupB.textContent).toContain('شرقية 6');
      expect(groupA.textContent).not.toContain('دقهلية 5');
    });

    it('should support selecting individual questions, Select All, and bulk Delete Selected with confirmation', () => {
      const multiQAsm: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_bulk_del',
        submissionsCount: 0,
        questions: [
          { id: 'q1', order: 1, type: 'MCQ', textAr: 'س1', options: ['a', 'b'], correctOptionIndex: 0, points: 2 },
          { id: 'q2', order: 2, type: 'MCQ', textAr: 'س2', options: ['a', 'b'], correctOptionIndex: 1, points: 3 },
          { id: 'q3', order: 3, type: 'MCQ', textAr: 'س3', options: ['a', 'b'], correctOptionIndex: 0, points: 5 }
        ],
        totalPoints: 10
      };

      component.openEditor(multiQAsm, 'QUESTIONS');
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;

      // Initially no bulk delete button
      expect(el.querySelector('[data-testid="delete-selected-questions-btn"]')).toBeNull();

      // Select question 1 & 2 individually
      const checkboxes = el.querySelectorAll<HTMLInputElement>('[data-testid="question-select-checkbox"]');
      expect(checkboxes.length).toBe(3);
      checkboxes[0].click();
      checkboxes[1].click();
      fixture.detectChanges();

      const delSelectedBtn = el.querySelector('[data-testid="delete-selected-questions-btn"]') as HTMLButtonElement;
      expect(delSelectedBtn).toBeTruthy();
      expect(delSelectedBtn.textContent).toContain('(2)');

      // Confirm dialog triggered on bulk delete -> confirm removes q1 & q2, reindexes q3 -> order 1, totalPoints 5
      delSelectedBtn.click();
      fixture.detectChanges();
      expect(component.confirmDialog().isOpen).toBeTrue();
      component.proceedConfirm();
      fixture.detectChanges();

      const remaining = component.activeAssessment()!.questions;
      expect(remaining.length).toBe(1);
      expect(remaining[0].textAr).toBe('س3');
      expect(remaining[0].order).toBe(1);
      expect(component.activeAssessment()!.totalPoints).toBe(5);

      // Select All selects remaining q3 and toggles off on second click
      const selectAllBtn = el.querySelector('[data-testid="select-all-questions-btn"]') as HTMLButtonElement;
      selectAllBtn.click();
      fixture.detectChanges();
      expect(component.editorStore.selectedQuestionIds().size).toBe(1);
      selectAllBtn.click();
      fixture.detectChanges();
      expect(component.editorStore.selectedQuestionIds().size).toBe(0);
    });

    it('should show With Model Answer / Partial / No Model Answer badges on quiz cards', () => {
      const completeAsm: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_ma_complete',
        titleAr: 'كويز كامل النموذج',
        curriculum: component.selectedCurriculum(),
        gradeLevel: component.selectedGrade(),
        term: component.selectedTerm(),
        questions: [
          { id: 'c1', order: 1, type: 'MCQ', textAr: 'Q1', options: ['1', '2'], correctOptionIndex: 0, points: 1, explanationAr: 'الحل: 1' },
          { id: 'c2', order: 2, type: 'ESSAY', textAr: 'Q2', options: [], correctOptionIndex: 0, points: 2, explanationAr: 'البرهان...' }
        ]
      };
      const partialAsm: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_ma_partial',
        titleAr: 'كويز جزئي النموذج',
        curriculum: component.selectedCurriculum(),
        gradeLevel: component.selectedGrade(),
        term: component.selectedTerm(),
        questions: [
          { id: 'p1', order: 1, type: 'MCQ', textAr: 'Q1', options: ['1', '2'], correctOptionIndex: 0, points: 1, explanationAr: 'خطوات' },
          { id: 'p2', order: 2, type: 'MCQ', textAr: 'Q2', options: ['1', '2'], correctOptionIndex: 1, points: 1, explanationAr: '' }
        ]
      };
      const keyOnlyAsm: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_ma_none',
        titleAr: 'كويز بدون نموذج',
        curriculum: component.selectedCurriculum(),
        gradeLevel: component.selectedGrade(),
        term: component.selectedTerm(),
        questions: [
          { id: 'n1', order: 1, type: 'MCQ', textAr: 'Q1', options: ['1', '2'], correctOptionIndex: 1, points: 1 }
        ]
      };

      component.assessmentsList.set([completeAsm, partialAsm, keyOnlyAsm]);
      fixture.detectChanges();

      const badges = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="assessment-model-answer-badge"]')
      ).map((b) => b.textContent?.trim() || '');
      expect(badges.some((t) => t === 'بنموذج إجابة')).toBeTrue();
      expect(badges.some((t) => t === 'نموذج إجابة جزئي (1/2)')).toBeTrue();
      expect(badges.some((t) => t === 'بدون نموذج إجابة')).toBeTrue();
    });

    it('should allow switching assessmentType in Edit Mode and send assessment_type in PATCH/PUT payload', () => {
      const studioService = TestBed.inject(AssessmentStudioService);
      const editableAsm: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_type_switch_1',
        assessmentType: 'HOMEWORK',
        type: 'HOMEWORK',
        isFree: false,
        requiresTeacherReview: true
      };
      component.assessmentsList.set([editableAsm]);
      component.openEditor(editableAsm, 'SETTINGS');
      fixture.detectChanges();

      const editorModalDe = fixture.debugElement.query(
        (de) => de.componentInstance && typeof de.componentInstance.onAssessmentTypeChange === 'function'
      );
      expect(editorModalDe).toBeTruthy();

      editorModalDe.componentInstance.onAssessmentTypeChange('COMPREHENSIVE_EXAM');
      fixture.detectChanges();

      const updated = component.activeAssessment();
      expect(updated?.assessmentType).toBe('COMPREHENSIVE_EXAM');
      expect(updated?.type).toBe('COMPREHENSIVE_EXAM');

      const payload = studioService.buildUpdatePayload(updated!, true, false);
      expect(payload['assessment_type']).toBe('COMPREHENSIVE_EXAM');

      editorModalDe.componentInstance.onAssessmentTypeChange('HOMEWORK');
      fixture.detectChanges();
      const hwUpdated = component.activeAssessment();
      expect(hwUpdated?.assessmentType).toBe('HOMEWORK');
      expect(hwUpdated?.isFree).toBeFalse();
      expect(hwUpdated?.requiresTeacherReview).toBeTrue();
    });

    it('should recover open editor modal from sessionStorage even when browser reload flag is false', () => {
      const reloadState = TestBed.inject(UiReloadStateService);
      const targetAsm: AssessmentItem = {
        ...sampleAssessment,
        id: 'asm_session_recover_1',
        titleAr: 'اختبار استعادة الجلسة'
      };
      reloadState.saveViewState('admin_assessment_studio', {
        visibleCount: 8,
        createModalOpen: false,
        editor: {
          assessmentId: targetAsm.id,
          tab: 'QUESTIONS',
          moduleFilterTab: 'ALL',
          editingQuestionId: null,
          isQuestionDrawerOpen: false
        }
      });
      reloadState.markSpaNavigation();
      expect(reloadState.isReloadSession()).toBeFalse();

      const freshFixture = TestBed.createComponent(AssessmentStudioComponent);
      const freshCmp = freshFixture.componentInstance;
      freshFixture.detectChanges();
      freshCmp.assessmentsList.set([targetAsm]);
      freshFixture.detectChanges();

      expect(freshCmp.isEditorOpen()).toBeTrue();
      expect(freshCmp.activeAssessment()?.id).toBe(targetAsm.id);
      expect(freshCmp.editorActiveTab()).toBe('QUESTIONS');

      freshCmp.closeEditor();
      freshFixture.detectChanges();
      const afterClose = reloadState.readSessionViewState<{ editor?: unknown }>('admin_assessment_studio');
      expect(afterClose?.editor ?? null).toBeNull();
      freshFixture.destroy();
    });
  });
});
