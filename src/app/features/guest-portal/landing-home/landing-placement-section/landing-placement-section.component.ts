import { Component, ChangeDetectionStrategy, input, output, inject } from '@angular/core';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import type { IPlacementSectionCopy } from '../landing-cms-copy.util';

@Component({
  selector: 'app-landing-placement-section',
  standalone: true,
  imports: [AppIconComponent],
  templateUrl: './landing-placement-section.component.html',
  styleUrl: './landing-placement-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingPlacementSectionComponent {
  readonly langService = inject(LangService);

  readonly sectionCopy = input.required<IPlacementSectionCopy>();
  readonly features = input<readonly string[]>([]);
  readonly openPlacement = output<void>();
}
