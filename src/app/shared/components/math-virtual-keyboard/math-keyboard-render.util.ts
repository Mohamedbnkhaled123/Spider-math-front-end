import katex from 'katex';
import {
  ensureKatexStylesLoaded,
  normalizeForKaTeX,
  sanitizeKatexRenderedHtml
} from '../math-formula/math-formula.models';
import { IParsedMathSymbol, VisualTemplateType } from './math-virtual-keyboard.models';

const KEY_KATEX_HTML_CACHE = new Map<string, string>();

export function renderStaticKeyKatex(displayLatex: string): string {
  const cached = KEY_KATEX_HTML_CACHE.get(displayLatex);
  if (cached !== undefined) return cached;
  ensureKatexStylesLoaded();
  try {
    const html = sanitizeKatexRenderedHtml(
      katex.renderToString(displayLatex, {
        displayMode: false,
        throwOnError: false,
        strict: 'ignore',
        output: 'html'
      })
    );
    KEY_KATEX_HTML_CACHE.set(displayLatex, html);
    return html;
  } catch {
    return '';
  }
}

export function renderLiveTemplateKatex(latex: string): string | null {
  if (!latex) return null;
  ensureKatexStylesLoaded();
  try {
    return sanitizeKatexRenderedHtml(
      katex.renderToString(normalizeForKaTeX(latex), {
        displayMode: false,
        throwOnError: false,
        strict: 'ignore',
        output: 'html'
      })
    );
  } catch {
    return null;
  }
}

export function fallbackCopyTextToClipboard(text: string): void {
  if (typeof document === 'undefined') return;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', 'true');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    // Ignore unsupported execCommand environments
  } finally {
    document.body.removeChild(ta);
  }
}

export function copyLatexTextToClipboard(text: string, onCopied: () => void): void {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(onCopied, () => {
      fallbackCopyTextToClipboard(text);
      onCopied();
    });
    return;
  }

  fallbackCopyTextToClipboard(text);
  onCopied();
}

export function shouldPreventKeyboardFocusLoss(event: Event): boolean {
  if (
    typeof PointerEvent !== 'undefined' &&
    event instanceof PointerEvent &&
    event.pointerType === 'touch'
  ) {
    return false;
  }
  return true;
}

export function doesCursorSymbolMatchTemplate(
  atCursor: IParsedMathSymbol | null,
  effectiveTemplate: VisualTemplateType
): atCursor is IParsedMathSymbol {
  return (
    !!atCursor &&
    (atCursor.type === effectiveTemplate ||
      (atCursor.type === 'LOG' && effectiveTemplate === 'LOG_BASE'))
  );
}
