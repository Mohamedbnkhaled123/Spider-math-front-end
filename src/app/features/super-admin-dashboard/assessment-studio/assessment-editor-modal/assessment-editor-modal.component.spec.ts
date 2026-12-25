import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AssessmentEditorStore } from '../services/assessment-editor.store';
import { AssessmentEditorModalComponent } from './assessment-editor-modal.component';
import { MOCK_ASSESSMENT_ITEM } from '../../../../testing/component-spec-fixtures.util';

describe('AssessmentEditorModalComponent', () => {
  let fixture: ComponentFixture<AssessmentEditorModalComponent>;
  let component: AssessmentEditorModalComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentEditorModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), AssessmentEditorStore]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssessmentEditorModalComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render without throwing', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should display the localized Arabic grade and curriculum label instead of raw GRADE_CUSTOM code', () => {
    component.catalog.curriculaTracks.set([
      {
        code: 'EGYPTIAN',
        nameAr: 'المنهج المصري',
        nameEn: 'Egyptian Curriculum',
        grades: [
          {
            code: 'GRADE_CUSTOM',
            titleAr: 'تانية إعدادي رياضيات',
            titleEn: 'Prep 2 Arabic Math',
            isCustom: true
          }
        ]
      }
    ]);
    component.store.activeAssessment.set({
      ...MOCK_ASSESSMENT_ITEM,
      curriculum: 'EGYPTIAN',
      gradeLevel: 'GRADE_CUSTOM',
      titleAr: 'تحديد المستوى'
    });
    component.store.isEditorOpen.set(true);
    fixture.detectChanges();

    const text = (fixture.nativeElement.textContent || '') as string;
    expect(text).toContain('تانية إعدادي رياضيات');
    expect(text).toContain('المنهج المصري');
    expect(text).not.toContain('GRADE_CUSTOM');
  });

  it('should forward questionImageUrl and optionImageUrls when generating an AI step-by-step solution (even with image-only geometry questions)', () => {
    const diagramUrl = 'https://res.cloudinary.com/demo/image/upload/v1/spider-math-questions/geo.webp';
    const optImgUrl = 'https://res.cloudinary.com/demo/image/upload/v1/spider-math-questions/opt0.webp';
    component.store.activeAssessment.set({
      ...MOCK_ASSESSMENT_ITEM,
      curriculum: 'EGYPTIAN',
      gradeLevel: 'PREP_2'
    });
    component.store.applyComposerDraft({
      type: 'MCQ',
      textAr: '',
      imageUrl: diagramUrl,
      options: ['', '60°', '90°', '120°'],
      optionImageUrls: [optImgUrl, null, null, null],
      correctIndex: 1,
      acceptedAnswers: [],
      youtubeUrl: '',
      solutionType: 'VIDEO',
      points: 1,
      moduleIndex: 1
    });

    component.generateAiStepByStepSolution();

    const req = httpMock.expectOne('/api/v1/admin/assessments/ai-generate-solution');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.questionText).toBe('');
    expect(req.request.body.questionImageUrl).toBe(diagramUrl);
    expect(req.request.body.optionImageUrls).toEqual([optImgUrl, null, null, null]);

    req.flush({
      success: true,
      data: { model_answer_text: '1. من الشكل المرفق: $\\angle A = 60^\\circ$.' }
    });
    expect(component.store.composerDraft().modelAnswerText).toContain('60^\\circ');
    expect(component.isGeneratingAiSolution()).toBeFalse();
  });
});
