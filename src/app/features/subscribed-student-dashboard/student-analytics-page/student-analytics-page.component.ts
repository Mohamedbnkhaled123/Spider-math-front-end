import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  PLATFORM_ID,
  inject,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { StudentAnalyticsViewComponent } from '../../../shared/components/student-analytics-view/student-analytics-view.component';
import { AuthService } from '../../../core/auth/auth.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { IStudentAnalyticsReport } from '../../../core/services/analytics.models';
import { StudentAnalyticsService } from '../../../core/services/student-analytics.service';

@Component({
  selector: 'app-student-analytics-page',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent, StudentAnalyticsViewComponent],
  templateUrl: './student-analytics-page.component.html',
  styleUrls: ['./student-analytics-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class StudentAnalyticsPageComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly studentAnalyticsService = inject(StudentAnalyticsService);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);

  readonly report = signal<IStudentAnalyticsReport | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string>('');

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      this.isLoading.set(false);
      return;
    }
    this.loadAnalytics();
  }

  loadAnalytics(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.studentAnalyticsService.getMyAnalytics().subscribe({
      next: (data) => {
        this.isLoading.set(false);
        if (!data) {
          this.errorMessage.set(
            this.langService.isArabic()
              ? 'تعذر تحميل تقرير تحليل الأداء حالياً، يرجى المحاولة مرة أخرى'
              : 'Unable to load your performance analytics right now'
          );
          return;
        }
        this.report.set(data);
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set(
          this.langService.isArabic()
            ? 'تعذر تحميل تقرير تحليل الأداء حالياً، يرجى المحاولة مرة أخرى'
            : 'Unable to load your performance analytics right now'
        );
      }
    });
  }
}
