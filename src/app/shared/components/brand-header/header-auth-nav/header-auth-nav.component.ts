import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AppIconComponent } from '../../app-icon/app-icon.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-header-auth-nav',
  standalone: true,
  imports: [RouterLink, AppIconComponent],
  template: `
    <nav class="hidden xl:flex items-center gap-2 text-xs font-semibold text-text-secondary" aria-label="Portal Navigation">
      <a
        [routerLink]="['/']"
        [queryParams]="{ view: 'public' }"
        class="px-3 py-1.5 rounded-lg border border-surface-border bg-surface-card/60 hover:border-brand-gold/40 text-text-secondary hover:text-brand-gold transition-all flex items-center gap-1.5 shadow-sm"
        [title]="langService.isArabic() ? 'الرئيسية' : 'Home'"
      >
        <app-icon name="home" [size]="14" />
        <span>{{ langService.isArabic() ? 'الرئيسية' : 'Home' }}</span>
      </a>

      @if (authService.isStudent()) {
        <a
          routerLink="/student"
          class="px-3 py-1.5 rounded-lg border border-surface-border bg-surface-card/60 hover:border-brand-gold/40 text-text-secondary hover:text-brand-gold transition-all flex items-center gap-1.5 shadow-sm"
          [title]="langService.isArabic() ? 'المذاكرة' : 'Dashboard'"
        >
          <app-icon name="book-open" [size]="14" />
          <span>{{ langService.isArabic() ? 'المذاكرة' : 'Dashboard' }}</span>
        </a>
      }
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderAuthNavComponent {
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
}
