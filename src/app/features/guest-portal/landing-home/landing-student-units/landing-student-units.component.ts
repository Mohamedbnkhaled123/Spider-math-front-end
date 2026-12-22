import { Component, ChangeDetectionStrategy, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IUserDto } from '../../../../core/auth/auth.service';
import { getUnitMathTheme, getUnitMediaCounts, isUnitContentEmpty } from '../../../../core/utils/unit-math-art.util';
import {
  hasItemDiscount,
  getItemDiscountPercentage,
  getItemOriginalPriceEgp
} from '../../../../core/utils/unit-pricing.util';

@Component({
  selector: 'app-landing-student-units',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent],
  templateUrl: './landing-student-units.component.html',
  styleUrl: './landing-student-units.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingStudentUnitsComponent {
  readonly langService = inject(LangService);

  readonly currentStudent = input<IUserDto | null>(null);
  readonly units = input<readonly any[]>([]);
  readonly isLoading = input<boolean>(false);

  readonly exploreOtherTracks = output<void>();
  readonly unitClicked = output<{ unit: any; event?: Event }>();

  getUnitMathArt(unit: any, idx: number) {
    return getUnitMathTheme(unit, idx);
  }

  isUnitEmpty(unit: any): boolean {
    return isUnitContentEmpty(unit);
  }

  getUnitMedia(unit: any) {
    return getUnitMediaCounts(unit);
  }

  hasUnitDiscount(unit: any): boolean {
    return hasItemDiscount(unit);
  }

  getUnitDiscountPct(unit: any): number {
    return getItemDiscountPercentage(unit);
  }

  getUnitOriginalPrice(unit: any): number {
    return getItemOriginalPriceEgp(unit);
  }

  onUnitSelect(unit: any, event?: Event): void {
    this.unitClicked.emit({ unit, event });
  }
}
