import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Subject, Subscription } from 'rxjs';
import { IStagedQuestion } from '@core/models';
import { AssessmentDraftService } from '../../../../core/offline-db/assessment-draft.service';
import { AssessmentItem } from '../assessment-studio.models';
import { AssessmentStudioService } from './assessment-studio.service';
import { AiExtractionApiService } from '../ai-question-extraction-modal/services/ai-extraction-api.service';
import {
  AUTO_PERSIST_WAIT_TIMEOUT_MS,
  AutoPersistSettledResult,
  EditorPersistenceHost,
  runAutoPersistAssessment,
  runSaveAssessmentEditor
} from './assessment-editor-persistence.helper';
import { applyOptionSliceResultToStaged, restoreStagedQuestionSnapshot } from '../ai-question-extraction-modal/services/ai-extraction-media-cache.helper';
import { AiExtractionStagingReviewComponent } from '../ai-question-extraction-modal/ai-extraction-staging-review/ai-extraction-staging-review.component';
import { AiExtractionWizardStore } from '../ai-question-extraction-modal/services/ai-extraction-wizard.store';
import { runInsertSelectedQuestionsFlow } from '../ai-question-extraction-modal/services/ai-extraction-runner.helper';
import { AdminQuestionComposerComponent } from '../../shared/admin-question-composer/admin-question-composer.component';
import { AssessmentStudioCatalogStore } from './assessment-studio-catalog.store';
import { SwrCacheService } from '../../../../core/services/swr-cache.service';
import { reconcileQuestionsWithServerIds } from './assessment-editor-questions.util';
import { validateAssessmentBeforeSaveHelper } from './assessment-studio-validators.helper';
import {
  ExtractionHydrationHost,
  hydrateExtractionSessionHelper
} from './assessment-editor-slicer.helper';
import { AssessmentEditorStore } from './assessment-editor.store';
import { AssessmentEditorModalComponent } from '../assessment-editor-modal/assessment-editor-modal.component';
import { AssessmentQuestionsListComponent } from '../assessment-editor-modal/assessment-questions-list/assessment-questions-list.component';
import { AssessmentScheduleAndModulesComponent } from '../assessment-settings-form/assessment-schedule-and-modules/assessment-schedule-and-modules.component';
import { CmsLocaleSectionsCopyComponent } from '../../leads-and-landing-cms/cms-locale-copy-tab/cms-locale-sections-copy/cms-locale-sections-copy.component';
import { GradePreviewQuizzesTabComponent } from '../../curriculum-studio/grade-student-preview-modal/grade-preview-quizzes-tab/grade-preview-quizzes-tab.component';
import { DEFAULT_ADMIN_CMS_CONFIG } from '../../services/admin-dashboard-data.mappers';
import { buildEmptyAssessmentCreateForm } from '../assessment-studio-drafts.helper';

function createSampleAssessment(): AssessmentItem {
  return {
    id: 'asm_regression_1',
    titleAr: 'اختبار تجريبي',
    titleEn: 'Regression Quiz',
    curriculum: 'EGYPTIAN',
    gradeLevel: 'SEC_3',
    term: 'TERM_1',
    calculatorType: 'NONE',
    referenceSheetUrl: null,
    durationMinutes: 30,
    isMultiModule: false,
    module1TimeMinutes: 35,
    module2TimeMinutes: 35,
    passPercentage: 60,
    maxAttempts: 1,
    isScheduled: false,
    availableFrom: null,
    availableUntil: null,
    isPlacementTest: false,
    requiresTeacherReview: false,
    requiresPassToUnlockNext: true,
    totalPoints: 5,
    isPublished: false,
    submissionsCount: 0,
    questions: [
      {
        id: 'q_1',
        order: 1,
        type: 'MCQ',
        textAr: 'أوجد قيمة x',
        options: ['1', '2', '3', '4'],
        correctOptionIndex: 0,
        points: 5,
        moduleIndex: 1
      }
    ]
  };
}

describe('God-file refactor regression guards', () => {
  it('re-evaluates isDestroyed() dynamically when auto-persist PATCH resolves after destroy', () => {
    let destroyed = false;
    const response$ = new Subject<any>();
    const reconcileSpy = jasmine.createSpy('reconcileServerQuestionIds');
    const deleteDraftSpy = jasmine.createSpy('deleteDraft').and.returnValue(Promise.resolve());
    const lastSavedSpy = jasmine.createSpy('set');

    const apiStub = {
      buildUpdatePayload: () => ({ title_ar: 'اختبار تجريبي' }),
      patchAssessment: () => response$.asObservable()
    } as any;
    const draftStub = {
      lastSavedTimestamp: { set: lastSavedSpy },
      deleteDraft: deleteDraftSpy
    } as any;

    let currentSub: any = null;
    const host: EditorPersistenceHost = {
      isDestroyed: () => destroyed,
      isArabic: () => true,
      isSaving: () => false,
      setSaving: () => {},
      setClosingFromExplicitSave: () => {},
      activeAssessment: () => createSampleAssessment(),
      autoRegradeWarning: () => false,
      hasUnsavedComposerInput: () => true,
      editingQuestionId: () => null,
      saveQuestionWithoutPersist: () => true,
      clearTransientOverlays: () => {},
      setEditorError: () => {},
      setEditorActiveTab: () => {},
      closeEditor: () => {},
      reconcileServerQuestionIds: reconcileSpy,
      onToast: () => {},
      onSavedSuccess: () => {},
      getAutoPersistSub: () => currentSub,
      setAutoPersistSub: (sub) => (currentSub = sub)
    };

    runAutoPersistAssessment(apiStub, draftStub, host, createSampleAssessment());
    destroyed = true;
    response$.next({ data: { questions: [{ _id: 'srv_1' }] } });
    response$.complete();

    expect(reconcileSpy).not.toHaveBeenCalled();
    expect(deleteDraftSpy).toHaveBeenCalledWith('asm_regression_1');
  });

  it('re-evaluates isDestroyed() dynamically before applying async IndexedDB extraction hydration', async () => {
    let destroyed = false;
    let resolveSession!: (value: any) => void;
    const sessionPromise = new Promise<any>((resolve) => {
      resolveSession = resolve;
    });

    const setSessionSpy = jasmine.createSpy('setSessionForAssessment');
    const sessionServiceStub = {
      getSessionSync: () => null,
      mergeLocalAndRemoteSession: () => null,
      getSession: () => sessionPromise,
      toCachedFileSession: (rec: any) => rec
    } as any;

    const asm = createSampleAssessment();
    const host: ExtractionHydrationHost = {
      isDestroyed: () => destroyed,
      isEditorOpen: () => true,
      activeAssessment: () => asm,
      getSessionsMap: () => ({}),
      setSessionForAssessment: setSessionSpy
    };

    hydrateExtractionSessionHelper(sessionServiceStub, host, asm);
    destroyed = true;
    resolveSession({ fileName: 'sheet.pdf' });
    await sessionPromise;
    await Promise.resolve();

    expect(setSessionSpy).not.toHaveBeenCalled();
  });

  it('targets live inline VisualMathEditorComponent when toggling math keyboard after switching to inline-edit', () => {
    TestBed.configureTestingModule({
      imports: [AssessmentEditorModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), AssessmentEditorStore]
    });

    const fixture = TestBed.createComponent(AssessmentEditorModalComponent);
    const component = fixture.componentInstance;
    const store = TestBed.inject(AssessmentEditorStore);

    const asm = createSampleAssessment();
    store.openEditor(asm, 'QUESTIONS', 'SA', 'AMERICAN_CURRICULUM');
    fixture.detectChanges();

    const createEditors = component.visualEditors();
    expect(createEditors.length).toBeGreaterThan(0);
    const createEditorTarget = createEditors[0];
    store.mathKeyboardTarget.set(createEditorTarget);

    component.editQuestion(asm.questions[0]);
    fixture.detectChanges();

    component.toggleMathKeyboard();
    fixture.detectChanges();

    const inlineEditors = component.questionsListRef()?.visualEditors() ?? [];
    expect(inlineEditors.length).toBeGreaterThan(0);
    expect(store.isMathKeyboardOpen()).toBeTrue();
    expect(store.mathKeyboardTarget()).toBe(inlineEditors[0]);
    expect(store.mathKeyboardTarget()).not.toBe(createEditorTarget);
  });

  it('applies display:block host class on all Phase 5B extracted section components for Tailwind space-y spacing', () => {
    TestBed.configureTestingModule({
      imports: [
        AssessmentQuestionsListComponent,
        AssessmentScheduleAndModulesComponent,
        CmsLocaleSectionsCopyComponent,
        GradePreviewQuizzesTabComponent
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), AssessmentEditorStore]
    });

    const qListFixture = TestBed.createComponent(AssessmentQuestionsListComponent);
    qListFixture.componentRef.setInput('assessment', createSampleAssessment());
    qListFixture.detectChanges();
    expect(qListFixture.nativeElement.classList.contains('block')).toBeTrue();

    const schedFixture = TestBed.createComponent(AssessmentScheduleAndModulesComponent);
    schedFixture.componentRef.setInput('formValue', buildEmptyAssessmentCreateForm());
    schedFixture.detectChanges();
    expect(schedFixture.nativeElement.classList.contains('block')).toBeTrue();

    const cmsFixture = TestBed.createComponent(CmsLocaleSectionsCopyComponent);
    cmsFixture.componentRef.setInput('cms', { ...DEFAULT_ADMIN_CMS_CONFIG });
    cmsFixture.componentRef.setInput('locale', 'AR');
    cmsFixture.detectChanges();
    expect(cmsFixture.nativeElement.classList.contains('block')).toBeTrue();

    const quizzesFixture = TestBed.createComponent(GradePreviewQuizzesTabComponent);
    quizzesFixture.detectChanges();
    expect(quizzesFixture.nativeElement.classList.contains('block')).toBeTrue();
  });

  it('reconciles server question IDs without off-by-one shift when middle question is skipped', () => {
    const localQuestions = [
      { id: 'local_1', order: 1, type: 'MCQ' as const, textAr: 'Q1', options: ['1', '2'], correctOptionIndex: 0, points: 1, moduleIndex: 1 as const },
      { id: 'local_2_bad', order: 2, type: 'MCQ' as const, textAr: 'Q2', options: ['1', '2'], correctOptionIndex: 0, points: 1, moduleIndex: 1 as const },
      { id: 'local_3', order: 3, type: 'MCQ' as const, textAr: 'Q3', options: ['1', '2'], correctOptionIndex: 0, points: 1, moduleIndex: 1 as const }
    ];
    const serverQuestions = [{ _id: 'srv_1' }, { _id: 'srv_3' }];
    const { updatedQuestions } = reconcileQuestionsWithServerIds(
      localQuestions,
      serverQuestions,
      null,
      new Set([1])
    );

    expect(updatedQuestions[0].id).toBe('srv_1');
    expect(updatedQuestions[1].id).toBe('local_2_bad');
    expect(updatedQuestions[2].id).toBe('srv_3');
  });

  it('allows partial save when at least one question is valid and surfaces skipped question warning', () => {
    const asm = createSampleAssessment();
    asm.questions = [
      asm.questions[0],
      {
        id: 'q_bad_img',
        order: 2,
        type: 'MCQ',
        textAr: 'سؤال بصورة تالفة',
        questionImageUrl: 'blob:https://spider-math.com/broken',
        options: ['أ', 'ب', 'ج', 'د'],
        correctOptionIndex: 0,
        points: 5,
        moduleIndex: 1
      }
    ];

    expect(validateAssessmentBeforeSaveHelper(asm, true)).toBeNull();

    const response$ = new Subject<any>();
    const closeSpy = jasmine.createSpy('closeEditor');
    const toastSpy = jasmine.createSpy('onToast');
    const errorSpy = jasmine.createSpy('setEditorError');
    const syncSpy = jasmine.createSpy('onSyncItem');
    const reconcileSpy = jasmine.createSpy('reconcileServerQuestionIds');
    const deleteDraftSpy = jasmine.createSpy('deleteDraft').and.returnValue(Promise.resolve());

    const apiStub = {
      validateAssessmentBeforeSave: (a: AssessmentItem, isAr: boolean) =>
        validateAssessmentBeforeSaveHelper(a, isAr),
      buildUpdatePayload: () => ({ title_ar: asm.titleAr, questions: asm.questions }),
      patchAssessment: () => response$.asObservable(),
      invalidateAllCaches: () => {},
      mapDocToAssessmentItem: () => ({ ...asm, questions: [asm.questions[0]] })
    } as any;
    const draftStub = { deleteDraft: deleteDraftSpy } as any;

    let currentSub: any = null;
    const host: EditorPersistenceHost = {
      isDestroyed: () => false,
      isArabic: () => true,
      isSaving: () => false,
      setSaving: () => {},
      setClosingFromExplicitSave: () => {},
      activeAssessment: () => asm,
      autoRegradeWarning: () => false,
      hasUnsavedComposerInput: () => false,
      editingQuestionId: () => null,
      saveQuestionWithoutPersist: () => true,
      clearTransientOverlays: () => {},
      setEditorError: errorSpy,
      setEditorActiveTab: () => {},
      closeEditor: closeSpy,
      reconcileServerQuestionIds: reconcileSpy,
      onSyncItem: syncSpy,
      onToast: toastSpy,
      onSavedSuccess: () => {},
      getAutoPersistSub: () => currentSub,
      setAutoPersistSub: (sub) => (currentSub = sub)
    };

    runSaveAssessmentEditor(apiStub, draftStub, host);
    response$.next({
      success: true,
      data: { _id: asm.id, questions: [{ _id: 'srv_1' }] },
      skipped_questions: [{ index: 1, order: 2, reason: 'صورة السؤال غير صالحة' }],
      saved_questions_count: 1
    });
    response$.complete();

    expect(closeSpy).not.toHaveBeenCalled();
    expect(syncSpy).toHaveBeenCalled();
    expect(reconcileSpy).toHaveBeenCalledWith(asm.id, [{ _id: 'srv_1' }], new Set([1]));
    expect(deleteDraftSpy).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalled();
    expect(toastSpy).toHaveBeenCalledWith(jasmine.objectContaining({ type: 'warning' }));
  });

  it('waits for in-flight autoPersist PATCH before manual save and uses fresh updatedAt to prevent self-409', () => {
    const autoPersist$ = new Subject<Record<string, unknown>>();
    const manualSave$ = new Subject<Record<string, unknown>>();
    let liveAsm: AssessmentItem = { ...createSampleAssessment(), updatedAt: '2026-12-23T10:00:00.000Z' };
    const sentPayloads: Array<{ isExplicit: boolean; expected: unknown }> = [];
    let currentSub: Subscription | null = null;
    let settledCb: ((r: AutoPersistSettledResult) => void) | null = null;
    const savedSuccessSpy = jasmine.createSpy('onSavedSuccess');
    const closeSpy = jasmine.createSpy('closeEditor');

    const apiStub = {
      validateAssessmentBeforeSave: () => null,
      buildUpdatePayload: (a: AssessmentItem) => ({ expected_updated_at: a.updatedAt, questions: a.questions }),
      patchAssessment: (_id: string, payload: Record<string, unknown>, isExplicit: boolean) => {
        sentPayloads.push({ isExplicit, expected: payload['expected_updated_at'] });
        return isExplicit ? manualSave$.asObservable() : autoPersist$.asObservable();
      },
      invalidateAllCaches: () => {},
      mapDocToAssessmentItem: (doc: { updatedAt?: string }) => ({ ...liveAsm, updatedAt: doc.updatedAt })
    } as unknown as AssessmentStudioService;
    const draftStub = {
      lastSavedTimestamp: { set: () => {} },
      deleteDraft: () => Promise.resolve()
    } as unknown as AssessmentDraftService;

    const host: EditorPersistenceHost = {
      isDestroyed: () => false,
      isArabic: () => true,
      isSaving: () => false,
      setSaving: () => {},
      setClosingFromExplicitSave: () => {},
      activeAssessment: () => liveAsm,
      autoRegradeWarning: () => false,
      hasUnsavedComposerInput: () => false,
      editingQuestionId: () => null,
      saveQuestionWithoutPersist: () => true,
      clearTransientOverlays: () => {},
      setEditorError: () => {},
      setEditorActiveTab: () => {},
      closeEditor: closeSpy,
      reconcileServerQuestionIds: () => {},
      updateServerUpdatedAt: (_id, updatedAt) => {
        liveAsm = { ...liveAsm, updatedAt };
      },
      onToast: () => {},
      onSavedSuccess: savedSuccessSpy,
      getAutoPersistSub: () => currentSub,
      setAutoPersistSub: (sub) => (currentSub = sub),
      getOnAutoPersistSettled: () => settledCb,
      setOnAutoPersistSettled: (cb) => (settledCb = cb)
    };

    runAutoPersistAssessment(apiStub, draftStub, host, liveAsm);
    expect(sentPayloads.length).toBe(1);

    // Clicking Save Changes while autoPersist is still in flight MUST NOT unsubscribe or send stale T0
    runSaveAssessmentEditor(apiStub, draftStub, host);
    expect(currentSub!.closed).toBeFalse();
    expect(sentPayloads.length).toBe(1);

    // Server finishes autoPersist and bumps updatedAt to T1
    autoPersist$.next({ data: { _id: liveAsm.id, updatedAt: '2026-12-23T10:00:08.000Z', questions: [{ _id: 'srv_q1' }] } });
    autoPersist$.complete();

    // Manual save fires right after with fresh T1 updatedAt (no self-409!)
    expect(sentPayloads.length).toBe(2);
    expect(sentPayloads[1]).toEqual({ isExplicit: true, expected: '2026-12-23T10:00:08.000Z' });

    manualSave$.next({ data: { _id: liveAsm.id, updatedAt: '2026-12-23T10:00:09.000Z', questions: [{ _id: 'srv_q1' }] } });
    manualSave$.complete();
    expect(closeSpy).toHaveBeenCalled();
    expect(savedSuccessSpy).toHaveBeenCalled();
  });

  it('aborts manual save with 409 error when in-flight autoPersist hits a real conflict from another device', () => {
    const autoPersist$ = new Subject<Record<string, unknown>>();
    let currentSub: Subscription | null = null;
    let settledCb: ((r: AutoPersistSettledResult) => void) | null = null;
    const errorSpy = jasmine.createSpy('setEditorError');
    const patchCalls: boolean[] = [];

    const apiStub = {
      validateAssessmentBeforeSave: () => null,
      buildUpdatePayload: () => ({ title_ar: 'اختبار' }),
      patchAssessment: (_id: string, _payload: Record<string, unknown>, isExplicit: boolean) => {
        patchCalls.push(isExplicit);
        return autoPersist$.asObservable();
      },
      extractHttpError: (_err: unknown, fallback: string) => fallback
    } as unknown as AssessmentStudioService;
    const draftStub = {
      lastSavedTimestamp: { set: () => {} },
      deleteDraft: () => Promise.resolve()
    } as unknown as AssessmentDraftService;

    const host: EditorPersistenceHost = {
      isDestroyed: () => false,
      isArabic: () => true,
      isSaving: () => false,
      setSaving: () => {},
      setClosingFromExplicitSave: () => {},
      activeAssessment: () => createSampleAssessment(),
      autoRegradeWarning: () => false,
      hasUnsavedComposerInput: () => false,
      editingQuestionId: () => null,
      saveQuestionWithoutPersist: () => true,
      clearTransientOverlays: () => {},
      setEditorError: errorSpy,
      setEditorActiveTab: () => {},
      closeEditor: () => {},
      reconcileServerQuestionIds: () => {},
      onToast: () => {},
      onSavedSuccess: () => {},
      getAutoPersistSub: () => currentSub,
      setAutoPersistSub: (sub) => (currentSub = sub),
      getOnAutoPersistSettled: () => settledCb,
      setOnAutoPersistSettled: (cb) => (settledCb = cb)
    };

    runAutoPersistAssessment(apiStub, draftStub, host, createSampleAssessment());
    runSaveAssessmentEditor(apiStub, draftStub, host);
    autoPersist$.error({ status: 409 });

    expect(patchCalls).toEqual([false]);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('updates open editor updatedAt after partial save so fixing a skipped question does not trigger 409', () => {
    const asm = createSampleAssessment();
    asm.updatedAt = '2026-12-23T10:00:00.000Z';
    const response$ = new Subject<Record<string, unknown>>();
    const updateUpdatedAtSpy = jasmine.createSpy('updateServerUpdatedAt');
    const apiStub = {
      validateAssessmentBeforeSave: () => null,
      buildUpdatePayload: () => ({ title_ar: asm.titleAr }),
      patchAssessment: () => response$.asObservable(),
      invalidateAllCaches: () => {},
      mapDocToAssessmentItem: (d: { updatedAt?: string }) => ({ ...asm, updatedAt: d.updatedAt, questions: [asm.questions[0]] })
    } as unknown as AssessmentStudioService;
    const host: EditorPersistenceHost = {
      isDestroyed: () => false,
      isArabic: () => true,
      isSaving: () => false,
      setSaving: () => {},
      setClosingFromExplicitSave: () => {},
      activeAssessment: () => asm,
      autoRegradeWarning: () => false,
      hasUnsavedComposerInput: () => false,
      editingQuestionId: () => null,
      saveQuestionWithoutPersist: () => true,
      clearTransientOverlays: () => {},
      setEditorError: () => {},
      setEditorActiveTab: () => {},
      closeEditor: () => {},
      reconcileServerQuestionIds: () => {},
      updateServerUpdatedAt: updateUpdatedAtSpy,
      onToast: () => {},
      onSavedSuccess: () => {},
      getAutoPersistSub: () => null,
      setAutoPersistSub: () => {}
    };

    runSaveAssessmentEditor(apiStub, { deleteDraft: () => Promise.resolve() } as unknown as AssessmentDraftService, host);
    response$.next({
      success: true,
      data: { _id: asm.id, updatedAt: '2026-12-23T10:05:00.000Z', questions: [{ _id: 'srv_1' }] },
      skipped_questions: [{ index: 1, order: 2, reason: 'invalid' }],
      saved_questions_count: 1
    });
    response$.complete();

    expect(updateUpdatedAtSpy).toHaveBeenCalledWith(asm.id, '2026-12-23T10:05:00.000Z');
  });

  it('always fetches assessments from server in AssessmentStudioCatalogStore even with warm cache', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), AssessmentStudioCatalogStore]
    });
    const catalogStore = TestBed.inject(AssessmentStudioCatalogStore);
    const studioService = TestBed.inject(AssessmentStudioService);
    const swrCache = TestBed.inject(SwrCacheService);
    const staleAsm = { ...createSampleAssessment(), titleAr: 'قديم من الكاش' };
    swrCache.set('admin_asm_EGYPTIAN_SEC_3_TERM_1', [staleAsm]);

    const fetchSpy = spyOn(studioService, 'fetchAssessments').and.callFake(() => {
      const s = new Subject<{ success: boolean; data: Record<string, unknown>[] }>();
      queueMicrotask(() => {
        s.next({
          success: true,
          data: [{ _id: 'srv_fresh', title_ar: 'جديد من السيرفر', curriculum: 'EGYPTIAN', grade_level: 'SEC_3', academic_term: 'TERM_1', questions: [] }]
        });
        s.complete();
      });
      return s.asObservable();
    });

    catalogStore.selectedCurriculum.set('EGYPTIAN');
    catalogStore.selectedGrade.set('SEC_3');
    catalogStore.selectedTerm.set('TERM_1');
    catalogStore.loadAssessments(false);

    expect(fetchSpy).toHaveBeenCalledWith('EGYPTIAN', 'SEC_3', 'TERM_1');
    expect(swrCache.get('admin_asm_EGYPTIAN_SEC_3_TERM_1', 0)).toBeNull();
    return Promise.resolve().then(() => {
      expect(catalogStore.assessmentsList()[0]?.titleAr).toBe('جديد من السيرفر');
    });
  });

  it('keeps image preview, crop button, and delete visible when hideQuestionImageInput is enabled on an imaged question', () => {
    TestBed.configureTestingModule({
      imports: [AdminQuestionComposerComponent]
    });
    const fixture = TestBed.createComponent(AdminQuestionComposerComponent);
    fixture.componentRef.setInput('hideQuestionImageInput', true);
    fixture.componentRef.setInput('cachedFilePageNumber', 4);
    fixture.componentRef.setInput('draft', {
      type: 'MCQ',
      textAr: 'سؤال مع صورة',
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/spider-math-questions/q1.webp',
      options: ['1', '2', '3', '4'],
      correctIndex: 0,
      acceptedAnswers: [''],
      points: 2,
      moduleIndex: 1,
      youtubeUrl: '',
      solutionType: 'VIDEO'
    });
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('[data-testid="composer-image-section"]') as HTMLElement;
    const uploaderWrap = fixture.nativeElement.querySelector('[data-testid="composer-image-uploader-wrap"]') as HTMLElement;
    const cropBtn = fixture.nativeElement.querySelector('[data-testid="composer-question-image-crop-btn"]') as HTMLElement;
    expect(section.style.display).not.toBe('none');
    expect(uploaderWrap.style.display).toBe('none');
    expect(cropBtn).not.toBeNull();
  });

  it('keeps manual file crop button visible even when hideQuestionImageInput is enabled and question has no image yet', () => {
    TestBed.configureTestingModule({
      imports: [AdminQuestionComposerComponent]
    });
    const fixture = TestBed.createComponent(AdminQuestionComposerComponent);
    fixture.componentRef.setInput('hideQuestionImageInput', true);
    fixture.componentRef.setInput('cachedFilePageNumber', 2);
    fixture.componentRef.setInput('draft', {
      type: 'MCQ',
      textAr: 'سؤال بدون صورة بعد',
      imageUrl: null,
      options: ['1', '2', '3', '4'],
      correctIndex: 0,
      acceptedAnswers: [''],
      points: 2,
      moduleIndex: 1,
      youtubeUrl: '',
      solutionType: 'VIDEO'
    });
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('[data-testid="composer-image-section"]') as HTMLElement;
    const uploaderWrap = fixture.nativeElement.querySelector('[data-testid="composer-image-uploader-wrap"]') as HTMLElement;
    const manualSliceBtn = fixture.nativeElement.querySelector('[data-testid="composer-manual-slice-btn"]') as HTMLElement;
    expect(section.style.display).not.toBe('none');
    expect(uploaderWrap.style.display).toBe('none');
    expect(manualSliceBtn).not.toBeNull();
  });

  it('renders crop button for auto-cropped MCQ option images, applies option slice, and triggers upload on insert', async () => {
    TestBed.configureTestingModule({
      imports: [AiExtractionStagingReviewComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), AiExtractionWizardStore]
    });
    const fixture = TestBed.createComponent(AiExtractionStagingReviewComponent);
    const store = fixture.debugElement.injector.get(AiExtractionWizardStore);
    const stagedQ: IStagedQuestion = {
      id: 'st_opt_1',
      checked: true,
      question_text: 'Choose graph',
      type: 'MCQ',
      options: ['', '', '', ''],
      localOptionCropPreviewUrls: ['data:image/webp;base64,OPT_A', null, null, null],
      correct_option_index: 0,
      points: 2,
      has_geometry_diagram: false,
      originalSnapshot: {
        type: 'MCQ',
        question_text: 'Choose graph',
        options: ['', '', '', ''],
        localOptionCropPreviewUrls: ['data:image/webp;base64,OPT_A', null, null, null],
        correct_option_index: 0,
        points: 2,
        has_geometry_diagram: false
      }
    };
    store.stagedQuestions.set([stagedQ]);
    fixture.detectChanges();

    let emittedPayload: { question: IStagedQuestion; index: number } | null = null;
    fixture.componentInstance.openOptionSlicerRequested.subscribe((ev) => (emittedPayload = ev));
    const optCropBtn = fixture.nativeElement.querySelector('[data-testid="staged-option-image-crop-btn"]') as HTMLButtonElement;
    expect(optCropBtn).not.toBeNull();
    optCropBtn.click();
    expect(emittedPayload!.index).toBe(0);

    const slicedBlob = new Blob(['opt'], { type: 'image/webp' });
    const stagedWithBoxes: IStagedQuestion = {
      ...stagedQ,
      option_boxes_2d: [[100, 100, 200, 200], null, null, null],
      originalSnapshot: {
        ...stagedQ.originalSnapshot!,
        option_boxes_2d: [[100, 100, 200, 200], null, null, null]
      }
    };
    const updatedList = applyOptionSliceResultToStaged([stagedWithBoxes], 'st_opt_1', 0, {
      imageUrl: 'data:image/webp;base64,NEW_A',
      blob: slicedBlob,
      dataUrl: 'data:image/webp;base64,NEW_A',
      sizeKb: 10,
      width: 100,
      height: 80,
      box_2d: [10, 20, 30, 40]
    });
    expect(updatedList[0].option_boxes_2d?.[0]).toEqual([10, 20, 30, 40]);
    expect(fixture.componentInstance.isQuestionModified(updatedList[0])).toBeTrue();
    const restored = restoreStagedQuestionSnapshot(updatedList, 'st_opt_1');
    expect(restored.updated[0].localOptionCropPreviewUrls?.[0]).toBe('data:image/webp;base64,OPT_A');
    expect(restored.updated[0].option_boxes_2d?.[0]).toEqual([100, 100, 200, 200]);

    const fallbackCropped = applyOptionSliceResultToStaged([stagedWithBoxes], 'st_opt_1', 0, {
      imageUrl: 'data:image/webp;base64,FALLBACK_A',
      blob: slicedBlob,
      dataUrl: 'data:image/webp;base64,FALLBACK_A',
      sizeKb: 10,
      width: 100,
      height: 80,
      box_2d: [5, 5, 50, 50]
    }, false);
    expect(fallbackCropped[0].option_boxes_2d).toBeUndefined();

    let optionImageEmitted = false;
    fixture.componentInstance.optionImageChanged.subscribe(() => (optionImageEmitted = true));
    fixture.componentInstance.onStagedOptionImageUploaded(stagedQ, 0, null);
    expect(optionImageEmitted).toBeTrue();

    // Verify runInsertSelectedQuestionsFlow calls prepareQuestionsForInsertion for option-only crops
    const prepareSpy = jasmine.createSpy('prepareQuestionsForInsertion').and.resolveTo([]);
    const syncSpy = jasmine.createSpy('buildFinalQuestionsSync').and.returnValue([]);
    store.stagedQuestions.set(updatedList);
    await runInsertSelectedQuestionsFlow({
      store,
      extractionApi: {
        prepareQuestionsForInsertion: prepareSpy,
        buildFinalQuestionsSync: syncSpy
      } as unknown as AiExtractionApiService,
      isArabic: () => true,
      curriculum: () => 'EGYPTIAN',
      gradeLevel: () => 'SEC_3',
      isMultiModule: () => false,
      getPdfViewer: () => undefined,
      cachePageCanvas: () => {},
      setCanvasPageNumber: () => {},
      persistPage: () => {},
      emitFileSession: () => {},
      persistState: () => {},
      useFileForManualSlicing: () => {},
      emitQuestionsExtracted: () => {},
      closeModal: () => {}
    });
    expect(prepareSpy).toHaveBeenCalled();
    expect(syncSpy).not.toHaveBeenCalled();
  });

  it('recovers from hung autoPersist wait timeout and ignores in-flight autoPersist from another assessment', () => {
    jasmine.clock().install();
    try {
      const asmA = createSampleAssessment();
      const asmB = { ...createSampleAssessment(), id: 'asm_other_B' };
      const hanging$ = new Subject<Record<string, unknown>>();
      const patchCalls: string[] = [];
      const savingStates: boolean[] = [];
      const errors: string[] = [];
      let currentSub: Subscription | null = null;
      let currentAutoId: string | null = null;
      let settledCb: ((r: AutoPersistSettledResult) => void) | null = null;
      let waitTimer: ReturnType<typeof setTimeout> | null = null;
      let activeAsm = asmA;

      const apiStub = {
        validateAssessmentBeforeSave: () => null,
        buildUpdatePayload: () => ({ title_ar: activeAsm.titleAr }),
        patchAssessment: (id: string) => {
          patchCalls.push(id);
          return id === asmA.id ? hanging$.asObservable() : new Subject<Record<string, unknown>>().asObservable();
        },
        invalidateAllCaches: () => {},
        extractHttpError: (_e: unknown, fb: string) => fb,
        mapDocToAssessmentItem: () => activeAsm
      } as unknown as AssessmentStudioService;

      const host: EditorPersistenceHost = {
        isDestroyed: () => false,
        isArabic: () => true,
        isSaving: () => false,
        setSaving: (v) => savingStates.push(v),
        setClosingFromExplicitSave: () => {},
        activeAssessment: () => activeAsm,
        autoRegradeWarning: () => false,
        hasUnsavedComposerInput: () => false,
        editingQuestionId: () => null,
        saveQuestionWithoutPersist: () => true,
        clearTransientOverlays: () => {},
        setEditorError: (m) => { if (m) errors.push(m); },
        setEditorActiveTab: () => {},
        closeEditor: () => {},
        reconcileServerQuestionIds: () => {},
        onToast: () => {},
        onSavedSuccess: () => {},
        getAutoPersistSub: () => currentSub,
        setAutoPersistSub: (s) => (currentSub = s),
        getAutoPersistAssessmentId: () => currentAutoId,
        setAutoPersistAssessmentId: (id) => (currentAutoId = id),
        getOnAutoPersistSettled: () => settledCb,
        setOnAutoPersistSettled: (cb) => (settledCb = cb),
        setAutoPersistWaitTimer: (t) => {
          if (waitTimer !== null) clearTimeout(waitTimer);
          waitTimer = t;
        }
      };

      const draftStub = { lastSavedTimestamp: { set: () => {} }, deleteDraft: () => Promise.resolve() } as unknown as AssessmentDraftService;

      runAutoPersistAssessment(apiStub, draftStub, host, asmA);
      activeAsm = asmB;
      runSaveAssessmentEditor(apiStub, draftStub, host);
      expect(patchCalls).toEqual([asmA.id, asmB.id]);

      activeAsm = asmA;
      runSaveAssessmentEditor(apiStub, draftStub, host);
      expect(patchCalls).toEqual([asmA.id, asmB.id]);
      jasmine.clock().tick(AUTO_PERSIST_WAIT_TIMEOUT_MS + 10);
      expect(savingStates[savingStates.length - 1]).toBeFalse();
      expect(errors.length).toBeGreaterThan(0);
      expect(patchCalls).toEqual([asmA.id, asmB.id]);
      expect(settledCb).toBeNull();
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
