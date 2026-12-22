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
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { CmsConfigAdminItem } from '../leads-and-landing-cms.models';
import { CmsLocaleSectionsCopyComponent } from './cms-locale-sections-copy/cms-locale-sections-copy.component';

export type CmsCopyLocale = 'AR' | 'EN';

type CmsStringFieldKey =
  | 'announcementBannerText'
  | 'announcementBannerTextEn'
  | 'heroCtaPrimaryAr'
  | 'heroCtaPrimaryEn'
  | 'heroHeadlineAr'
  | 'heroHeadlineEn'
  | 'heroSubheadlineAr'
  | 'heroSubheadlineEn'
  | 'aboutHeadlineAr'
  | 'aboutHeadlineEn'
  | 'teacherNameAr'
  | 'teacherNameEn'
  | 'teacherTitleAr'
  | 'teacherTitleEn'
  | 'teacherBioAr'
  | 'teacherBioEn'
  | 'teacherWhatsappCtaAr'
  | 'teacherWhatsappCtaEn'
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
  selector: 'app-cms-locale-copy-tab',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, CmsLocaleSectionsCopyComponent],
  templateUrl: './cms-locale-copy-tab.component.html',
  styleUrl: './cms-locale-copy-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CmsLocaleCopyTabComponent {
  readonly langService = inject(LangService);

  readonly cms = input.required<CmsConfigAdminItem>();
  readonly locale = input.required<CmsCopyLocale>();
  readonly newQualification = input<string>('');

  readonly cmsChanged = output<CmsConfigAdminItem>();
  readonly toggleAnnouncementRequested = output<void>();
  readonly newQualificationChange = output<string>();
  readonly qualificationAdded = output<void>();
  readonly qualificationRemoved = output<number>();

  readonly isEn = computed<boolean>(() => this.locale() === 'EN');
  readonly testIdSuffix = computed<string>(() => (this.isEn() ? 'en' : 'ar'));

  readonly qualifications = computed<string[]>(() =>
    this.isEn()
      ? this.cms().teacherQualificationsEn || []
      : this.cms().teacherQualificationsAr || []
  );

  getField(arKey: CmsStringFieldKey, enKey: CmsStringFieldKey): string {
    const key = this.isEn() ? enKey : arKey;
    return (this.cms()[key] as string) || '';
  }

  setField(arKey: CmsStringFieldKey, enKey: CmsStringFieldKey, value: string): void {
    const key = this.isEn() ? enKey : arKey;
    this.cmsChanged.emit({
      ...this.cms(),
      [key]: value
    });
  }
}
