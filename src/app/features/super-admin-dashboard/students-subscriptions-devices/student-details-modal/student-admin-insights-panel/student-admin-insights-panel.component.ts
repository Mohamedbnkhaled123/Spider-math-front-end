import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { StudentAnalyticsViewComponent } from '../../../../../shared/components/student-analytics-view/student-analytics-view.component';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { IStudentAnalyticsReport } from '../../../../../core/services/analytics.models';
import { StudentAnalyticsService } from '../../../../../core/services/student-analytics.service';
import { AdminAnalyticsHubService } from '../../../services/admin-analytics-hub.service';

function getCurrentMonthKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit'
    })
      .format(new Date())
      .slice(0, 7);
  } catch {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
}

@Component({
  selector: 'app-student-admin-insights-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, StudentAnalyticsViewComponent],
  templateUrl: './student-admin-insights-panel.component.html',
  styleUrl: './student-admin-insights-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentAdminInsightsPanelComponent {
  readonly langService = inject(LangService);
  private readonly hubService = inject(AdminAnalyticsHubService);
  private readonly studentAnalyticsService = inject(StudentAnalyticsService);

  readonly studentId = input.required<string>();

  // Teacher Monthly Note State
  readonly monthKey = signal<string>(getCurrentMonthKey());
  readonly noteText = signal<string>('');
  readonly isLoadingNote = signal<boolean>(false);
  readonly isSavingNote = signal<boolean>(false);
  readonly noteFeedback = signal<{ text: string; type: 'success' | 'error' } | null>(null);
  readonly noteMeta = signal<{ writtenByName: string; updatedAt: string | null } | null>(null);

  // Collapsible Student Analytics State
  readonly isAnalyticsOpen = signal<boolean>(false);
  readonly isLoadingAnalytics = signal<boolean>(false);
  readonly analyticsError = signal<string>('');
  readonly analyticsReport = signal<IStudentAnalyticsReport | null>(null);

  private loadedNoteKey = '';
  private loadedAnalyticsStudentId: string | null = null;

  constructor() {
    effect(() => {
      const id = this.studentId();
      const month = this.monthKey();
      if (!id) return;

      if (this.loadedAnalyticsStudentId !== id) {
        this.isAnalyticsOpen.set(false);
        this.analyticsReport.set(null);
        this.analyticsError.set('');
        this.isLoadingAnalytics.set(false);
        this.loadedAnalyticsStudentId = null;
      }

      const compositeKey = `${id}:${month}`;
      if (this.loadedNoteKey !== compositeKey) {
        this.loadedNoteKey = compositeKey;
        this.loadMonthlyNote(id, month);
      }
    });
  }

  onMonthChange(nextMonth: string): void {
    const cleaned = (nextMonth || '').trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(cleaned)) return;
    this.monthKey.set(cleaned);
    this.noteFeedback.set(null);
  }

  private loadMonthlyNote(studentId: string, monthKey: string): void {
    this.isLoadingNote.set(true);
    this.noteFeedback.set(null);
    this.hubService.getParentMonthlyNote(studentId, monthKey).subscribe({
      next: (note) => {
        if (this.studentId() !== studentId || this.monthKey() !== monthKey) return;
        this.noteText.set(note?.noteText ?? '');
        this.noteMeta.set(
          note ? { writtenByName: note.writtenByName, updatedAt: note.updatedAt } : null
        );
        this.isLoadingNote.set(false);
      },
      error: () => {
        if (this.studentId() !== studentId || this.monthKey() !== monthKey) return;
        this.noteText.set('');
        this.noteMeta.set(null);
        this.isLoadingNote.set(false);
      }
    });
  }

  saveMonthlyNote(): void {
    const id = this.studentId();
    const month = this.monthKey();
    const trimmed = this.noteText().trim();
    if (!id || !trimmed || this.isSavingNote()) return;

    this.isSavingNote.set(true);
    this.noteFeedback.set(null);
    this.hubService.upsertParentMonthlyNote(id, month, trimmed).subscribe({
      next: (saved) => {
        this.isSavingNote.set(false);
        this.noteText.set(saved.noteText);
        this.noteMeta.set({ writtenByName: saved.writtenByName, updatedAt: saved.updatedAt });
        this.noteFeedback.set({
          text: this.langService.isArabic()
            ? 'تم حفظ الملاحظة الشهرية بنجاح'
            : 'Monthly note saved',
          type: 'success'
        });
      },
      error: () => {
        this.isSavingNote.set(false);
        this.noteFeedback.set({
          text: this.langService.isArabic()
            ? 'تعذر حفظ الملاحظة الشهرية، يرجى المحاولة مجدداً'
            : 'Failed to save monthly note',
          type: 'error'
        });
      }
    });
  }

  toggleAnalytics(): void {
    const next = !this.isAnalyticsOpen();
    this.isAnalyticsOpen.set(next);
    if (!next) return;
    if (this.loadedAnalyticsStudentId === this.studentId() && this.analyticsReport()) return;
    this.loadStudentAnalytics();
  }

  loadStudentAnalytics(): void {
    const targetId = this.studentId();
    if (!targetId) return;

    this.isLoadingAnalytics.set(true);
    this.analyticsError.set('');
    this.studentAnalyticsService.getAdminStudentAnalytics(targetId).subscribe({
      next: (report) => {
        if (this.studentId() !== targetId) return;
        this.isLoadingAnalytics.set(false);
        if (!report) {
          this.analyticsError.set(
            this.langService.isArabic()
              ? 'تعذر تحميل تقرير تحليل الطالب حالياً'
              : 'Unable to load student analytics right now'
          );
          return;
        }
        this.loadedAnalyticsStudentId = targetId;
        this.analyticsReport.set(report);
      },
      error: () => {
        if (this.studentId() !== targetId) return;
        this.isLoadingAnalytics.set(false);
        this.analyticsError.set(
          this.langService.isArabic()
            ? 'تعذر تحميل تقرير تحليل الطالب حالياً'
            : 'Unable to load student analytics right now'
        );
      }
    });
  }
}
