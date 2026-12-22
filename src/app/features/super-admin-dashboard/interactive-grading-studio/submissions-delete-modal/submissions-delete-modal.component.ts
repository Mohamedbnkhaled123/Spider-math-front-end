import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-submissions-delete-modal',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './submissions-delete-modal.component.html',
  styleUrl: './submissions-delete-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SubmissionsDeleteModalComponent {
  readonly langService = inject(LangService);

  readonly isOpen = input.required<boolean>();
  readonly targetCount = input.required<number>();
  readonly mode = input.required<'HIDE_FROM_TEACHER' | 'PERMANENT_DELETE'>();
  readonly isDeleting = input<boolean>(false);

  readonly modeChange = output<'HIDE_FROM_TEACHER' | 'PERMANENT_DELETE'>();
  readonly closeRequested = output<void>();
  readonly confirmRequested = output<void>();
}
