import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { PLATFORM_ID } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { StudentQuizzesPageComponent } from './student-quizzes-page/student-quizzes-page.component';
import { StudentGradesPageComponent } from './student-grades-page/student-grades-page.component';

describe('Dedicated Student Quizzes & Grades Pages', () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('StudentQuizzesPageComponent (/student/quizzes)', () => {
    let fixture: ComponentFixture<StudentQuizzesPageComponent>;
    let component: StudentQuizzesPageComponent;
    let httpMock: HttpTestingController;
    let authService: AuthService;

    beforeEach(async () => {
      localStorage.clear();
      await TestBed.configureTestingModule({
        imports: [StudentQuizzesPageComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      httpMock = TestBed.inject(HttpTestingController);
      authService = TestBed.inject(AuthService);
      authService.setSession('tok_q', {
        _id: 'std_q_1',
        full_name: 'Quiz Student',
        email: 'quiz@spidermath.edu',
        role: 'STUDENT',
        curriculum: 'EGYPTIAN',
        grade_level: 'SEC_3',
        academic_term: 'TERM_1'
      });

      fixture = TestBed.createComponent(StudentQuizzesPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    afterEach(() => {
      authService.currentUser.set(null);
    });

    it('should render ONLY the quizzes panel with all categories and omit the grade log panel', () => {
      const asmReq = httpMock.expectOne((r) => r.url.startsWith('/api/v1/assessments?'));
      asmReq.flush({
        success: true,
        data: [
          {
            _id: 'q_gen_1',
            title_ar: 'كويز عام 1',
            assessment_type: 'QUIZ',
            total_points: 10,
            questions: [{ _id: '1', points: 10 }]
          },
          {
            _id: 'q_hw_1',
            title_ar: 'واجب منزلي 1',
            assessment_type: 'HOMEWORK',
            unit_package_id: { _id: 'u1', title_ar: 'الوحدة 1' },
            total_points: 15,
            questions: [{ _id: '2', points: 15 }]
          }
        ]
      });

      const subReq = httpMock.expectOne('/api/v1/assessments/my-submissions');
      subReq.flush({ success: true, data: [] });
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.querySelector('[data-testid="student-quizzes-panel"]')).toBeTruthy();
      expect(hostEl.querySelector('[data-testid="student-grades-panel"]')).toBeNull();
      expect(hostEl.textContent).toContain('كويز عام 1');
      expect(hostEl.textContent).toContain('واجب منزلي 1');
      expect(hostEl.textContent).toContain('كويزات عامة');
      expect(hostEl.textContent).toContain('واجبات منزلية');
      expect(hostEl.textContent).toContain('امتحانات شاملة');
      expect(component.dueQuizzes().length).toBe(2);
    });
  });

  describe('StudentGradesPageComponent (/student/grades)', () => {
    let fixture: ComponentFixture<StudentGradesPageComponent>;
    let component: StudentGradesPageComponent;
    let httpMock: HttpTestingController;
    let authService: AuthService;

    beforeEach(async () => {
      localStorage.clear();
      await TestBed.configureTestingModule({
        imports: [StudentGradesPageComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      httpMock = TestBed.inject(HttpTestingController);
      authService = TestBed.inject(AuthService);
      authService.setSession('tok_g', {
        _id: 'std_g_1',
        full_name: 'Grades Student',
        email: 'grades@spidermath.edu',
        role: 'STUDENT',
        curriculum: 'EGYPTIAN',
        grade_level: 'SEC_3',
        academic_term: 'TERM_1'
      });

      fixture = TestBed.createComponent(StudentGradesPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    afterEach(() => {
      authService.currentUser.set(null);
    });

    it('should render ONLY the grade log panel and omit the quizzes panel', () => {
      const subReq = httpMock.expectOne('/api/v1/assessments/my-submissions');
      subReq.flush({
        success: true,
        data: [
          {
            id: 'sub_1',
            submissionId: 'sub_1',
            assessmentId: 'asm_1',
            titleAr: 'امتحان الجبر الشهري',
            unitTitleAr: 'الوحدة الأولى',
            score: 18,
            maxScore: 20,
            percentage: 90,
            gradeLabelAr: 'ممتاز',
            status: 'GRADED',
            gradedBy: 'م/ هبة عبدالوهاب',
            gradedDateAr: '12/12/2026',
            feedbackUrl: '/student/submissions/sub_1/feedback'
          }
        ]
      });
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.querySelector('[data-testid="student-grades-panel"]')).toBeTruthy();
      expect(hostEl.querySelector('[data-testid="student-quizzes-panel"]')).toBeNull();
      expect(hostEl.textContent).toContain('امتحان الجبر الشهري');
      expect(hostEl.textContent).toContain('18');
      expect(component.completedGrades().length).toBe(1);
    });
  });
});
