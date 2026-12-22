import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../app-icon/app-icon.component';
import { MathFormulaComponent } from '../../math-formula/math-formula.component';
import { parseMathTokens, resolveMathTextDirection } from '../../math-formula/math-formula.models';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';

/**
 * Bluebook SAT-style client-side question stem highlighter.
 * Safe with RTL Arabic, LTR English, and KaTeX math formulas (zero innerHTML mutation).
 */
import type { IHighlightableStemSegment } from './question-stem-highlighter.models';
export type { IHighlightableStemSegment } from './question-stem-highlighter.models';

@Component({
  selector: 'app-question-stem-highlighter',
  standalone: true,
  imports: [CommonModule, AppIconComponent, MathFormulaComponent],
  templateUrl: './question-stem-highlighter.component.html',
  styleUrl: './question-stem-highlighter.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class QuestionStemHighlighterComponent {
  readonly langService = inject(LangService);

  readonly text = input<string>('');
  readonly enabled = input<boolean>(true);
  readonly highlightedIndices = input<ReadonlyArray<number>>([]);

  readonly highlightsChanged = output<number[]>();
  readonly highlightsCleared = output<void>();

  readonly isHighlighterActive = signal<boolean>(false);
  private isPointerPainting = false;
  private paintMode: 'ADD' | 'REMOVE' = 'ADD';

  readonly highlightedSet = computed(() => new Set<number>(this.highlightedIndices()));
  readonly hasHighlights = computed(() => this.highlightedIndices().length > 0);
  readonly stemDir = computed(() => resolveMathTextDirection(this.text(), 'auto'));

  readonly segments = computed<IHighlightableStemSegment[]>(() => {
    const raw = this.text() || '';
    if (!raw) return [];
    const tokens = parseMathTokens(raw);
    const out: IHighlightableStemSegment[] = [];
    let idx = 0;

    for (const token of tokens) {
      if (token.type === 'TEXT') {
        const parts = token.raw.split(/(\s+)/);
        for (const part of parts) {
          if (!part) continue;
          if (/^\s+$/.test(part)) {
            out.push({ kind: 'SPACE', text: part, highlightIdx: null });
          } else {
            out.push({ kind: 'WORD', text: part, highlightIdx: idx++ });
          }
        }
      } else {
        const wrapped = token.type === 'BLOCK_MATH' ? `$$${token.raw}$$` : `$${token.raw}$`;
        out.push({ kind: 'MATH', text: wrapped, highlightIdx: idx++ });
      }
    }
    return out;
  });

  toggleHighlighterMode(): void {
    this.isHighlighterActive.update((v) => !v);
    this.isPointerPainting = false;
  }

  onClearHighlights(): void {
    this.isPointerPainting = false;
    this.highlightsCleared.emit();
  }

  onSegmentPointerDown(highlightIdx: number | null, event: PointerEvent): void {
    if (!this.enabled() || !this.isHighlighterActive() || highlightIdx === null) return;
    event.preventDefault();
    const currentlyHighlighted = this.highlightedSet().has(highlightIdx);
    this.paintMode = currentlyHighlighted ? 'REMOVE' : 'ADD';
    this.isPointerPainting = true;
    this.applyHighlightToIndex(highlightIdx, this.paintMode);
  }

  onSegmentPointerEnter(highlightIdx: number | null): void {
    if (!this.enabled() || !this.isHighlighterActive() || !this.isPointerPainting || highlightIdx === null) {
      return;
    }
    this.applyHighlightToIndex(highlightIdx, this.paintMode);
  }

  onPointerEnd(): void {
    this.isPointerPainting = false;
  }

  onSegmentKeydown(highlightIdx: number | null, event: KeyboardEvent): void {
    if (!this.enabled() || !this.isHighlighterActive() || highlightIdx === null) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const mode = this.highlightedSet().has(highlightIdx) ? 'REMOVE' : 'ADD';
      this.applyHighlightToIndex(highlightIdx, mode);
    }
  }

  private applyHighlightToIndex(highlightIdx: number, mode: 'ADD' | 'REMOVE'): void {
    const next = new Set<number>(this.highlightedIndices());
    if (mode === 'ADD') {
      if (next.has(highlightIdx)) return;
      next.add(highlightIdx);
    } else {
      if (!next.has(highlightIdx)) return;
      next.delete(highlightIdx);
    }
    this.highlightsChanged.emit(Array.from(next).sort((a, b) => a - b));
  }
}
