import { Component, ChangeDetectionStrategy, computed, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IScheduleItem, IPricingPackage } from '../../../../core/services/public-discovery.models';
import { CurriculumCode, AcademicTermCode } from '../../../../core/constants/curriculum-tree.constant';
import {
  hasItemDiscount,
  getItemDiscountPercentage
} from '../../../../core/utils/unit-pricing.util';
import {
  convertCairoTimeSlotToLocal,
  getLocalTimeZoneLabel
} from '../../../../shared/utils/format-date.util';
import { ILandingSectionHeaderCopy } from '../landing-cms-copy.util';

@Component({
  selector: 'app-landing-schedule-pricing',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent],
  templateUrl: './landing-schedule-pricing.component.html',
  styleUrl: './landing-schedule-pricing.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingSchedulePricingComponent {
  readonly langService = inject(LangService);

  readonly schedules = input<readonly IScheduleItem[]>([]);
  readonly scheduleCopy = input.required<ILandingSectionHeaderCopy>();
  readonly showPricingPackages = input<boolean>(false);
  readonly pricingCopy = input.required<ILandingSectionHeaderCopy>();
  readonly filteredPackages = input<readonly IPricingPackage[]>([]);
  readonly selectedCurriculum = input<CurriculumCode>('EGYPTIAN');
  readonly selectedGradeLevel = input<string>('SEC_3');
  readonly selectedTerm = input<AcademicTermCode>('TERM_1');

  readonly whatsappRequested = output<void>();

  readonly localTimeZoneLabel = computed(() =>
    getLocalTimeZoneLabel(this.langService.isArabic())
  );

  formatScheduleTimeSlot(timeSlot?: string | null): string {
    return convertCairoTimeSlotToLocal(timeSlot, this.langService.isArabic()).text;
  }

  hasPackageDiscount(pkg: IPricingPackage): boolean {
    return hasItemDiscount(pkg);
  }

  getPackageDiscountPct(pkg: IPricingPackage): number {
    return getItemDiscountPercentage(pkg);
  }
}
