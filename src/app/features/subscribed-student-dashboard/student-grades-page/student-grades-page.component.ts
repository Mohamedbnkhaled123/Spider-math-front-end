import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  inject
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AuthService } from '../../../core/auth/auth.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { StudentOverviewFacadeService } from '../student-overview/student-overview-facade.service';
import { StudentQuizzesGradesSectionComponent } from '../student-overview/student-quizzes-grades-section/student-quizzes-grades-section.component';

@Component({
  selector: 'app-student-grades-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent, StudentQuizzesGradesSectionComponent],
  providers: [StudentOverviewFacadeService],
  templateUrl: './student-grades-page.component.html',
  styleUrl: './student-grades-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class StudentGradesPageComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  readonly facade = inject(StudentOverviewFacadeService);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);

  readonly completedGrades = this.facade.completedGrades;
  readonly isLoadingGrades = this.facade.isLoadingGrades;
  readonly isSubmissionsSynced = this.facade.isSubmissionsSynced;
  readonly gradedCompletedCount = this.facade.gradedCompletedCount;

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.facade.initializeGradesOnly();
  }
}
