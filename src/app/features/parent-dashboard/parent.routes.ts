import { Routes } from '@angular/router';
import { ParentShellComponent } from './parent-shell/parent-shell.component';

export const PARENT_ROUTES: Routes = [
  {
    path: '',
    component: ParentShellComponent,
    title: 'Parent Portal | بوابة متابعة ولي الأمر — سبايدر ماث'
  },
  {
    path: 'submissions/:id/feedback',
    loadComponent: () =>
      import('../subscribed-student-dashboard/submission-feedback-viewer/submission-feedback-viewer.component').then(
        m => m.SubmissionFeedbackViewerComponent
      ),
    title: 'تفاصيل الإجابات | بوابة متابعة ولي الأمر — سبايدر ماث'
  }
];
