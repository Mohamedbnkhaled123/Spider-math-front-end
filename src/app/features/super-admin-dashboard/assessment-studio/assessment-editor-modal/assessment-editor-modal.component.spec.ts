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
});
