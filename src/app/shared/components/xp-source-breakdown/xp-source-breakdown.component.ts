import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { IStudentXpBreakdown, IXpSourceBucket, XpSourceCategoryKey } from '../../../core/services/xp-breakdown.service';
import { AppIconComponent } from '../app-icon/app-icon.component';

@Component({
  selector: 'app-xp-source-breakdown',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './xp-source-breakdown.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class XpSourceBreakdownComponent {
  readonly langService = inject(LangService);

  readonly breakdown = input<IStudentXpBreakdown | null>(null);
  readonly isLoading = input<boolean>(false);
  readonly compact = input<boolean>(false);

  readonly showRecentLogs = signal<boolean>(false);

  readonly displaySources = computed<IXpSourceBucket[]>(() => {
    const data = this.breakdown();
    if (!data) return [];
    if (Array.isArray(data.orderedSources) && data.orderedSources.length > 0) {
      return data.orderedSources;
    }
    return [
      data.sources.quiz,
      data.sources.lecture,
      data.sources.homework,
      data.sources.teacher
    ].filter(Boolean);
  });

  readonly positiveSegments = computed<IXpSourceBucket[]>(() =>
    this.displaySources().filter((s) => s.xp > 0 && s.percentage > 0)
  );

  getBarColorClass(key: XpSourceCategoryKey): string {
    switch (key) {
      case 'quiz':
        return 'bg-brand-primary';
      case 'lecture':
        return 'bg-emerald-500';
      case 'homework':
        return 'bg-amber-500';
      case 'teacher':
        return 'bg-violet-500';
      case 'regrade':
        return 'bg-sky-500';
      case 'legacy':
      default:
        return 'bg-slate-400';
    }
  }

  getBadgeColorClass(key: XpSourceCategoryKey): string {
    switch (key) {
      case 'quiz':
        return 'bg-brand-primary/10 text-brand-primary border-brand-primary/25';
      case 'lecture':
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25';
      case 'homework':
        return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25';
      case 'teacher':
        return 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/25';
      case 'regrade':
        return 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25';
      case 'legacy':
      default:
        return 'bg-slate-500/10 text-text-secondary border-surface-border';
    }
  }

  toggleRecentLogs(): void {
    this.showRecentLogs.update((v) => !v);
  }

  formatDate(iso: string): string {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString(this.langService.isArabic() ? 'ar-EG' : 'en-US', {
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return '';
    }
  }
}
