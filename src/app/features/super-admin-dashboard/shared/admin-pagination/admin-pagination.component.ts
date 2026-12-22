import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-admin-pagination',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-pagination.component.html',
  styleUrl: './admin-pagination.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdminPaginationComponent {
  readonly langService = inject(LangService);

  readonly currentPage = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly totalItems = input<number>(0);
  readonly itemLabelAr = input<string>('عنصر');
  readonly itemLabelEn = input<string>('Items');
  readonly maxVisiblePages = input<number>(5);

  readonly pageChange = output<number>();

  readonly displayedPages = computed<number[]>(() => {
    const total = Math.max(1, this.totalPages());
    const current = Math.min(Math.max(1, this.currentPage()), total);
    const maxVisible = Math.max(1, this.maxVisiblePages());

    const pages: number[] = [];
    let start = Math.max(1, current - Math.floor(maxVisible / 2));
    let end = Math.min(total, start + maxVisible - 1);

    if (end - start + 1 < maxVisible) {
      start = Math.max(1, end - maxVisible + 1);
    }

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  });

  goToPage(page: number): void {
    const total = Math.max(1, this.totalPages());
    if (page >= 1 && page <= total && page !== this.currentPage()) {
      this.pageChange.emit(page);
    }
  }

  prevPage(): void {
    if (this.currentPage() > 1) {
      this.pageChange.emit(this.currentPage() - 1);
    }
  }

  nextPage(): void {
    if (this.currentPage() < this.totalPages()) {
      this.pageChange.emit(this.currentPage() + 1);
    }
  }
}
