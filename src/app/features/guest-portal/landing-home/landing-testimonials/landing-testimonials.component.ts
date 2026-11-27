import { Component, ChangeDetectionStrategy, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { TestimonialsService, TestimonialItem } from '../../../../core/services/testimonials.service';
import { ITestimonialsSectionCopy } from '../landing-cms-copy.util';

const STAGE_LABEL_REPLACEMENTS: Record<string, string> = {
  SEC_3: 'الصف الثالث الثانوي',
  SEC_2: 'الصف الثاني الثانوي',
  SEC_1: 'الصف الأول الثانوي',
  PREP_3: 'الصف الثالث الإعدادي',
  PREP_2: 'الصف الثاني الإعدادي',
  PREP_1: 'الصف الأول الإعدادي',
  GRADE_12: 'الصف الثاني عشر',
  GRADE_11: 'الصف الحادي عشر',
  GRADE_10: 'الصف العاشر',
  IGCSE_AL: 'A-Level',
  IGCSE_AS: 'AS-Level',
  IGCSE_OL: 'O-Level',
  SAT_MATH: 'SAT Math',
  EGYPTIAN: 'المنهج المصري',
  GULF: 'المنهج الخليجي',
  INTERNATIONAL: 'المناهج الدولية',
  AMERICAN: 'الأمريكية (SAT)'
};

@Component({
  selector: 'app-landing-testimonials',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent],
  templateUrl: './landing-testimonials.component.html',
  styles: [`
    .landing-deep-section {
      contain: layout style;
      content-visibility: auto;
      contain-intrinsic-size: auto 900px;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingTestimonialsComponent {
  private readonly router = inject(Router);
  private readonly testimonialsService = inject(TestimonialsService);
  readonly langService = inject(LangService);

  readonly testimonials = input<readonly TestimonialItem[]>([]);
  readonly isLoading = input<boolean>(false);
  readonly canSubmit = input<boolean>(false);
  readonly isAuthenticated = input<boolean>(false);
  readonly sectionCopy = input.required<ITestimonialsSectionCopy>();

  readonly testimonialSubmitted = output<void>();

  readonly isModalOpen = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly reviewText = signal<string>('');
  readonly rating = signal<number>(5);
  readonly hasSubmitted = signal<boolean>(false);
  readonly submitError = signal<string | null>(null);

  openModal(): void {
    if (!this.canSubmit()) {
      if (!this.isAuthenticated()) {
        this.router.navigate(['/login'], { queryParams: { returnUrl: '/#testimonials' } });
      }
      return;
    }
    this.reviewText.set('');
    this.rating.set(5);
    this.hasSubmitted.set(false);
    this.submitError.set(null);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
  }

  setRating(star: number): void {
    this.rating.set(star);
  }

  submit(): void {
    const text = this.reviewText().trim();
    if (!text || text.length < 5) {
      this.submitError.set(
        this.langService.isArabic() ? 'اكتب 5 أحرف على الأقل.' : 'Enter at least 5 characters.'
      );
      return;
    }
    this.isSubmitting.set(true);
    this.submitError.set(null);

    this.testimonialsService
      .submitTestimonial({
        review_text: text,
        rating: this.rating()
      })
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.hasSubmitted.set(true);
          this.testimonialSubmitted.emit();
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.submitError.set(
            err?.error?.error?.message ||
              err?.error?.message ||
              (this.langService.isArabic() ? 'تعذر الإرسال. أعد المحاولة.' : 'Failed to submit review.')
          );
        }
      });
  }

  formatStudentStage(rawStage?: string): string {
    if (!rawStage) return '';
    let formatted = rawStage;
    for (const [key, val] of Object.entries(STAGE_LABEL_REPLACEMENTS)) {
      formatted = formatted.replace(new RegExp(`\\b${key}\\b`, 'g'), val);
    }
    return formatted;
  }
}
