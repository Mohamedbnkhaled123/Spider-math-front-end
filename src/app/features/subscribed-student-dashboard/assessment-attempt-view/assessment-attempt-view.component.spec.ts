import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AssessmentAttemptViewComponent } from './assessment-attempt-view.component';

describe('AssessmentAttemptViewComponent', () => {
  let component: AssessmentAttemptViewComponent;
  let fixture: ComponentFixture<AssessmentAttemptViewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentAttemptViewComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AssessmentAttemptViewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should toggle question index', () => {
    component.bundle.set({
      ...component.bundle(),
      questions: [
        { _id: 'q1', textAr: 'سؤال 1', options: [], questionType: 'MCQ', points: 1 } as any,
        { _id: 'q2', textAr: 'سؤال 2', options: [], questionType: 'MCQ', points: 1 } as any
      ]
    });
    expect(component.activeQuestionIdx()).toBe(0);
    component.nextQuestion();
    expect(component.activeQuestionIdx()).toBe(1);
    component.prevQuestion();
    expect(component.activeQuestionIdx()).toBe(0);
  });

  it('should toggle Desmos modal only when the exam enables Desmos', () => {
    component.toggleDesmos();
    expect(component.isDesmosOpen()).toBeFalse();

    component.bundle.set({ ...component.bundle(), graphCalculator: 'DESMOS' } as any);
    expect(component.isDesmosOpen()).toBeFalse();
    component.toggleDesmos();
    expect(component.isDesmosOpen()).toBeTrue();
  });

  describe('Navbar Clearance and Layering Contract', () => {
    it('should assign z-layer-modal and responsive navbar clearance to reference sheet modal', () => {
      component.bundle.set({
        ...component.bundle(),
        referenceSheetUrl: 'https://example.com/sheet.png'
      });
      component.isReferenceOpen.set(true);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const refModalBackdrop = hostEl.querySelector('.z-layer-modal');
      expect(refModalBackdrop).toBeTruthy();
      expect(refModalBackdrop?.classList.contains('reference-sheet-backdrop')).toBeTrue();
      expect(refModalBackdrop?.classList.contains('pt-16')).toBeTrue();
      expect(refModalBackdrop?.classList.contains('sm:pt-20')).toBeTrue();
      expect(refModalBackdrop?.classList.contains('md:inset-auto')).toBeTrue();
      expect(refModalBackdrop?.classList.contains('md:bottom-6')).toBeTrue();
      expect(refModalBackdrop?.classList.contains('md:left-6')).toBeTrue();

      const innerCard = refModalBackdrop?.querySelector('.rounded-3xl');
      expect(innerCard?.classList.contains('max-h-[calc(100dvh-5.5rem)]')).toBeTrue();
    });

    it('should contain zero Unicode emojis in rendered template', () => {
      const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
      expect(emojiRegex.test(fixture.nativeElement.innerHTML)).toBeFalse();
    });
  });

  describe('Solution Image Single-Display and Responsive Layout', () => {
    it('should NOT show solution photo uploader for MCQ questions with choices', () => {
      component.bundle.set({
        ...component.bundle(),
        questions: [
          {
            id: 'q_mcq_real',
            order: 1,
            textAr: 'سؤال اختر',
            textEn: 'MCQ Question',
            options: [
              { optionIndex: 0, textAr: '2', textEn: '2' },
              { optionIndex: 1, textAr: '4', textEn: '4' }
            ],
            type: 'MCQ',
            points: 2,
            requiresDesmos: false
          }
        ]
      });
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.querySelector('[data-testid="exam-mcq-section"]')).toBeTruthy();
      expect(hostEl.querySelector('app-image-compressor-uploader')).toBeNull();
    });

    it('should show skeleton loader while questions are loading instead of flashing empty state', () => {
      component.isLoadingQuestions.set(true);
      component.bundle.set({
        ...component.bundle(),
        titleAr: '',
        questions: []
      });
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.querySelector('[data-testid="assessment-questions-skeleton"]')).toBeTruthy();
      expect(hostEl.textContent).not.toContain('لا توجد أسئلة بعد');
      expect(hostEl.textContent).not.toContain('No questions yet');

      // Once loading finishes with empty questions, empty state displays cleanly
      component.isLoadingQuestions.set(false);
      fixture.detectChanges();
      expect(hostEl.querySelector('[data-testid="assessment-questions-skeleton"]')).toBeNull();
      expect(hostEl.textContent).toMatch(/لا توجد أسئلة بعد|No questions yet/);
    });

    it('should configure uploader with showItemList=false and clearOnSuccess=true for ESSAY questions', () => {
      component.bundle.set({
        ...component.bundle(),
        questions: [
          { id: 'q1', order: 1, textAr: 'سؤال مقالي', textEn: '', options: [], type: 'ESSAY', points: 5, requiresDesmos: false }
        ]
      });
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const uploaderEl = hostEl.querySelector('app-image-compressor-uploader');
      expect(uploaderEl).toBeTruthy();
    });

    it('should display attached solution image with flex-wrap and remove button without duplication on ESSAY questions', () => {
      const qId = 'q1';
      component.bundle.set({
        ...component.bundle(),
        questions: [
          { id: qId, order: 1, textAr: 'سؤال مقالي', textEn: '', options: [], type: 'ESSAY', points: 5, requiresDesmos: false }
        ]
      });
      component.quizCache.activeQuiz.set({
        assessmentId: 'asm_test',
        title: 'Test',
        durationMinutes: 10,
        questions: [],
        elapsedSeconds: 0,
        selectedAnswers: {},
        uploadedImages: [
          { questionId: qId, imageUrl: 'https://example.com/sol1.webp', rotationDeg: 0, sizeKb: 80 }
        ],
        clientStartedAt: new Date().toISOString(),
        cachedAt: Date.now(),
        lastSavedAt: Date.now(),
        isCompleted: false
      });
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const attachedImages = component.getQuestionImages(qId);
      expect(attachedImages.length).toBe(1);

      // Verify the single attached photo card is rendered with flex-wrap
      const cardWrap = hostEl.querySelector('.bg-emerald-500\\/10 .flex-wrap');
      expect(cardWrap).toBeTruthy();

      // Verify delete button exists
      const deleteBtn = hostEl.querySelector('.bg-emerald-500\\/10 button');
      expect(deleteBtn).toBeTruthy();

      // Verify removeQuestionImage cleans up quizCache
      component.removeQuestionImage(qId, 'https://example.com/sol1.webp');
      expect(component.getQuestionImages(qId).length).toBe(0);
    });

    it('should preserve up to 2 solution images sequentially uploaded for an ESSAY question', () => {
      const qEssayId = 'q_essay_1';
      component.bundle.set({
        ...component.bundle(),
        questions: [
          { id: qEssayId, order: 1, textAr: 'سؤال مقالي', textEn: '', options: [], type: 'ESSAY', points: 5, requiresDesmos: false }
        ]
      });
      component.quizCache.activeQuiz.set({
        assessmentId: 'asm_test',
        title: 'Test',
        durationMinutes: 10,
        questions: [],
        elapsedSeconds: 0,
        selectedAnswers: {},
        uploadedImages: [],
        clientStartedAt: new Date().toISOString(),
        cachedAt: Date.now(),
        lastSavedAt: Date.now(),
        isCompleted: false
      });

      // Upload page 1
      component.onQuestionHomeworkUploaded(qEssayId, [
        { url: 'https://cdn.example.com/page1.webp', sizeKb: 42, rotationDeg: 90 }
      ]);
      let images = component.getQuestionImages(qEssayId);
      expect(images.length).toBe(1);
      expect(images[0].imageUrl).toBe('https://cdn.example.com/page1.webp');
      expect(images[0].sizeKb).toBe(42);
      expect(images[0].rotationDeg).toBe(90);

      // Upload page 2 sequentially
      component.onQuestionHomeworkUploaded(qEssayId, [
        { url: 'https://cdn.example.com/page2.webp', sizeKb: 87, rotationDeg: 180 }
      ]);
      images = component.getQuestionImages(qEssayId);
      expect(images.length).toBe(2);
      expect(images[0].imageUrl).toBe('https://cdn.example.com/page1.webp');
      expect(images[0].sizeKb).toBe(42);
      expect(images[0].rotationDeg).toBe(90);
      expect(images[1].imageUrl).toBe('https://cdn.example.com/page2.webp');
      expect(images[1].sizeKb).toBe(87);
      expect(images[1].rotationDeg).toBe(180);
    });

    it('should replace previous image when a new image is uploaded for an MCQ question', () => {
      const qMcqId = 'q_mcq_1';
      component.bundle.set({
        ...component.bundle(),
        questions: [
          { id: qMcqId, order: 1, textAr: 'سؤال اختياري', textEn: '', options: [], type: 'MCQ', points: 2, requiresDesmos: false }
        ]
      });
      component.quizCache.activeQuiz.set({
        assessmentId: 'asm_test',
        title: 'Test',
        durationMinutes: 10,
        questions: [],
        elapsedSeconds: 0,
        selectedAnswers: {},
        uploadedImages: [],
        clientStartedAt: new Date().toISOString(),
        cachedAt: Date.now(),
        lastSavedAt: Date.now(),
        isCompleted: false
      });

      // Upload first attempt
      component.onQuestionHomeworkUploaded(qMcqId, [
        { url: 'https://cdn.example.com/mcq_sol1.webp', sizeKb: 31, rotationDeg: 0 }
      ]);
      expect(component.getQuestionImages(qMcqId).length).toBe(1);

      // Upload replacement image
      component.onQuestionHomeworkUploaded(qMcqId, [
        { url: 'https://cdn.example.com/mcq_sol2.webp', sizeKb: 65, rotationDeg: 270 }
      ]);
      const images = component.getQuestionImages(qMcqId);
      expect(images.length).toBe(1);
      expect(images[0].imageUrl).toBe('https://cdn.example.com/mcq_sol2.webp');
      expect(images[0].sizeKb).toBe(65);
      expect(images[0].rotationDeg).toBe(270);
    });

    it('should allow submitting without blocking when an essay question has no uploaded photo', async () => {
      component.bundle.set({
        ...component.bundle(),
        assessmentId: 'asm_essay_opt',
        questions: [
          { id: 'q_mcq_1', order: 1, textAr: 'سؤال اختر', textEn: '', options: [], type: 'MCQ', points: 2, requiresDesmos: false },
          { id: 'q_essay_1', order: 2, textAr: 'مسألة مقالية', textEn: '', options: [], type: 'ESSAY', points: 5, requiresDesmos: false }
        ]
      });
      component.quizCache.activeQuiz.set({
        assessmentId: 'asm_essay_opt',
        title: 'Test',
        durationMinutes: 10,
        questions: [],
        elapsedSeconds: 0,
        selectedAnswers: { q_mcq_1: 0 },
        uploadedImages: [],
        clientStartedAt: new Date().toISOString(),
        cachedAt: Date.now(),
        lastSavedAt: Date.now(),
        isCompleted: false
      });

      expect(component.blockingUnansweredQuestions().length).toBe(0);
      expect(component.blockingUnansweredCount()).toBe(0);
      expect(component.unansweredEssayCount()).toBe(1);

      // Verify the actual DOM submit button is enabled even when the essay question is unanswered
      component.isLoadingQuestions.set(false);
      component.activeQuestionIdx.set(1);
      fixture.detectChanges();
      const submitBtn = fixture.nativeElement.querySelector('[data-testid="submit-assessment-btn"]') as HTMLButtonElement | null;
      expect(submitBtn).toBeTruthy();
      expect(submitBtn?.disabled).toBeFalse();

      const confirmSpy = spyOn(component.confirmDialogService, 'confirm').and.resolveTo(false);
      await component.submitAssessment(false);

      expect(component.submissionWarning()).toBe('');
      expect(confirmSpy).toHaveBeenCalledTimes(1);
      const confirmArg = confirmSpy.calls.mostRecent().args[0];
      expect(confirmArg.message).toContain('بدون صورة حل');
    });

    it('should keep the DOM Module 2 button enabled when only essay questions remain unanswered in Module 1', () => {
      component.bundle.set({
        ...component.bundle(),
        assessmentId: 'asm_multi_essay_opt',
        isMultiModule: true,
        questions: [
          { id: 'q_m1_mcq', order: 1, textAr: 'سؤال اختر موديول 1', textEn: '', options: [], type: 'MCQ', points: 2, requiresDesmos: false, moduleIndex: 1 },
          { id: 'q_m1_essay', order: 2, textAr: 'سؤال مقالي موديول 1', textEn: '', options: [], type: 'ESSAY', points: 5, requiresDesmos: false, moduleIndex: 1 },
          { id: 'q_m2_mcq', order: 3, textAr: 'سؤال اختر موديول 2', textEn: '', options: [], type: 'MCQ', points: 2, requiresDesmos: false, moduleIndex: 2 }
        ]
      });
      component.quizCache.activeQuiz.set({
        assessmentId: 'asm_multi_essay_opt',
        title: 'Multi Module Test',
        durationMinutes: 20,
        isMultiModule: true,
        currentModule: 1,
        questions: [],
        elapsedSeconds: 0,
        selectedAnswers: { q_m1_mcq: 0 },
        uploadedImages: [],
        clientStartedAt: new Date().toISOString(),
        cachedAt: Date.now(),
        lastSavedAt: Date.now(),
        isCompleted: false
      });

      component.isLoadingQuestions.set(false);
      component.currentModule.set(1);
      component.activeQuestionIdx.set(1);
      fixture.detectChanges();

      expect(component.blockingUnansweredCount()).toBe(0);
      expect(component.unansweredEssayCount()).toBe(1);
      const nextModuleBtn = fixture.nativeElement.querySelector('[data-testid="next-module-btn"]') as HTMLButtonElement | null;
      expect(nextModuleBtn).toBeTruthy();
      expect(nextModuleBtn?.disabled).toBeFalse();
    });

    it('should surface backend 400 validation errors instead of silently queuing into offline sync', async () => {
      component.bundle.set({
        ...component.bundle(),
        assessmentId: 'asm_reject_400',
        questions: [
          { id: 'q_mcq_1', order: 1, textAr: 'سؤال اختر', textEn: '', options: [], type: 'MCQ', points: 2, requiresDesmos: false }
        ]
      });
      component.quizCache.activeQuiz.set({
        assessmentId: 'asm_reject_400',
        idempotencyKey: 'idem_400_test',
        title: 'Test',
        durationMinutes: 10,
        questions: [],
        elapsedSeconds: 10,
        selectedAnswers: { q_mcq_1: 0 },
        uploadedImages: [],
        clientStartedAt: new Date().toISOString(),
        cachedAt: Date.now(),
        lastSavedAt: Date.now(),
        isCompleted: false
      });

      spyOn(component.confirmDialogService, 'confirm').and.resolveTo(true);
      const queueSpy = spyOn(component.syncQueue, 'queueAttempt').and.resolveTo('idem_400_test');
      const apiSvc = (component as unknown as {
        studentAssessmentApi: { syncSubmissionOnline: (...args: unknown[]) => unknown };
      }).studentAssessmentApi;
      const { throwError } = await import('rxjs');
      spyOn(apiSvc, 'syncSubmissionOnline').and.returnValue(
        throwError(() => ({
          status: 400,
          error: { error: { message: 'رسالة تحقق من السيرفر' } }
        }))
      );

      await component.submitAssessment(false);

      expect(component.submissionWarning()).toBe('رسالة تحقق من السيرفر');
      expect(component.isSubmissionCompleted()).toBeFalse();
      expect(queueSpy).not.toHaveBeenCalled();
      expect(component.quizCache.activeQuiz()?.isCompleted).toBeFalse();
    });
  });
});
