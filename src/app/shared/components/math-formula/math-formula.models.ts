import { SafeHtml } from '@angular/platform-browser';
import {
  containsEnglishProse,
  escapeUnescapedSetBracesInLatex
} from './math-formula-braces.util';
import {
  containsArabicProse,
  sanitizeRawMathInput,
  stripUnicodeBidiControls
} from './math-formula-sanitizer.util';
import { toVisualMath } from '../math-virtual-keyboard/math-visual-converter.util';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 1: Universal Mathematical Rendering Engine Models & Tokenizer
 */

export type MathTokenType = 'TEXT' | 'INLINE_MATH' | 'BLOCK_MATH';
export type MathMode = 'NONE' | 'INLINE' | 'BLOCK';

export interface IMathToken {
  type: MathTokenType;
  raw: string;
}

export interface ISafeMathToken extends IMathToken {
  safeHtml?: SafeHtml;
  isBlock?: boolean;
}

let katexStylesInjected = false;

/**
 * Lazily injects the self-hosted KaTeX stylesheet only when a mathematical formula
 * is actually rendered on the page, keeping initial landing CSS completely free of unused KaTeX rules.
 */
export function ensureKatexStylesLoaded(): void {
  if (katexStylesInjected || typeof document === 'undefined') return;
  katexStylesInjected = true;
  if (document.getElementById('spider-katex-css')) return;
  const link = document.createElement('link');
  link.id = 'spider-katex-css';
  link.rel = 'stylesheet';
  link.href = '/katex.min.css';
  document.head.appendChild(link);
}

/**
 * Eliminates KaTeX Private Use Area slash overlays (\uE020) that can render as hollow boxes
 * on systems without loaded KaTeX fonts, mapping negated relations to crisp Unicode glyphs.
 */
export function sanitizeKatexRenderedHtml(rendered: string): string {
  return rendered
    .replace(
      /<span class="mrel"><span class="mrel"><span class="mord katex-vbox">(?:(?!<span class="mspace nobreak"><\/span>)[\s\S])*?<\/span><\/span><span class="mspace nobreak"><\/span><span class="mrel">=<\/span><\/span>/g,
      '<span class="mrel">≠</span>'
    )
    .replace(
      /<span class="mrel"><span class="mord katex-vbox">(?:(?!<span class="mspace nobreak"><\/span>)[\s\S])*?<\/span><\/span><span class="mspace nobreak"><\/span><span class="mrel">⊂<\/span>/g,
      '<span class="mrel">⊄</span>'
    )
    .replace(
      /<span class="mrel"><span class="mord katex-vbox">(?:(?!<span class="mspace nobreak"><\/span>)[\s\S])*?<\/span><\/span><span class="mspace nobreak"><\/span><span class="mrel">⊆<\/span>/g,
      '<span class="mrel">⊈</span>'
    )
    .replace(
      /<span class="katex-error"[^>]*>([\s\S]*?)<\/span>/g,
      (_m, inner: string) => {
        const decoded = inner
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&amp;/g, '&');
        const visual = toVisualMath(decoded)
          .replace(/\\n(?![a-zA-Z])/g, ' ')
          .replace(/\\(?:dots|ldots|cdots)/g, '…')
          .replace(/\\([a-zA-Z]+)\s*\{([^{}]*)\}/g, '$2')
          .replace(/\\([a-zA-Z]+)/g, '')
          .trim();
        const escaped = visual
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
        return `<span class="math-plain-fallback">${escaped}</span>`;
      }
    )
    .replace(/\uE020/g, '≠');
}

/**
 * Detects whether a string without dollar signs is a raw LaTeX expression
 * such as \frac{1}{2}, \sqrt{x}, single math variables (x, y, z), or pure algebraic notations.
 */
export function isPureLatex(text: string): boolean {
  const trimmed = stripUnicodeBidiControls(text || '').trim();
  if (!trimmed) return false;
  // Never treat natural English prose sentences containing an embedded formula (e.g.
  // "Central angle of a sector with area \frac{1}{2} of the circle is ....") as pure math mode.
  if (containsEnglishProse(trimmed)) return false;
  // If starts with a backslash command or environment: e.g. \frac, \sqrt, \int, \begin{bmatrix}
  if (/^\\[a-zA-Z]+/.test(trimmed)) return true;
  // Single math variable letter (with optional combining overbar like x̄)
  if (/^[a-zA-Z]\u0304?$/.test(trimmed)) return true;
  // Common standalone math symbols: ±, ×, ÷, <, >, ≤, ≥, ≠, ≈, ∞, π, θ, °, ∅, ⊄, ′, ″, etc.
  if (/^[±×÷<>≤≥≠≈∞πθ°′″αβγΔδλωφΦσΣμρΩΠ∠∡⊥∥△≅∼∫∬∑∏→⇒⇔↔↑↓≡∝∂∈∉⊂⊆⊄⊃⊇∪∩∀∃∅∴∵⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ₀₁₂₃₄₅₆₇₈₉ᵣ½√·⌊⌋⌈⌉ℝℕℤℚℂ%]$/.test(trimmed)) return true;
  // If it contains math expressions without Arabic text
  const hasArabic = /[\u0600-\u06FF]/.test(trimmed);
  if (!hasArabic && /\b[a-zA-Z]'{1,3}\([^()]*\)/.test(trimmed)) return true;
  if (!hasArabic && /[\^_{}\\=<>≤≥≠≈±∓×÷·∞∈∉⊂⊆⊄⊃⊇∪∩∀∃∅∴∵⇒⇔↔↑↓≡∝∂πθ°′″αβγΔδλωφΦσΣμρΩΠ△∠∡⊥∥≅∼∫∬∑∏→⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ₀₁₂₃₄₅₆₇₈₉ᵣ½√⌊⌋⌈⌉ℝℕℤℚℂ%\u0304]/.test(trimmed)) return true;
  return false;
}

const UNICODE_TO_ASCII_SUPER: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
  'ⁿ': 'n',
  'ⁱ': 'i'
};

const UNICODE_TO_ASCII_SUB: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
  'ₐ': 'a',
  'ₑ': 'e',
  'ᵢ': 'i',
  'ₖ': 'k',
  'ₘ': 'm',
  'ₙ': 'n',
  'ᵣ': 'r',
  'ₓ': 'x'
};

/**
 * Normalizes Unicode visual math characters into standard KaTeX notation
 * before passing to katex.renderToString, eliminating unknown symbol warnings
 * and broken missing glyph square boxes (such as for ², ³, ⁿ, ½, △, ⊥, ∥, ∅, ⊄, ′, ″, x̄).
 */
export function normalizeForKaTeX(mathStr: string): string {
  if (!mathStr) return '';
  const cleaned = stripUnicodeBidiControls(mathStr);
  if (!cleaned) return '';
  const normalized = cleaned
    .replace(/\\{2,}([{}])/g, '\\$1')
    .replace(/\\n(?![a-zA-Z])/g, ' ')
    .replace(/\\r(?![a-zA-Z])/g, ' ')
    .replace(/\\newline\b/g, ' ')
    .replace(/(?:\\?dots|\\?ldots|\\?cdots)(?:\s*(?:\\?dots|\\?ldots|\\?cdots))+/g, '\\ldots ')
    .replace(/(?<!\\)\\$/g, '')
    .replace(/([a-zA-Z])\u0304/g, '\\bar{$1}')
    .replace(/([⁻⁺⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ]+)/g, (_m, seq) => {
      const ascii = Array.from(seq as string).map((ch) => UNICODE_TO_ASCII_SUPER[ch] ?? ch).join('');
      return ascii.length === 1 ? `^${ascii}` : `^{${ascii}}`;
    })
    .replace(/([₀₁₂₃₄₅₆₇₈₉ₐₑᵢₖₘₙᵣₓ]+)/g, (_m, seq) => {
      const ascii = Array.from(seq as string).map((ch) => UNICODE_TO_ASCII_SUB[ch] ?? ch).join('');
      return ascii.length === 1 ? `_${ascii}` : `_{${ascii}}`;
    })
    .replace(/(^|[\s(])\^(\{[^{}]*\}|[0-9a-zA-Z])([PC])_/g, '$1{}^$2$3_')
    .replace(/\^\(([^()]+)\)/g, '^{$1}')
    .replace(/(?<!\\)\b(sin|cos|tan|cot|sec|csc)(?=\^)/g, '\\$1')
    .replace(/\bP\(((?:[^()|]|\([^()]*\))+?)\s*\|\s*((?:[^()|]|\([^()]*\))+?)\)/g, 'P($1 \\mid $2)')
    .replace(/\bd\^2y\/dx\^2\b/g, '\\frac{d^{2}y}{dx^{2}}')
    .replace(/ℝ/g, '\\mathbb{R} ')
    .replace(/ℤ/g, '\\mathbb{Z} ')
    .replace(/ℕ/g, '\\mathbb{N} ')
    .replace(/ℚ/g, '\\mathbb{Q} ')
    .replace(/ℂ/g, '\\mathbb{C} ')
    .replace(/½/g, '\\frac{1}{2}')
    .replace(/∅/g, '\\emptyset ')
    .replace(/⊄/g, '\\not\\subset ')
    .replace(/⌊\s*/g, '\\lfloor ')
    .replace(/\s*⌋/g, ' \\rfloor ')
    .replace(/⌈\s*/g, '\\lceil ')
    .replace(/\s*⌉/g, ' \\rceil ')
    .replace(/″/g, "''")
    .replace(/′/g, "'")
    .replace(/△\s*/g, '\\triangle ')
    .replace(/\s*⊥\s*/g, ' \\perp ')
    .replace(/\s*∥\s*/g, ' \\parallel ')
    .replace(/\s*·\s*/g, ' \\cdot ')
    .replace(/∫\(([^()]*?)\s+to\s+([^()]*?)\)\s*/g, '\\int_{$1}^{$2} ')
    .replace(/∑\(([^()]*?)\s+to\s+([^()]*?)\)\s*/g, '\\sum_{$1}^{$2} ')
    .replace(/lim\(([^→()]+)→([^()]+)\)\s*/g, '\\lim_{$1 \\to $2} ')
    .replace(/([0-9a-zA-Z]+)√\(([^()]+)\)/g, '\\sqrt[$1]{$2}')
    .replace(/([0-9a-zA-Z]+)√([0-9a-zA-Z]+)/g, '\\sqrt[$1]{$2}')
    .replace(/√\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/√([0-9a-zA-Z]+)/g, '\\sqrt{$1}')
    .replace(/\(([^/()]+)\/([^/()]+)\)/g, '\\frac{$1}{$2}')
    .replace(/،/g, ', ')
    .trim();

  return escapeUnescapedSetBracesInLatex(normalized);
}

/**
 * Pattern to identify LaTeX commands, superscripts/subscripts, and standalone math symbols
 * outside dollar signs so teachers and users never need to write or see dollar signs.
 */
const NESTED_BRACE_BLOCK = '\\{(?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*\\}';

const UNWRAPPED_LATEX_PATTERN = new RegExp(
  `(?:` +
    `\\\\begin\\{([a-zA-Z]+\\*?)\\}[\\s\\S]*?\\\\end\\{\\1\\}|` +
    `\\\\not\\s*\\\\[a-zA-Z]+|` +
    `\\\\\\{(?:[^\\n{}]|\\\\\\{[^\\n{}]*\\\\\\}|\\{[^\\n{}]*\\})*\\\\\\}|` +
    `\\{(?:\\s*|[0-9a-zA-Z+\\-\\u2212*/^_().,،\\s|:;<>≤≥±×÷]*[0-9a-zA-Z][0-9a-zA-Z+\\-\\u2212*/^_().,،\\s|:;<>≤≥±×÷]*)\\}|` +
    `(?<![a-zA-Z0-9_\\\\])\\(\\s*[+\\-\\u2212]?\\s*(?:\\d+(?:\\.\\d+)?|[a-zA-Z])(?:\\s*[,،]\\s*[+\\-\\u2212]?\\s*(?:\\d+(?:\\.\\d+)?|[a-zA-Z]))+\\s*\\)|` +
    `(?:\\\\left\\s*)?\\\\lfloor[^\\n]*?(?:\\\\right\\s*)?\\\\rfloor|` +
    `(?:\\\\left\\s*)?\\\\lceil[^\\n]*?(?:\\\\right\\s*)?\\\\rceil|` +
    `\\{\\}\\^(?:${NESTED_BRACE_BLOCK}|[0-9a-zA-Z])[PC]_(?:${NESTED_BRACE_BLOCK}|[0-9a-zA-Z])|` +
    `\\\\[a-zA-Z]+(?:\\s*\\[[^\\]]*\\])?(?:\\s*${NESTED_BRACE_BLOCK})*(?:_${NESTED_BRACE_BLOCK}|_[0-9a-zA-Z]|\\^${NESTED_BRACE_BLOCK}|\\^[0-9a-zA-Z])*|` +
    `P\\((?:[^()|]|\\([^()]*\\))+?(?:\\\\mid|\\|)(?:[^()|]|\\([^()]*\\))+?\\)|` +
    `d²y\\/dx²|` +
    `(?:sin|cos|tan|cot|sec|csc)(?:⁻¹|\\^\\{-1\\}|\\^-1)\\((?:[^()]|\\([^()]*\\))*\\)|` +
    `\\b[a-zA-Z]'{1,3}\\((?:[^()]|\\([^()]*\\))*\\)|` +
    `\\d+(?:\\.\\d+)?°(?:\\s*\\d+(?:\\.\\d+)?′)?(?:\\s*\\d+(?:\\.\\d+)?″)?|` +
    `\\d+(?:\\.\\d+)?[′″]|` +
    `[a-zA-Z]\\u0304|` +
    `⌊[^⌋\\n]+⌋|` +
    `⌈[^⌉\\n]+⌉|` +
    `[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+[PC][₀₁₂₃₄₅₆₇₈₉ᵣₙ]+|` +
    `(?:[a-zA-Z0-9]+|\\([^()]+\\))(?:\\^\\{[^{}]*\\}|\\^\\([^()]+\\)|\\^[0-9a-zA-Z]|_\\{[^{}]*\\}|_[0-9a-zA-Z]|[⁻⁺⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ₀₁₂₃₄₅₆₇₈₉ₐₑᵢₖₘₙᵣₓ]+)+|` +
    `[0-9a-zA-Z]*√(?:\\([^()]+\\)|[0-9a-zA-Z]+)|` +
    `∫\\([^()]+\\s+to\\s+[^()]+\\)|` +
    `∑\\([^()]+\\s+to\\s+[^()]+\\)|` +
    `lim\\([^→()]+→[^()]+\\)|` +
    `\\([^/()]+\\/[^/()]+\\)|` +
    `(?<![0-9a-zA-Z)\\]}²³⁴⁵⁶⁷⁸⁹\\\\])[-\\u2212]\\d+(?:\\.\\d+)?(?![0-9a-zA-Z⁰¹²³⁴⁵⁶⁷⁸⁹_^])|` +
    `[±×÷≤≥≠≈∞πθ°′″αβγΔδλωφΦσΣμρΩΠ△∠∡⊥∥≅∼∫∬∑∏→⇒⇔↔↑↓≡∝∂⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ₀₁₂₃₄₅₆₇₈₉ᵣ½√·⌊⌋⌈⌉∈∉⊂⊆⊄⊃⊇∪∩∀∃∅∴∵ℝℕℤℚℂ<>]` +
  `)`,
  'g'
);

/**
 * Splits plain text segments that may contain unwrapped LaTeX commands into TEXT and INLINE_MATH tokens.
 */
function tokenizeUnwrappedLatex(text: string): IMathToken[] {
  if (!text) return [];
  const tokens: IMathToken[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(UNWRAPPED_LATEX_PATTERN);

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plain = text.slice(lastIndex, match.index).replace(/\\+([{}])/g, '$1');
      if (plain) {
        tokens.push({ type: 'TEXT', raw: plain });
      }
    }

    const matchedCmd = match[0];
    if (matchedCmd) {
      const plainTextCmdMatch =
        /^\\(?:text|textrm|textbf|textit|texttt|textsf|textnormal|textup|mbox|hbox)\s*\{([^{}]*)\}$/.exec(
          matchedCmd.trim()
        );
      if (plainTextCmdMatch) {
        if (plainTextCmdMatch[1]) {
          tokens.push({ type: 'TEXT', raw: plainTextCmdMatch[1] });
        }
      } else {
        tokens.push({
          type: 'INLINE_MATH',
          raw: matchedCmd.trim()
        });
      }
    }

    lastIndex = match.index + matchedCmd.length;
  }

  if (lastIndex < text.length) {
    const trailing = text.slice(lastIndex).replace(/\\+([{}])/g, '$1');
    if (trailing) {
      tokens.push({ type: 'TEXT', raw: trailing });
    }
  }

  return tokens.length > 0 ? tokens : [{ type: 'TEXT', raw: text.replace(/\\+([{}])/g, '$1') }];
}

/**
 * Deterministically detects whether the cursor position is inside
 * an unclosed inline ($...$) or block ($$...$$) math mode.
 * Accurately skips escaped dollars (\$).
 */
export function getMathModeAtCursor(text: string, cursorPos: number): MathMode {
  const before = text.slice(0, cursorPos);
  let mode: MathMode = 'NONE';
  let i = 0;

  while (i < before.length) {
    // Check for escaped dollar: \$ -> skip
    if (before[i] === '\\' && i + 1 < before.length && before[i + 1] === '$') {
      i += 2;
      continue;
    }

    // Check for block math $$
    if (before[i] === '$' && i + 1 < before.length && before[i + 1] === '$') {
      if (mode === 'NONE') {
        mode = 'BLOCK';
      } else if (mode === 'BLOCK') {
        mode = 'NONE';
      }
      i += 2;
      continue;
    }

    // Check for inline math $
    if (before[i] === '$') {
      if (mode === 'NONE') {
        mode = 'INLINE';
      } else if (mode === 'INLINE') {
        mode = 'NONE';
      }
      i += 1;
      continue;
    }

    i += 1;
  }

  return mode;
}

/**
 * Resolves the base text direction deterministically so Arabic questions starting
 * with Latin variables or LaTeX expressions (e.g. "$ABCD$ مستطيل...") remain RTL
 * instead of being flipped to LTR by browser dir="auto" first-strong-character rules.
 * Strips invisible Unicode bidi control characters first (especially ALM U+061C, which
 * falls inside [\u0600-\u06FF]) so pure-English text containing U+061C stays LTR.
 */
export function resolveMathTextDirection(
  text: string | null | undefined,
  requestedDir: 'auto' | 'ltr' | 'rtl' = 'auto'
): 'rtl' | 'ltr' {
  if (requestedDir === 'rtl' || requestedDir === 'ltr') {
    return requestedDir;
  }
  const cleaned = stripUnicodeBidiControls(text || '');
  return /[\u0600-\u06FF]/.test(cleaned) ? 'rtl' : 'ltr';
}

/**
 * Parses mixed Arabic/English text and LaTeX expressions ($...$ and $$...$$, or unwrapped LaTeX) into tokens.
 * Accurately respects escaped dollars (\$), preventing false positives.
 * Allows LaTeX commands (e.g. \frac{1}{2}, \sqrt{x}, \pi) to render visually even without dollar signs,
 * keeping the UI completely free of raw dollar signs ($) for teachers and students.
 */
/**
 * Cleans common AI-emitted LaTeX artifacts (e.g. literal `\n` inside or outside math,
 * repeated `dots\dots...\$` fill-in-the-blank placeholders) before tokenizing so users
 * never see raw LaTeX syntax or red KaTeX parse errors.
 */
function unescapeProtectedCurrencyDollars(segment: string): string {
  return segment
    .replace(/\\\$(?=\d)/g, '\uFDD4')
    .replace(/\\?\$/g, '')
    .replace(/\uFDD4/g, '$');
}

function preprocessRawMathText(input: string): string {
  return sanitizeRawMathInput(input);
}

const MATH_CONNECTOR_TEXT_RE =
  /^[ \t]*[+\-\u2212=<>≤≥≠≈×÷±∓/()0-9.,]*[+\-\u2212=<>≤≥≠≈×÷±∓/][+\-\u2212=<>≤≥≠≈×÷±∓/()0-9., \t]*$/;

const TRAILING_MATH_OP_TERM_RE =
  /^([ \t]*[+\-\u2212=<>≤≥≠≈×÷±∓/][ \t]*(?:\([^()\n\u0600-\u06FF]+\)|[0-9]+(?:\.[0-9]+)?|[a-zA-Z](?![a-zA-Z]))(?:[ \t]*[+\-\u2212=<>≤≥≠≈×÷±∓/][ \t]*(?:\([^()\n\u0600-\u06FF]+\)|[0-9]+(?:\.[0-9]+)?|[a-zA-Z](?![a-zA-Z])))*)([\s\S]*)$/;

const LEADING_MATH_TERM_OP_RE =
  /^([\s\S]*?[ \t])((?:\([^()\n\u0600-\u06FF]+\)|[0-9]+(?:\.[0-9]+)?|[a-zA-Z](?![a-zA-Z]))[ \t]*[+\-\u2212=<>≤≥≠≈×÷±∓/][ \t]*)$/;

/**
 * Coalesces adjacent INLINE_MATH tokens separated only by math operators/numbers
 * (e.g. "$\sqrt{50}$ + $\sqrt{18}$ - $\sqrt{8}$" or "√50 + √18 - √8") into ONE
 * LTR-isolated INLINE_MATH token so Arabic RTL layout never mirrors multi-term expressions.
 */
function coalesceAdjacentMathTokens(tokens: IMathToken[]): IMathToken[] {
  if (tokens.length <= 1) return tokens;
  const merged: IMathToken[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const current = tokens[i];

    // Case 1: INLINE_MATH + pure math operator connector TEXT + INLINE_MATH -> combine into ONE INLINE_MATH
    if (
      merged.length > 0 &&
      merged[merged.length - 1].type === 'INLINE_MATH' &&
      current.type === 'TEXT' &&
      i + 1 < tokens.length &&
      tokens[i + 1].type === 'INLINE_MATH' &&
      !current.raw.includes('\n') &&
      MATH_CONNECTOR_TEXT_RE.test(current.raw)
    ) {
      const connector = current.raw.replace(/\u2212/g, '-').trim();
      const nextMath = tokens[i + 1];
      merged[merged.length - 1] = {
        type: 'INLINE_MATH',
        raw: `${merged[merged.length - 1].raw.trim()} ${connector} ${nextMath.raw.trim()}`
      };
      i += 1;
      continue;
    }

    // Case 2: Adjacent INLINE_MATH directly touching another INLINE_MATH -> merge
    if (
      merged.length > 0 &&
      merged[merged.length - 1].type === 'INLINE_MATH' &&
      current.type === 'INLINE_MATH'
    ) {
      merged[merged.length - 1] = {
        type: 'INLINE_MATH',
        raw: `${merged[merged.length - 1].raw.trim()} ${current.raw.trim()}`
      };
      continue;
    }

    // Case 3: Leading operand + operator right before INLINE_MATH (e.g. "للمقدار 5 - " + "√8")
    if (
      merged.length > 0 &&
      merged[merged.length - 1].type === 'TEXT' &&
      current.type === 'INLINE_MATH'
    ) {
      const prevRaw = merged[merged.length - 1].raw;
      const leadMatch = !prevRaw.includes('\n') ? LEADING_MATH_TERM_OP_RE.exec(prevRaw) : null;
      if (leadMatch) {
        const prefixText = leadMatch[1];
        const mathLead = leadMatch[2].replace(/\u2212/g, '-').trim();
        merged[merged.length - 1] = { type: 'TEXT', raw: prefixText };
        merged.push({
          type: 'INLINE_MATH',
          raw: `${mathLead} ${current.raw.trim()}`
        });
        continue;
      }
    }

    // Case 4: Trailing operator + simple numeric/single-variable operand right after INLINE_MATH (e.g. "√8" + " - 5 هي:")
    if (
      merged.length > 0 &&
      merged[merged.length - 1].type === 'INLINE_MATH' &&
      current.type === 'TEXT'
    ) {
      const trailMatch = TRAILING_MATH_OP_TERM_RE.exec(current.raw);
      if (trailMatch) {
        const mathTail = trailMatch[1].replace(/\u2212/g, '-').trim();
        const remainder = trailMatch[2];
        merged[merged.length - 1] = {
          type: 'INLINE_MATH',
          raw: `${merged[merged.length - 1].raw.trim()} ${mathTail}`
        };
        if (remainder) {
          merged.push({ type: 'TEXT', raw: remainder });
        }
        continue;
      }
    }

    merged.push(current);
  }

  return merged;
}

export function parseMathTokens(rawText: string | null | undefined): IMathToken[] {
  if (!rawText) return [];
  const normalizedText = preprocessRawMathText(rawText);

  // Check if string contains explicit math delimiters ($...$, $$...$$, \(...\), \[...\])
  const hasExplicitDelimiters = /(?<!\\)\$|\\\(|\\\[/.test(normalizedText);
  if (!hasExplicitDelimiters) {
    if (isPureLatex(normalizedText)) {
      return [{ type: 'INLINE_MATH', raw: normalizedText.trim() }];
    }
    return coalesceAdjacentMathTokens(
      tokenizeUnwrappedLatex(unescapeProtectedCurrencyDollars(normalizedText))
    );
  }

  // Matches unescaped $$...$$ (block), \[...\] (block), single-line (or \begin...\end) $...$ (inline), or \(...\) (inline)
  const pattern =
    /((?<!\\)\$\$[\s\S]+?(?<!\\)\$\$|\\\[[\s\S]+?\\\]|(?<!\\)\$(?!\$)(?:\s*\\begin\{([a-zA-Z]+\*?)\}[\s\S]*?\\end\{\2\}\s*|[^$\n]+?)(?<!\\)\$|\\\([\s\S]+?\\\))/g;
  const tokens: IMathToken[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(normalizedText)) !== null) {
    if (match.index > lastIndex) {
      const textPart = unescapeProtectedCurrencyDollars(
        normalizedText.slice(lastIndex, match.index)
      );
      if (textPart) {
        tokens.push(...tokenizeUnwrappedLatex(textPart));
      }
    }

    const matchedStr = match[0];
    if (
      (matchedStr.startsWith('$$') && matchedStr.endsWith('$$')) ||
      (matchedStr.startsWith('\\[') && matchedStr.endsWith('\\]'))
    ) {
      tokens.push({
        type: 'BLOCK_MATH',
        raw: matchedStr.slice(2, -2).trim()
      });
    } else if (matchedStr.startsWith('$') && matchedStr.endsWith('$')) {
      const inner = matchedStr.slice(1, -1).trim();
      if (
        !inner.includes('\\begin{') &&
        (containsEnglishProse(inner) || containsArabicProse(inner))
      ) {
        tokens.push(...tokenizeUnwrappedLatex(inner));
      } else if (inner) {
        tokens.push({
          type: 'INLINE_MATH',
          raw: inner
        });
      }
    } else if (matchedStr.startsWith('\\(') && matchedStr.endsWith('\\)')) {
      const inner = matchedStr.slice(2, -2).trim();
      if (
        !inner.includes('\\begin{') &&
        (containsEnglishProse(inner) || containsArabicProse(inner))
      ) {
        tokens.push(...tokenizeUnwrappedLatex(inner));
      } else if (inner) {
        tokens.push({
          type: 'INLINE_MATH',
          raw: inner
        });
      }
    }

    lastIndex = match.index + matchedStr.length;
  }

  if (lastIndex < normalizedText.length) {
    const trailingText = unescapeProtectedCurrencyDollars(normalizedText.slice(lastIndex));
    if (trailingText) {
      tokens.push(...tokenizeUnwrappedLatex(trailingText));
    }
  }

  return coalesceAdjacentMathTokens(tokens);
}
