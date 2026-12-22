import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { CurriculumGradesStore } from '../services/curriculum-grades.store';
import { ActiveGradesModalsComponent } from './active-grades-modals/active-grades-modals.component';

@Component({
  selector: 'app-active-grades-manager',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, ActiveGradesModalsComponent],
  templateUrl: './active-grades-manager.component.html',
  styleUrl: './active-grades-manager.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class ActiveGradesManagerComponent {
  readonly langService = inject(LangService);
  readonly store = inject(CurriculumGradesStore);
}
