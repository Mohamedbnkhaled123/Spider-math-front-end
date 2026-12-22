import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IMathTopicItem, MathTopicsService } from '../../../../core/services/math-topics.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';

@Component({
  selector: 'app-math-topics-manager-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './math-topics-manager-modal.component.html',
  styleUrl: './math-topics-manager-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MathTopicsManagerModalComponent {
  readonly langService = inject(LangService);
  readonly topicsService = inject(MathTopicsService);

  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();
  readonly toastRequested = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly newNameAr = signal<string>('');
  readonly newNameEn = signal<string>('');
  readonly isSubmitting = signal<boolean>(false);
  readonly editingId = signal<string | null>(null);
  readonly editNameAr = signal<string>('');
  readonly editNameEn = signal<string>('');
  readonly errorText = signal<string | null>(null);

  addTopic(): void {
    const ar = this.newNameAr().trim();
    const en = this.newNameEn().trim();
    if (ar.length < 2 || en.length < 2) {
      this.errorText.set(
        this.langService.isArabic()
          ? 'يرجى إدخال اسم الفرع بالعربية والإنجليزية (حرفين على الأقل).'
          : 'Please enter both Arabic and English topic names (min 2 chars).'
      );
      return;
    }

    this.errorText.set(null);
    this.isSubmitting.set(true);
    this.topicsService.createTopic({ name_ar: ar, name_en: en }).subscribe({
      next: () => {
        this.newNameAr.set('');
        this.newNameEn.set('');
        this.isSubmitting.set(false);
        this.toastRequested.emit({
          text: this.langService.isArabic() ? 'تمت إضافة الفرع بنجاح' : 'Topic added successfully',
          type: 'success'
        });
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorText.set(
          err?.error?.error?.message ||
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر إضافة الفرع، حاولي مرة أخرى.' : 'Failed to create topic.')
        );
      }
    });
  }

  startEdit(topic: IMathTopicItem): void {
    this.editingId.set(topic.id);
    this.editNameAr.set(topic.nameAr);
    this.editNameEn.set(topic.nameEn);
    this.errorText.set(null);
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.errorText.set(null);
  }

  saveEdit(id: string): void {
    const ar = this.editNameAr().trim();
    const en = this.editNameEn().trim();
    if (ar.length < 2 || en.length < 2) {
      this.errorText.set(
        this.langService.isArabic()
          ? 'يرجى إدخال اسم الفرع بالعربية والإنجليزية.'
          : 'Please enter valid Arabic and English names.'
      );
      return;
    }

    this.isSubmitting.set(true);
    this.topicsService.updateTopic(id, { name_ar: ar, name_en: en }).subscribe({
      next: () => {
        this.editingId.set(null);
        this.isSubmitting.set(false);
        this.toastRequested.emit({
          text: this.langService.isArabic() ? 'تم تحديث اسم الفرع' : 'Topic updated',
          type: 'success'
        });
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorText.set(
          err?.error?.error?.message ||
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر تحديث الفرع.' : 'Failed to update topic.')
        );
      }
    });
  }

  deleteTopic(topic: IMathTopicItem): void {
    this.isSubmitting.set(true);
    this.topicsService.deleteTopic(topic.id).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.toastRequested.emit({
          text: this.langService.isArabic() ? 'تم حذف الفرع بنجاح' : 'Topic deleted',
          type: 'success'
        });
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorText.set(
          err?.error?.error?.message ||
            err?.error?.message ||
            (this.langService.isArabic() ? 'تعذر حذف الفرع.' : 'Failed to delete topic.')
        );
      }
    });
  }
}
