import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  inject
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AuthService } from '../../../core/auth/auth.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { StudentOverviewFacadeService } from '../student-overview/student-overview-facade.service';
import { StudentDueQuizItem } from '../student-overview/student-overview.models';
import { StudentQuizzesGradesSectionComponent } from '../student-overview/student-quizzes-grades-section/student-quizzes-grades-section.component';

@Component({
  selector: 'app-student-quizzes-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent, StudentQuizzesGradesSectionComponent],
  providers: [StudentOverviewFacadeService],
  templateUrl: './student-quizzes-page.component.html',
  styleUrl: './student-quizzes-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class StudentQuizzesPageComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  readonly facade = inject(StudentOverviewFacadeService);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  private readonly confirmDialogService = inject(ConfirmDialogService);

  readonly dueQuizzes = this.facade.dueQuizzes;
  readonly isLoadingQuizzes = this.facade.isLoadingQuizzes;
  readonly isSubmissionsSynced = this.facade.isSubmissionsSynced;
  readonly gradedCompletedCount = this.facade.gradedCompletedCount;

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.facade.initializeQuizzesOnly();
  }

  async startQuiz(quiz: StudentDueQuizItem): Promise<void> {
    if (quiz.isInProgress) {
      if (quiz.assessmentUrl.startsWith('/')) {
        this.router.navigateByUrl(quiz.assessmentUrl);
      } else {
        this.router.navigate([quiz.assessmentUrl]);
      }
      return;
    }

    const quizTitle = quiz.titleAr || quiz.titleEn || '';
    const confirmed = await this.confirmDialogService.confirm({
      title: this.langService.isArabic() ? 'بدء الاختبار' : 'Start Exam',
      message: this.langService.isArabic()
        ? `بدء "${quizTitle}" الآن؟ يبدأ الوقت فور الدخول.`
        : `Start "${quizTitle}" now? Timer begins immediately.`,
      confirmLabel: this.langService.isArabic() ? 'ابدأ الآن' : 'Start Now',
      cancelLabel: this.langService.isArabic() ? 'إلغاء' : 'Cancel',
      icon: 'play-circle',
      isDestructive: false
    });

    if (confirmed) {
      if (quiz.assessmentUrl.startsWith('/')) {
        this.router.navigateByUrl(quiz.assessmentUrl);
      } else {
        this.router.navigate([quiz.assessmentUrl]);
      }
    }
  }
}
