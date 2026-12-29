import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  viewChildren
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IAdminAssessmentQuestion } from '@core/models';
import { LangService } from '../../../../../core/seo-theme-i18n/lang.service';
import { IMathTopicItem } from '../../../../../core/services/math-topics.service';
import { AppIconComponent } from '../../../../../shared/components/app-icon/app-icon.component';
import { MathFormulaComponent } from '../../../../../shared/components/math-formula/math-formula.component';
import { IVisualMathEditorTarget } from '../../../../../shared/components/math-virtual-keyboard/math-virtual-keyboard.models';
import {
  IVisualAtomEditRequest,
  VisualMathEditorComponent
} from '../../../../../shared/components/visual-math-editor/visual-math-editor.component';
import { cleanOptionText } from '../../../../../shared/utils/option-formatter.util';
import { AdminQuestionComposerComponent } from '../../../shared/admin-question-composer/admin-question-composer.component';
import { AssessmentItem } from '../../assessment-studio.models';
import { AssessmentEditorStore } from '../../services/assessment-editor.store';

@Component({
  selector: 'app-assessment-questions-list',
  standalone: true,
  imports: [
    CommonModule,
    AppIconComponent,
    MathFormulaComponent,
    AdminQuestionComposerComponent
  ],
  templateUrl: './assessment-questions-list.component.html',
  styleUrl: './assessment-questions-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class AssessmentQuestionsListComponent {
  readonly langService = inject(LangService);
  readonly store = inject(AssessmentEditorStore);

  readonly assessment = input.required<AssessmentItem>();
  readonly cardIdPrefix = input<string>('question-card-');
  readonly inlineEditorTestId = input<string>('inline-question-editor');
  readonly editingQuestionOrder = input<number | null>(null);
  readonly copiedQuestionId = input<string | null>(null);
  readonly topics = input<ReadonlyArray<IMathTopicItem>>([]);
  readonly isGeneratingSolution = input<boolean>(false);

  readonly saveQuestionRequested = output<void>();
  readonly cancelEditRequested = output<void>();
  readonly undoToOriginalRequested = output<void>();
  readonly generateAiSolutionRequested = output<void>();
  readonly keyboardRequested = output<
    HTMLInputElement | HTMLTextAreaElement | IVisualMathEditorTarget
  >();
  readonly atomEditRequested = output<IVisualAtomEditRequest>();
  readonly imagePreviewRequested = output<string>();
  readonly editQuestionRequested = output<IAdminAssessmentQuestion>();
  readonly copyQuestionRequested = output<IAdminAssessmentQuestion>();
  readonly savedCardCopied = output<ClipboardEvent>();
  readonly scrollToComposerRequested = output<void>();

  readonly questionComposers = viewChildren(AdminQuestionComposerComponent);
  readonly visualEditors = computed<readonly VisualMathEditorComponent[]>(() =>
    this.questionComposers().flatMap((composer) => [...composer.visualEditors()])
  );

  readonly cleanOptionText = cleanOptionText;
  readonly optionPrefixes = ['a:', 'b:', 'c:', 'd:'];
  readonly selectedCount = computed<number>(() => this.store.selectedQuestionIds().size);
  readonly allFilteredSelected = computed<boolean>(() => {
    const filtered = this.store.editorFilteredQuestions();
    const selected = this.store.selectedQuestionIds();
    return filtered.length > 0 && filtered.every((q) => selected.has(q.id));
  });

  isQuestionSelected(id: string): boolean {
    return this.store.selectedQuestionIds().has(id);
  }

  getTopicLabel(topicKey?: string | null): string {
    if (!topicKey) return '';
    const match = this.topics().find((t) => t.key === topicKey);
    if (!match) return topicKey;
    return this.langService.isArabic() ? match.nameAr : match.nameEn;
  }
}
