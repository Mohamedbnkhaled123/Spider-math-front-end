import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { CurriculumGradesStore } from '../../services/curriculum-grades.store';

@Component({
  selector: 'app-active-grades-modals',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './active-grades-modals.component.html',
  styleUrl: './active-grades-modals.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ActiveGradesModalsComponent {
  readonly langService = inject(LangService);
  readonly store = inject(CurriculumGradesStore);
}
