import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { StudentDueQuizItem } from '../student-overview.models';
import { StudentQuizzesGradesSectionComponent } from './student-quizzes-grades-section.component';

describe('StudentQuizzesGradesSectionComponent', () => {
  let fixture: ComponentFixture<StudentQuizzesGradesSectionComponent>;
  let component: StudentQuizzesGradesSectionComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentQuizzesGradesSectionComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StudentQuizzesGradesSectionComponent);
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

  it('groups student quizzes cleanly by study unit and standalone categories with newest first', () => {
    const items: StudentDueQuizItem[] = [
      {
        id: 'q_old_gen',
        titleAr: 'كويز عام قديم',
        unitTitleAr: 'كويز عام للمرحلة',
        categoryType: 'GENERAL_QUIZ',
        categoryLabelAr: 'كويز عام',
        questionsCount: 5,
        totalPoints: 10,
        xpReward: 50,
        dueDateAr: 'متاح',
        assessmentUrl: '/student/assessments/q_old_gen',
        createdAtMs: 1000
      },
      {
        id: 'q_new_gen',
        titleAr: 'كويز عام جديد',
        unitTitleAr: 'كويز عام للمرحلة',
        categoryType: 'GENERAL_QUIZ',
        categoryLabelAr: 'كويز عام',
        questionsCount: 5,
        totalPoints: 10,
        xpReward: 50,
        dueDateAr: 'متاح',
        assessmentUrl: '/student/assessments/q_new_gen',
        createdAtMs: 5000
      },
      {
        id: 'q_u2',
        unitId: 'u2',
        unitOrder: 2,
        titleAr: 'كويز الوحدة الثانية',
        unitTitleAr: 'الوحدة الثانية: الهندسة',
        categoryType: 'LECTURE_QUIZ',
        categoryLabelAr: 'كويز درس',
        questionsCount: 4,
        totalPoints: 8,
        xpReward: 40,
        dueDateAr: 'متاح',
        assessmentUrl: '/student/assessments/q_u2',
        createdAtMs: 2000
      },
      {
        id: 'q_u1',
        unitId: 'u1',
        unitOrder: 1,
        titleAr: 'كويز الوحدة الأولى',
        unitTitleAr: 'الوحدة الأولى: الجبر',
        categoryType: 'LECTURE_QUIZ',
        categoryLabelAr: 'كويز درس',
        questionsCount: 4,
        totalPoints: 8,
        xpReward: 40,
        dueDateAr: 'متاح',
        assessmentUrl: '/student/assessments/q_u1',
        isCompleted: true,
        createdAtMs: 3000
      }
    ];

    fixture.componentRef.setInput('mode', 'QUIZZES_ONLY');
    fixture.componentRef.setInput('dueQuizzes', items);
    fixture.detectChanges();

    const groups = component.groupedDueQuizzes();
    expect(groups.map((g) => g.key)).toEqual(['UNIT_u1', 'UNIT_u2', 'STANDALONE_GENERAL']);
    expect(groups[0].completedCount).toBe(1);
    expect(groups[2].items.map((i) => i.id)).toEqual(['q_new_gen', 'q_old_gen']);

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.querySelector('[data-testid="student-quiz-group-UNIT_u1"]')).toBeTruthy();
    expect(hostEl.querySelector('[data-testid="student-quiz-group-STANDALONE_GENERAL"]')).toBeTruthy();

    component.toggleGroupCollapse('UNIT_u1');
    fixture.detectChanges();
    expect(component.isGroupCollapsed('UNIT_u1')).toBeTrue();
  });
});
