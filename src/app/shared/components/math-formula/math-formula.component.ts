import {
  Component,
  ChangeDetectionStrategy,
  input,
  computed,
  effect,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';
import katex from 'katex';
import {
  ISafeMathToken,
  parseMathTokens,
  normalizeForKaTeX,
  ensureKatexStylesLoaded,
  sanitizeKatexRenderedHtml,
  resolveMathTextDirection
} from './math-formula.models';
import {
  buildSpiderMathClipboardHtml,
  serializeSelectionRangeWithMathTokens
} from '../../utils/question-copy.util';
import { escapeHtml } from '../../utils/escape-html.util';

export interface ISafeMathLine {
  dir: 'rtl' | 'ltr';
  tokens: ISafeMathToken[];
}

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
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.math-formula-block-host]': 'isBlockLayout()'
  }
})
export class MathFormulaComponent {
  private readonly sanitizer = inject(DomSanitizer);

  // Inputs
  readonly text = input<string>('');
  readonly inline = input<boolean>(true);
  readonly block = input<boolean>(false);
  readonly dir = input<'auto' | 'ltr' | 'rtl'>('auto');
  readonly resolvedDir = computed(() => resolveMathTextDirection(this.text(), this.dir()));

  readonly hasMultilineContent = computed(() =>
    this.safeTokens().some((token) => token.type === 'TEXT' && token.raw.includes('\n'))
  );

  readonly isBlockLayout = computed(() => this.block() || this.hasMultilineContent());

  readonly safeLines = computed<ISafeMathLine[]>(() => {
    const tokens = this.safeTokens();
    if (!tokens.length) return [];

    const rawLines: ISafeMathToken[][] = [[]];
    for (const token of tokens) {
      if (token.type !== 'TEXT' || !token.raw.includes('\n')) {
        rawLines[rawLines.length - 1].push(token);
        continue;
      }
      const parts = token.raw.split('\n');
      for (let i = 0; i < parts.length; i++) {
        if (i > 0) {
          rawLines.push([]);
        }
        if (parts[i]) {
          rawLines[rawLines.length - 1].push({ type: 'TEXT', raw: parts[i] });
        }
      }
    }

    const requestedDir = this.dir();
    const fallbackDir = this.resolvedDir();
    return rawLines.map((lineTokens) => {
      if (requestedDir === 'rtl' || requestedDir === 'ltr') {
        return { dir: requestedDir, tokens: lineTokens };
      }
      const plainLineText = lineTokens
        .filter((t) => t.type === 'TEXT')
        .map((t) => t.raw)
        .join('');
      let lineDir: 'rtl' | 'ltr' = fallbackDir;
      if (/[\u0600-\u06FF]/.test(plainLineText)) {
        lineDir = 'rtl';
      } else if (/[a-zA-Z]/.test(plainLineText)) {
        lineDir = 'ltr';
      }
      return {
        dir: lineDir,
        tokens: lineTokens
      };
    });
  });

  constructor() {
    effect(() => {
      if (this.safeTokens().some((token) => token.type !== 'TEXT')) {
        ensureKatexStylesLoaded();
      }
    });
  }

  // Computed parsed & rendered tokens
  readonly safeTokens = computed<ISafeMathToken[]>(() => {
    const rawContent = this.text();
    if (!rawContent) return [];

    const rawTokens = parseMathTokens(rawContent);
    return rawTokens.map((token) => {
      if (token.type === 'TEXT') {
        return token;
      }

      const isTableOrWideEnv =
        /\\begin\{(?:array|tabular)\}/i.test(token.raw) ||
        (token.raw.length > 40 &&
          /\\begin\{(?:matrix|bmatrix|pmatrix|vmatrix|Vmatrix|Bmatrix|cases|aligned|gathered)\}/i.test(
            token.raw
          ));
      const isBlock =
        token.type === 'BLOCK_MATH' ||
        isTableOrWideEnv ||
        (!this.inline() && rawTokens.length === 1);
      try {
        const katexInput = normalizeForKaTeX(token.raw);
        const rendered = katex.renderToString(katexInput, {
          displayMode: isBlock,
          throwOnError: false,
          strict: 'ignore',
          output: 'htmlAndMathml'
        });

        // Eliminate hollow broken placeholder boxes (such as KaTeX PUA \uE020 for \neq and \not\subset)
        const sanitizedRendered = sanitizeKatexRenderedHtml(rendered);

        const wrapStyle = isBlock
          ? 'unicode-bidi: isolate; display: block; width: max-content; margin: 0 auto;'
          : 'unicode-bidi: isolate; display: inline-block;';
        const wrappedHtml = `<span class="math-katex-wrap" dir="ltr" style="${wrapStyle}">${sanitizedRendered}</span>`;

        return {
          ...token,
          isBlock,
          safeHtml: this.sanitizer.bypassSecurityTrustHtml(wrappedHtml)
        };
      } catch {
        const cleanRaw = token.raw.replace(/\\\$/g, '').replace(/\$/g, '');
        const escaped = escapeHtml(cleanRaw);
        const fallbackHtml = `<span class="math-katex-error font-mono text-xs text-rose-500" dir="ltr">${escaped}</span>`;
        return {
          ...token,
          isBlock,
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
}
