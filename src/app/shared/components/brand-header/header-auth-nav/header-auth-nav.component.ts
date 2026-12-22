import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AppIconComponent } from '../../app-icon/app-icon.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-header-auth-nav',
  standalone: true,
  imports: [RouterLink, AppIconComponent],
  templateUrl: './header-auth-nav.component.html',
  styleUrl: './header-auth-nav.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderAuthNavComponent {
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
}
