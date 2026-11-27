import { Component, ChangeDetectionStrategy, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AppIconComponent } from '../../app-icon/app-icon.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

export interface IHeaderActivePortal {
  readonly route: string;
  readonly label: string;
}

@Component({
  selector: 'app-header-auth-controls',
  standalone: true,
  imports: [RouterLink, AppIconComponent],
  template: `
    <div class="flex items-center gap-2 pl-1 rtl:pr-1 rtl:pl-0">
      <!-- Permanent Monospace Student HAxxxx Code with Copy Action -->
      @if (authService.currentUser()?.student_ha_code; as haCode) {
        <button
          type="button"
          (click)="copyHaCodeRequested.emit({ code: haCode, event: $event })"
          class="ha-code-badge hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-card border border-brand-gold/40 text-xs font-bold text-brand-gold font-numeric shadow-sm hover:border-brand-gold transition-all cursor-pointer group"
          [title]="langService.isArabic() ? 'نسخ الكود' : 'Copy Code'"
        >
          <span>{{ haCode }}</span>
          <app-icon name="copy" [size]="12" className="text-brand-gold group-hover:scale-110 transition-transform" />
        </button>
      }

      <!-- Glowing XP Pill (Students only) -->
      @if (authService.isStudent()) {
        <span class="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-card border border-brand-gold/30 text-xs font-bold text-brand-gold font-numeric shadow-sm whitespace-nowrap shrink-0">
          <span>{{ authService.currentUser()?.total_xp ?? 0 }} {{ langService.isArabic() ? 'نقطة' : 'XP' }}</span>
        </span>
      }

      <!-- Direct Role-Based Dashboard CTA Button -->
      @if (activePortal(); as portal) {
        <a
          [routerLink]="portal.route"
          class="btn-gold-metallic px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-bold text-slate-950 rounded-lg shadow-sm hover:scale-[1.02] transition-transform flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          <span class="hidden sm:inline">{{ portal.label }}</span>
          <span class="sm:hidden">{{ langService.isArabic() ? 'اللوحة' : 'Admin' }}</span>
        </a>
      }

      <!-- Desktop Sign Out Button (Visible on xl+ where there is no collapsed menu drawer) -->
      <button
        type="button"
        (click)="logoutRequested.emit()"
        class="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-feedback-danger/30 bg-surface-card/60 hover:bg-feedback-danger/10 hover:border-feedback-danger/50 text-xs font-bold text-feedback-danger transition-all cursor-pointer shadow-sm active:scale-95 shrink-0"
        [title]="langService.isArabic() ? 'خروج' : 'Logout'"
      >
        <app-icon name="log-out" [size]="14" />
        <span>{{ langService.isArabic() ? 'خروج' : 'Logout' }}</span>
      </button>
    </div>

    <!-- Copied HA Code Toast Notification -->
    @if (isCopiedToastVisible()) {
      <div class="fixed bottom-6 left-1/2 -translate-x-1/2 z-layer-modal px-4 py-2 rounded-xl bg-slate-950/95 text-white border border-brand-gold/40 shadow-2xl text-xs font-bold flex items-center gap-2 animate-bounce-subtle">
        <app-icon name="check" [size]="14" className="text-brand-gold" />
        <span>{{ langService.isArabic() ? 'تم نسخ الكود' : 'Code copied!' }}</span>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderAuthControlsComponent {
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);

  readonly activePortal = input<IHeaderActivePortal | null>(null);
  readonly isCopiedToastVisible = input<boolean>(false);

  readonly copyHaCodeRequested = output<{ code: string; event: Event }>();
  readonly logoutRequested = output<void>();
}
