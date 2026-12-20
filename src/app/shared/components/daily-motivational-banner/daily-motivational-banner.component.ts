import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  IDailyMotivationalMessage,
  IResolvedDailyMessage
} from '../../../core/services/analytics.models';
import { resolveLocalDailyMessage } from '../../../core/services/public-discovery.defaults';

@Component({
  selector: 'app-daily-motivational-banner',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './daily-motivational-banner.component.html',
  styleUrls: ['./daily-motivational-banner.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class DailyMotivationalBannerComponent {
  readonly langService = inject(LangService);
  readonly message = input<IDailyMotivationalMessage | IResolvedDailyMessage | null>(null);

  readonly resolvedText = computed<string>(() => {
    const msg = this.message() ?? resolveLocalDailyMessage();
    const isAr = this.langService.isArabic();
    const ar = (msg.ar || '').trim();
    const en = (msg.en || '').trim();
    if (isAr) {
      return ar || resolveLocalDailyMessage().ar;
    }
    return en || resolveLocalDailyMessage().en;
  });
}
