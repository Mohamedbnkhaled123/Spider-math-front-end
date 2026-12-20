import { Routes } from '@angular/router';

export const STUDENT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./student-overview/student-overview.component').then(
        m => m.StudentOverviewComponent
      ),
    title: 'Student Dashboard | لوحة تحكم الطالب المشترك — سبايدر ماث'
  },
  {
    path: 'quizzes',
    loadComponent: () =>
      import('./student-quizzes-page/student-quizzes-page.component').then(
        m => m.StudentQuizzesPageComponent
      ),
    title: 'All Quizzes & Assessments | جميع الكويزات والاختبارات — سبايدر ماث'
  },
  {
    path: 'grades',
    loadComponent: () =>
      import('./student-grades-page/student-grades-page.component').then(
        m => m.StudentGradesPageComponent
      ),
    title: 'Grade Log & Feedback | سجل الدرجات والتصحيح — سبايدر ماث'
  },
  {
    path: 'mistake-bank',
    loadComponent: () =>
      import('./student-mistake-bank-page/student-mistake-bank-page.component').then(
        m => m.StudentMistakeBankPageComponent
      ),
    title: 'Mistake Bank | بنك الأخطاء — سبايدر ماث'
  },
  {
    path: 'analytics',
    loadComponent: () =>
      import('./student-analytics-page/student-analytics-page.component').then(
        m => m.StudentAnalyticsPageComponent
      ),
    title: 'Performance Analytics | تحليل الأداء — سبايدر ماث'
  },
  {
    path: 'certificates',
    loadComponent: () =>
      import('./student-certificates-page/student-certificates-page.component').then(
        m => m.StudentCertificatesPageComponent
      ),
    title: 'Verified Certificates | شهادات التفوق المعتمدة — سبايدر ماث'
  },
  {
    path: 'units/:id',
    loadComponent: () =>
      import('./unit-study-workspace/unit-study-workspace.component').then(
        m => m.UnitStudyWorkspaceComponent
      ),
    title: 'Unit Study Workspace | استوديو مذاكرة الوحدة — سبايدر ماث'
  },
  {
    path: 'assessments/:id',
    loadComponent: () =>
      import('./assessment-attempt-view/assessment-attempt-view.component').then(
        m => m.AssessmentAttemptViewComponent
      ),
    title: 'Assessment Attempt | تقييم المحاضرة التفاعلي — سبايدر ماث'
  },
  {
    path: 'assessments/:id/attempt',
    redirectTo: 'assessments/:id',
    pathMatch: 'full'
  },
  {
    path: 'submissions/:id/feedback',
    loadComponent: () =>
      import(
        './submission-feedback-viewer/submission-feedback-viewer.component'
      ).then(m => m.SubmissionFeedbackViewerComponent),
    title: 'Submission Feedback | تقرير درجات وتقييم المعلمة — سبايدر ماث'
  }
];
