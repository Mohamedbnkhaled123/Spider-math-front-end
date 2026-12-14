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
  templateUrl: './header-auth-controls.component.html',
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
