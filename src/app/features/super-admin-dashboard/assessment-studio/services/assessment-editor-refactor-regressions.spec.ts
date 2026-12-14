import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Subject } from 'rxjs';
import { AssessmentItem } from '../assessment-studio.models';
import {
  EditorPersistenceHost,
  runAutoPersistAssessment
} from './assessment-editor-persistence.helper';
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
});
