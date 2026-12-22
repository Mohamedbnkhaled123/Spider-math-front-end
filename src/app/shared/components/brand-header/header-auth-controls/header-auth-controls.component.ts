import { Component, ChangeDetectionStrategy, computed, inject, input, output } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs/operators';

import { AppIconComponent } from '../../app-icon/app-icon.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

import type { IHeaderActivePortal } from './header-auth-controls.models';
export type { IHeaderActivePortal } from './header-auth-controls.models';

@Component({
  selector: 'app-header-auth-controls',
  standalone: true,
  imports: [RouterLink, AppIconComponent],
  templateUrl: './header-auth-controls.component.html',
  styleUrl: './header-auth-controls.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderAuthControlsComponent {
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  private readonly router = inject(Router);

  readonly activePortal = input<IHeaderActivePortal | null>(null);
  readonly isCopiedToastVisible = input<boolean>(false);

  readonly copyHaCodeRequested = output<{ code: string; event: Event }>();
  readonly logoutRequested = output<void>();

  private readonly currentPath = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => (e.urlAfterRedirects || e.url || '').split('?')[0].split('#')[0]),
      startWith((this.router.url || '').split('?')[0].split('#')[0])
    ),
    { initialValue: (this.router.url || '').split('?')[0].split('#')[0] }
  );

  readonly showPortalCta = computed<boolean>(() => {
    const portal = this.activePortal();
    if (!portal) return false;
    const normalizedCurrent = this.currentPath().replace(/\/+$/, '') || '/';
    const normalizedPortal = portal.route.replace(/\/+$/, '') || '/';
    return normalizedCurrent !== normalizedPortal;
  });
}
