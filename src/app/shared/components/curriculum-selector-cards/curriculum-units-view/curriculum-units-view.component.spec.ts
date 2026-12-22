import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CurriculumUnitsViewComponent } from './curriculum-units-view.component';

describe('CurriculumUnitsViewComponent', () => {
  let fixture: ComponentFixture<CurriculumUnitsViewComponent>;
  let component: CurriculumUnitsViewComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CurriculumUnitsViewComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CurriculumUnitsViewComponent);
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

  it('should render HOMEWORK assessments alongside quizzes with a homework badge', () => {
    fixture.componentRef.setInput('totalGradeQuizzesCount', 2);
    fixture.componentRef.setInput('expandedUnitAccordions', new Set(['unit-1']));
    fixture.componentRef.setInput('gradeQuizzesData', {
      units: [
        {
          unitId: 'unit-1',
          orderIndex: 1,
          titleAr: 'الوحدة الأولى',
          titleEn: 'Unit 1',
          quizzes: [
            {
              id: 'hw-1',
              titleAr: 'واجب الدرس الأول',
              titleEn: 'Lesson 1 Homework',
              assessmentType: 'HOMEWORK',
              timeLimitMinutes: 60,
              totalPoints: 20,
              questionsCount: 5,
              isFree: false,
              isPlacementTest: false,
              xpReward: 40
            },
            {
              id: 'qz-1',
              titleAr: 'كويز الدرس الأول',
              titleEn: 'Lesson 1 Quiz',
              assessmentType: 'QUIZ',
              timeLimitMinutes: 15,
              totalPoints: 10,
              questionsCount: 4,
              isFree: true,
              isPlacementTest: false,
              xpReward: 20
            }
          ]
        }
      ],
      generalQuizzes: []
    });
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('[data-testid="curriculum-quiz-row"]');
    const badges = fixture.nativeElement.querySelectorAll('[data-testid="curriculum-quiz-type-badge"]');
    expect(rows.length).toBe(2);
    expect(badges[0].textContent.trim()).toMatch(/^(واجب|Homework)$/);
    expect(badges[1].textContent.trim()).toMatch(/^(كويز|Quiz)$/);
  });
});
