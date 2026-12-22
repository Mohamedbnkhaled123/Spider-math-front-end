import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { CmsConfigAdminItem } from '../../leads-and-landing-cms.models';
import { CmsCopyLocale } from '../cms-locale-copy-tab.component';

type CmsSectionStringFieldKey =
  | 'placementRibbonAr'
  | 'placementRibbonEn'
  | 'placementCtaAr'
  | 'placementCtaEn'
  | 'placementHeadlineAr'
  | 'placementHeadlineEn'
  | 'placementSubtitleAr'
  | 'placementSubtitleEn'
  | 'placementFeature1Ar'
  | 'placementFeature1En'
  | 'placementFeature2Ar'
  | 'placementFeature2En'
  | 'placementFeature3Ar'
  | 'placementFeature3En'
  | 'curriculumBadgeAr'
  | 'curriculumBadgeEn'
  | 'curriculumTitleAr'
  | 'curriculumTitleEn'
  | 'curriculumSubtitleAr'
  | 'curriculumSubtitleEn'
  | 'testimonialsBadgeAr'
  | 'testimonialsBadgeEn'
  | 'testimonialsTitleAr'
  | 'testimonialsTitleEn'
  | 'testimonialsSubtitleAr'
  | 'testimonialsSubtitleEn';

@Component({
  selector: 'app-cms-locale-sections-copy',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './cms-locale-sections-copy.component.html',
  styleUrl: './cms-locale-sections-copy.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class CmsLocaleSectionsCopyComponent {
  readonly langService = inject(LangService);

  readonly cms = input.required<CmsConfigAdminItem>();
  readonly locale = input.required<CmsCopyLocale>();
  readonly cmsChanged = output<CmsConfigAdminItem>();

  readonly isEn = computed<boolean>(() => this.locale() === 'EN');
  readonly testIdSuffix = computed<string>(() => (this.isEn() ? 'en' : 'ar'));

  getField(arKey: CmsSectionStringFieldKey, enKey: CmsSectionStringFieldKey): string {
    const key = this.isEn() ? enKey : arKey;
    return (this.cms()[key] as string) || '';
  }

  setField(
    arKey: CmsSectionStringFieldKey,
    enKey: CmsSectionStringFieldKey,
    value: string
  ): void {
    const key = this.isEn() ? enKey : arKey;
    this.cmsChanged.emit({
      ...this.cms(),
      [key]: value
    });
  }
}
