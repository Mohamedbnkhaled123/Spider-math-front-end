import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import {
  AdminTestimonialItem,
  TestimonialsService
} from '../../../../core/services/testimonials.service';

@Component({
  selector: 'app-cms-testimonials-tab',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './cms-testimonials-tab.component.html',
  styleUrl: './cms-testimonials-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CmsTestimonialsTabComponent {
  readonly langService = inject(LangService);
  private readonly testimonialsService = inject(TestimonialsService);

  readonly testimonials = input.required<AdminTestimonialItem[]>();
  readonly isLoading = input<boolean>(false);

  readonly testimonialsChanged = output<AdminTestimonialItem[]>();
  readonly reloadRequested = output<void>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly testimonialFilter = signal<'ALL' | 'PENDING' | 'APPROVED'>('ALL');
  readonly editingTestimonialId = signal<string | null>(null);

  readonly pendingCount = computed(
    () => this.testimonials().filter((t) => !t.isApproved).length
  );

  readonly filteredTestimonials = computed(() => {
    const list = this.testimonials();
    const filter = this.testimonialFilter();
    if (filter === 'PENDING') return list.filter((t) => !t.isApproved);
    if (filter === 'APPROVED') return list.filter((t) => t.isApproved);
    return list;
  });

  toggleApproval(item: AdminTestimonialItem): void {
    const nextApproved = !item.isApproved;
    this.testimonialsService
      .updateAdminTestimonial(item.id, {
        isApproved: nextApproved,
        studentGrade: item.studentGrade,
        reviewText: item.reviewText
      })
      .subscribe({
        next: () => {
          const updated = this.testimonials().map((t) =>
            t.id === item.id
              ? { ...t, isApproved: nextApproved, status: (nextApproved ? 'APPROVED' : 'REJECTED') as AdminTestimonialItem['status'] }
              : t
          );
          this.testimonialsChanged.emit(updated);
          this.toastTriggered.emit({
            text: nextApproved ? 'تم نشر الرأي' : 'تم إلغاء النشر',
            type: 'success'
          });
        },
        error: () => {
          this.toastTriggered.emit({ text: 'تعذر تحديث حالة اعتماد الرأي.', type: 'error' });
        }
      });
  }

  saveEdits(item: AdminTestimonialItem): void {
    this.testimonialsService
      .updateAdminTestimonial(item.id, {
        studentGrade: item.studentGrade,
        reviewText: item.reviewText,
        authorName: item.authorName
      })
      .subscribe({
        next: () => {
          this.editingTestimonialId.set(null);
          const updated = this.testimonials().map((t) =>
            t.id === item.id ? { ...item } : t
          );
          this.testimonialsChanged.emit(updated);
          this.toastTriggered.emit({ text: 'تم تحديث الرأي', type: 'success' });
        },
        error: () => {
          this.toastTriggered.emit({ text: 'تعذر حفظ التعديلات.', type: 'error' });
        }
      });
  }

  deleteTestimonial(item: AdminTestimonialItem): void {
    if (!confirm('حذف هذا الرأي نهائياً؟')) return;
    this.testimonialsService.deleteAdminTestimonial(item.id).subscribe({
      next: () => {
        this.testimonialsChanged.emit(this.testimonials().filter((t) => t.id !== item.id));
        this.toastTriggered.emit({ text: 'تم الحذف', type: 'success' });
      },
      error: () => {
        this.toastTriggered.emit({ text: 'تعذر حذف الرأي.', type: 'error' });
      }
    });
  }

  formatStudentStage(rawStage?: string): string {
    if (!rawStage) return '';
    const replacements: Record<string, string> = {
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
    let formatted = rawStage;
    for (const [key, val] of Object.entries(replacements)) {
      formatted = formatted.replace(new RegExp(`\\b${key}\\b`, 'g'), val);
    }
    return formatted;
  }
}
