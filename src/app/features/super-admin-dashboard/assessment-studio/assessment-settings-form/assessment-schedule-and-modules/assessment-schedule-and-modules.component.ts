import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { ScheduleAlarmPickerComponent } from '../../../../../shared/components/schedule-alarm-picker/schedule-alarm-picker.component';
import { AssessmentSettingsFormValue } from '../../assessment-studio.models';

import type { AttemptOptionItem, AssessmentSettingsFieldPatch } from './assessment-schedule-and-modules.models';
export type { AttemptOptionItem, AssessmentSettingsFieldPatch } from './assessment-schedule-and-modules.models';

@Component({
  selector: 'app-assessment-schedule-and-modules',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, ScheduleAlarmPickerComponent],
  templateUrl: './assessment-schedule-and-modules.component.html',
  styleUrl: './assessment-schedule-and-modules.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AssessmentScheduleAndModulesComponent {
  readonly langService = inject(LangService);

  readonly mode = input<'create' | 'edit'>('create');
  readonly formValue = input.required<AssessmentSettingsFormValue>();
  readonly hasEssayQuestions = input<boolean>(false);
  readonly isLectureGateActive = input<boolean>(false);
  readonly attemptOptions = input<readonly AttemptOptionItem[]>([]);

  readonly fieldPatched = output<AssessmentSettingsFieldPatch>();
  readonly fieldsPatched = output<Partial<AssessmentSettingsFormValue>>();
  readonly multiModuleToggled = output<void>();

  patchField<K extends keyof AssessmentSettingsFormValue>(
    key: K,
    value: AssessmentSettingsFormValue[K]
  ): void {
    this.fieldPatched.emit({ key, value });
  }

  toggleDelayedAnswerReveal(): void {
    const nextDelayed = !this.formValue().delayedAnswerReveal;
    const patch: Partial<AssessmentSettingsFormValue> = {
      delayedAnswerReveal: nextDelayed
    };
    if (nextDelayed && !this.formValue().isScheduled) {
      patch.isScheduled = true;
    }
    this.fieldsPatched.emit(patch);
  }

  isAttemptSelected(val: number): boolean {
    const current = this.formValue().maxAttempts;
    return val === 99 ? current >= 90 : current === val;
  }
}
