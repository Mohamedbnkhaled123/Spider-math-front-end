import { parseMathTokens } from '../components/math-formula/math-formula.models';
import { stripUnicodeBidiControls } from '../components/math-formula/math-formula-sanitizer.util';
import { escapeHtml } from './escape-html.util';
import { toVisualMath } from '../components/math-virtual-keyboard/math-virtual-keyboard.models';
import { cleanOptionText, getMcqOptionLabel } from './option-formatter.util';

export const SPIDER_MATH_CLIPBOARD_ATTR = 'data-spider-math';

export interface ICopyableQuestion {
  textAr: string;
  type: string;
  options?: string[];
}

export interface ISerializedMathSelection {
  plainText: string;
  rawText: string;
  hasMathTokens: boolean;
}

const BLOCK_TAGS = new Set([
  'DIV',
  'P',
  'LI',
  'BLOCKQUOTE',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'TR',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6'
]);

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'SVG', 'NOSCRIPT', 'TEMPLATE']);

/**
 * Formats mixed Arabic/English + LaTeX math text for external clipboard consumers (Word, WhatsApp, etc.).
 * Converts ONLY `INLINE_MATH` and `BLOCK_MATH` tokens using `toVisualMath(...)`,
 * preserving `TEXT` tokens verbatim so legitimate currency `$` from `\$` is never stripped.
 */
export function formatMathTextForExternalCopy(raw: string | null | undefined): string {
  if (!raw) return '';

  const tokens = parseMathTokens(raw);
  if (tokens.length === 0) return '';

  const parts: string[] = [];
  let pendingBlockNewline = false;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (token.type === 'TEXT') {
      let textVal = token.raw;
      if (pendingBlockNewline) {
        if (!textVal.startsWith('\n') && !textVal.startsWith('\r\n')) {
          textVal = textVal.replace(/^[ \t]+/, '');
          parts.push('\n');
        }
        pendingBlockNewline = false;
      }
      if (textVal) {
        parts.push(textVal);
      }
      continue;
    }

    const visual = toVisualMath(token.raw).replace(/\\\$/g, '$');

    if (token.type === 'BLOCK_MATH' && tokens.length > 1) {
      if (pendingBlockNewline) {
        parts.push('\n');
        pendingBlockNewline = false;
      } else if (parts.length > 0) {
        const last = parts[parts.length - 1];
        if (!last.endsWith('\n')) {
          parts[parts.length - 1] = last.replace(/[ \t]+$/, '');
          if (parts.some((p) => p.length > 0)) {
            parts.push('\n');
          }
        }
      }
      parts.push(visual);
      if (i + 1 < tokens.length) {
        pendingBlockNewline = true;
      }
    } else {
      if (pendingBlockNewline) {
        parts.push('\n');
        pendingBlockNewline = false;
      }
      parts.push(visual);
    }
  }

  return parts.join('');
}

/**
 * Formats a question and its options (for MCQ) for external copy,
 * strictly excluding correct answers, accepted answers, explanations, and solution links.
 */
export function formatQuestionAndOptionsForExternalCopy(question: ICopyableQuestion): string {
  const questionText = formatMathTextForExternalCopy(question.textAr || '').trim();

  if (question.type === 'MCQ' && Array.isArray(question.options)) {
    const optionLines = question.options
      .map((opt, idx) => {
        const cleaned = cleanOptionText(opt);
        if (!cleaned) return '';
        return `${getMcqOptionLabel(idx)} ${formatMathTextForExternalCopy(cleaned).trim()}`;
      })
      .filter(Boolean);

    if (optionLines.length > 0) {
      return questionText ? `${questionText}\n${optionLines.join('\n')}` : optionLines.join('\n');
    }
  }

  return questionText;
}

/**
 * Builds the lossless raw LaTeX payload for `data-spider-math` when copying a question + options,
 * strictly excluding correct answers, accepted answers, explanations, and solution links.
 */
export function formatQuestionAndOptionsRawPayload(question: ICopyableQuestion): string {
  const rawText = stripUnicodeBidiControls(question.textAr || '').trim();

  if (question.type === 'MCQ' && Array.isArray(question.options)) {
    const optionLines = question.options
      .map((opt, idx) => {
        const cleaned = cleanOptionText(stripUnicodeBidiControls(opt || ''));
        if (!cleaned) return '';
        return `${getMcqOptionLabel(idx)} ${cleaned}`;
      })
      .filter(Boolean);

    if (optionLines.length > 0) {
      return rawText ? `${rawText}\n${optionLines.join('\n')}` : optionLines.join('\n');
    }
  }

  return rawText;
}

/**
 * Wraps readable HTML in a `data-spider-math` container so external rich-text apps paste clean text
 * while `VisualMathEditorComponent` restores lossless LaTeX atoms on paste.
 */
export function buildSpiderMathClipboardHtml(
  plainText: string,
  rawPayloadWithLatex: string
): string {
  const bodyHtml = escapeHtml(plainText).replace(/\r?\n/g, '<br>');
  const encoded = encodeURIComponent(rawPayloadWithLatex);
  return `<div ${SPIDER_MATH_CLIPBOARD_ATTR}="${encoded}">${bodyHtml}</div>`;
}

/**
 * Extracts and decodes the `data-spider-math` attribute if explicitly present in clipboard HTML.
 * Returns `null` when absent or malformed.
 */
export function extractSpiderMathPayloadFromHtml(html: string | null | undefined): string | null {
  if (!html || typeof html !== 'string') return null;
  const match = /\bdata-spider-math\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(html);
  if (!match) return null;
  const rawAttr = match[1] ?? match[2] ?? '';
  if (!rawAttr) return null;
  try {
    return decodeURIComponent(rawAttr);
  } catch {
    return null;
  }
}

/**
 * Serializes a DOM selection Range containing `<app-math-formula>` tokens without MathML/HTML duplication.
 * Returns `null` for collapsed ranges, and `hasMathTokens: false` for pure non-math selections.
 */
export function serializeSelectionRangeWithMathTokens(
  range: Range | null | undefined
): ISerializedMathSelection | null {
  if (!range || range.collapsed) return null;
  if (typeof document === 'undefined' || typeof Node === 'undefined') return null;

  const expanded = range.cloneRange();

  const startEl =
    expanded.startContainer.nodeType === Node.ELEMENT_NODE
      ? (expanded.startContainer as HTMLElement)
      : expanded.startContainer.parentElement;
  const startToken = startEl?.closest?.('.math-katex-token') as HTMLElement | null;
  if (startToken) {
    expanded.setStartBefore(startToken);
  }

  const endEl =
    expanded.endContainer.nodeType === Node.ELEMENT_NODE
      ? (expanded.endContainer as HTMLElement)
      : expanded.endContainer.parentElement;
  const endToken = endEl?.closest?.('.math-katex-token') as HTMLElement | null;
  if (endToken) {
    expanded.setEndAfter(endToken);
  }

  const fragment = expanded.cloneContents();
  let hasMathTokens = false;
  const rawParts: string[] = [];

  const endsWithNewline = (): boolean => {
    for (let i = rawParts.length - 1; i >= 0; i--) {
      if (rawParts[i].length > 0) {
        return rawParts[i].endsWith('\n');
      }
    }
    return false;
  };

  const endsWithWhitespace = (): boolean => {
    for (let i = rawParts.length - 1; i >= 0; i--) {
      if (rawParts[i].length > 0) {
        return /\s$/.test(rawParts[i]);
      }
    }
    return true;
  };

  const hasNonWhitespaceContent = (): boolean => rawParts.some((p) => p.trim().length > 0);

  const walk = (node: Node, insidePlainMathText: boolean): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      let txt = (node.textContent || '')
        .replace(/\u00A0/g, ' ')
        .replace(/[\u200B\uFEFF\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g, '');

      if (!insidePlainMathText) {
        if (!txt.trim()) {
          if (/[\r\n]/.test(txt) || txt.length === 0) {
            return;
          }
          if (endsWithWhitespace()) {
            return;
          }
        } else {
          txt = txt.replace(/\s*\r?\n\s*/g, ' ');
        }
      }

      if (txt) {
        rawParts.push(txt.replace(/\$/g, '\\$'));
      }
      return;
    }

    if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
      node.childNodes.forEach((child) => walk(child, insidePlainMathText));
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (SKIP_TAGS.has(tag)) return;
    if (el.classList.contains('katex-mathml') || el.classList.contains('katex-html')) return;

    if (tag === 'BR') {
      rawParts.push('\n');
      return;
    }

    if (el.classList.contains('math-katex-token')) {
      hasMathTokens = true;
      const rawMath = el.getAttribute('data-raw-math') ?? '';
      const mathType = el.getAttribute('data-math-type') ?? 'INLINE_MATH';
      if (rawMath) {
        rawParts.push(mathType === 'BLOCK_MATH' ? `$$${rawMath}$$` : `$${rawMath}$`);
      }
      return;
    }

    const isPlainMath = insidePlainMathText || el.classList.contains('math-plain-text');
    const isBlock = BLOCK_TAGS.has(tag) || el.classList.contains('math-formula-line');
    const isFlexGapContainer =
      el.classList.contains('flex') ||
      el.classList.contains('inline-flex') ||
      Array.from(el.classList).some((c) => c.startsWith('gap-'));

    const beforeLen = rawParts.length;
    if (isBlock && hasNonWhitespaceContent() && !endsWithNewline()) {
      rawParts.push('\n');
    }

    const childNodes = Array.from(el.childNodes);
    for (let i = 0; i < childNodes.length; i++) {
      const child = childNodes[i];

      if (
        isFlexGapContainer &&
        i > 0 &&
        child.nodeType === Node.ELEMENT_NODE &&
        hasNonWhitespaceContent() &&
        !endsWithWhitespace()
      ) {
        const spaceIdx = rawParts.length;
        rawParts.push(' ');
        walk(child, isPlainMath);
        if (rawParts.length === spaceIdx + 1) {
          rawParts.pop();
        } else if (rawParts[spaceIdx + 1]?.startsWith('\n')) {
          rawParts.splice(spaceIdx, 1);
        }
      } else {
        walk(child, isPlainMath);
      }
    }

    if (isBlock && rawParts.length === beforeLen + 1 && rawParts[beforeLen] === '\n') {
      rawParts.pop();
    }
  };

  walk(fragment, false);

  if (!hasMathTokens) {
    const plain = range.toString();
    return {
      plainText: plain,
      rawText: plain,
      hasMathTokens: false
    };
  }

  const rawText = rawParts.join('');
  const plainText = formatMathTextForExternalCopy(rawText);

  return {
    plainText,
    rawText,
    hasMathTokens: true
  };
}

/**
 * Writes both `text/plain` and `text/html` to the system clipboard with graceful fallbacks.
 */
export async function writeRichClipboardPayload(
  plainText: string,
  htmlText: string
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    if (typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined') {
      try {
        const item = new ClipboardItem({
          'text/plain': new Blob([plainText], { type: 'text/plain' }),
          'text/html': new Blob([htmlText], { type: 'text/html' })
        });
        await navigator.clipboard.write([item]);
        return true;
      } catch {
        // Fall back to writeText / execCommand below
      }
    }

    if (typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(plainText);
        return true;
      } catch {
        // Fall back to execCommand below
      }
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  const textarea = document.createElement('textarea');
  textarea.value = plainText;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '0';
  textarea.style.opacity = '0';

  const selection = typeof window !== 'undefined' ? window.getSelection() : null;
  const previousRanges: Range[] = [];
  if (selection) {
    for (let i = 0; i < selection.rangeCount; i++) {
      previousRanges.push(selection.getRangeAt(i).cloneRange());
    }
  }

  const handleCopy = (event: ClipboardEvent): void => {
    if (!event.clipboardData) return;
    event.preventDefault();
    event.clipboardData.setData('text/plain', plainText);
    event.clipboardData.setData('text/html', htmlText);
  };

  document.body.appendChild(textarea);
  document.addEventListener('copy', handleCopy, true);

  let copied = false;
  try {
    textarea.focus();
    textarea.select();
    copied = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
  } catch {
    copied = false;
  } finally {
    document.removeEventListener('copy', handleCopy, true);
    textarea.remove();
    if (selection) {
      selection.removeAllRanges();
      for (const r of previousRanges) {
        selection.addRange(r);
      }
    }
  }

  return copied;
}
