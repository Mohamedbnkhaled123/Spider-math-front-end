import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { DEFAULT_DAILY_MOTIVATIONAL_MESSAGES } from '../../../../core/services/public-discovery.defaults';
import { IDailyMotivationalMessage } from '../../../../core/services/analytics.models';
import { CmsConfigAdminItem } from '../leads-and-landing-cms.models';

@Component({
  selector: 'app-cms-analytics-social-tab',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './cms-analytics-social-tab.component.html',
  styleUrl: './cms-analytics-social-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CmsAnalyticsSocialTabComponent {
  readonly langService = inject(LangService);

  readonly cms = input.required<CmsConfigAdminItem>();
  readonly cmsChanged = output<CmsConfigAdminItem>();

  readonly newMessageAr = signal<string>('');
  readonly newMessageEn = signal<string>('');

  readonly messages = computed<IDailyMotivationalMessage[]>(
    () => this.cms().dailyMotivationalMessages ?? []
  );

  readonly isSocialProofEnabled = computed<boolean>(
    () => this.cms().showPublicSocialProof ?? true
  );

  toggleSocialProof(): void {
    const curr = this.cms();
    this.cmsChanged.emit({
      ...curr,
      showPublicSocialProof: !(curr.showPublicSocialProof ?? true)
    });
  }

  addMessage(): void {
    const ar = this.newMessageAr().trim();
    const en = this.newMessageEn().trim();
    if (ar.length < 2 || en.length < 2) return;

    const currentList = this.messages();
    if (currentList.length >= 100) return;

    this.cmsChanged.emit({
      ...this.cms(),
      dailyMotivationalMessages: [...currentList, { ar, en }]
    });
    this.newMessageAr.set('');
    this.newMessageEn.set('');
  }

  updateMessageField(index: number, field: 'ar' | 'en', value: string): void {
    const updated = this.messages().map((item, i) =>
      i === index ? { ...item, [field]: value } : item
    );
    this.cmsChanged.emit({
      ...this.cms(),
      dailyMotivationalMessages: updated
    });
  }

  removeMessage(index: number): void {
    const currentList = this.messages();
    if (currentList.length <= 1) return;
    this.cmsChanged.emit({
      ...this.cms(),
      dailyMotivationalMessages: currentList.filter((_, i) => i !== index)
    });
  }

  restoreDefaultMessages(): void {
    this.cmsChanged.emit({
      ...this.cms(),
      dailyMotivationalMessages: DEFAULT_DAILY_MOTIVATIONAL_MESSAGES.map((m) => ({ ...m }))
    });
  }
}
