import {
  Component,
  ChangeDetectionStrategy,
  input,
  computed,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';
import katex from 'katex';
import {
  ISafeMathToken,
  parseMathTokens,
  normalizeForKaTeX,
  ensureKatexStylesLoaded
} from './math-formula.models';
import {
  buildSpiderMathClipboardHtml,
  serializeSelectionRangeWithMathTokens
} from '../../utils/question-copy.util';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 1: Universal Mathematical Rendering Engine (KaTeX)
 * 
 * - Parses text into tokens: plain text vs $inline$ vs $$block$$
 * - Isolates formulas with dir="ltr" and unicode-bidi: isolate inside Arabic text
 * - Server-Side Rendering (SSR) safe: KaTeX renders to string synchronously
 */
@Component({
  selector: 'app-math-formula',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './math-formula.component.html',
  styleUrl: './math-formula.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MathFormulaComponent {
  private readonly sanitizer = inject(DomSanitizer);

  // Inputs
  readonly text = input<string>('');
  readonly inline = input<boolean>(true);
  readonly dir = input<'auto' | 'ltr' | 'rtl'>('auto');

  // Computed parsed & rendered tokens
  readonly safeTokens = computed<ISafeMathToken[]>(() => {
    const rawContent = this.text();
    if (!rawContent) return [];

    const rawTokens = parseMathTokens(rawContent);
    return rawTokens.map((token) => {
      if (token.type === 'TEXT') {
        return token;
      }

      ensureKatexStylesLoaded();
      const isBlock = token.type === 'BLOCK_MATH' || (!this.inline() && rawTokens.length === 1);
      try {
        const katexInput = normalizeForKaTeX(token.raw);
        const rendered = katex.renderToString(katexInput, {
          displayMode: isBlock,
          throwOnError: false,
          strict: 'ignore',
          output: 'htmlAndMathml'
        });

        // Eliminate hollow broken placeholder boxes (such as KaTeX PUA \uE020 for not-equal)
        const sanitizedRendered = rendered
          .replace(/<span class="mrel"><span class="mrel"><span class="mord katex-vbox">[\s\S]*?<\/span><\/span><span class="mspace nobreak"><\/span><span class="mrel">=<\/span><\/span>/g, '<span class="mrel">≠</span>')
          .replace(/\uE020/g, '≠');

        const displayStyle = isBlock ? 'block' : 'inline-block';
        const wrappedHtml = `<span class="math-katex-wrap" dir="ltr" style="unicode-bidi: isolate; display: ${displayStyle};">${sanitizedRendered}</span>`;

        return {
          ...token,
          safeHtml: this.sanitizer.bypassSecurityTrustHtml(wrappedHtml)
        };
      } catch {
        const cleanRaw = token.raw.replace(/\\\$/g, '').replace(/\$/g, '');
        const escaped = this.escapeHtml(cleanRaw);
        const fallbackHtml = `<span class="math-katex-error font-mono text-xs text-rose-500" dir="ltr">${escaped}</span>`;
        return {
          ...token,
          safeHtml: this.sanitizer.bypassSecurityTrustHtml(fallbackHtml)
        };
      }
    });
  });

  onCopy(event: ClipboardEvent): void {
    if (typeof window === 'undefined') return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;

    const result = serializeSelectionRangeWithMathTokens(sel.getRangeAt(0));
    if (!result || !result.hasMathTokens) return;

    event.preventDefault();
    event.stopPropagation();
    event.clipboardData?.setData('text/plain', result.plainText);
    event.clipboardData?.setData(
      'text/html',
      buildSpiderMathClipboardHtml(result.plainText, result.rawText)
    );
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
