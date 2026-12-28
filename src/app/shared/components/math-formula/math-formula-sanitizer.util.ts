import { containsEnglishProse } from './math-formula-braces.util';

/**
 * Pre-tokenization healer that eliminates raw LaTeX artifacts (`$`, `\text{...}`,
 * `text{...}`, unclosed braces, JSON control-char escapes, Unicode bidi overrides,
 * and orphan/multiline `$`) before `parseMathTokens` runs, so neither `<app-math-formula>`
 * nor `<app-visual-math-editor>` ever exposes raw LaTeX syntax or reversed text.
 */

const UNICODE_BIDI_CONTROL_RE = /[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C\uFEFF]/g;

/**
 * Strips Unicode directional override/embedding/isolate/mark characters
 * (RLO U+202E, LRO U+202D, RLE U+202B, LRE U+202A, PDF U+202C, LRI..PDI U+2066..U+2069,
 * LRM U+200E, RLM U+200F, ALM U+061C, BOM U+FEFF) so hidden RLO characters saved in DB
 * or emitted by AI models can never render English step-by-step solutions backwards.
 */
export function stripUnicodeBidiControls(input: string): string {
  if (!input) return '';
  return input.replace(UNICODE_BIDI_CONTROL_RE, '');
}

const TEXT_WRAPPER_CMD_NAMES =
  'text|textrm|textbf|textit|texttt|textsf|textnormal|textup|textmd|textsl|textsc|mbox|hbox';

const ARABIC_PROSE_WORD_RE = /[\u0621-\u064A]{2,}/g;
const ARABIC_MATH_ABBREV_SET = new Set([
  'جا',
  'جتا',
  'ظا',
  'ظتا',
  'قا',
  'قتا',
  'لو',
  'نهـ',
  'نها',
  'نق',
  'طا'
]);

function scanBalancedBraces(
  src: string,
  startIdx: number
): { content: string; endIndex: number } | null {
  if (startIdx >= src.length || src[startIdx] !== '{') return null;
  let depth = 0;
  let i = startIdx;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length && (src[i + 1] === '{' || src[i + 1] === '}')) {
      i += 2;
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return {
          content: src.slice(startIdx + 1, i),
          endIndex: i + 1
        };
      }
    }
    i += 1;
  }
  return null;
}

/**
 * Returns true if `mathInner` contains natural Arabic prose words (2+ Arabic letters,
 * excluding standard Arabic trig/log/limit abbreviations) outside `\begin{...}` and `\text{...}`.
 */
export function containsArabicProse(mathInner: string): boolean {
  if (!mathInner || !/[\u0600-\u06FF]/.test(mathInner)) return false;
  const withoutEnvsAndText = mathInner
    .replace(/\\begin\{([a-zA-Z]+\*?)\}[\s\S]*?\\end\{\1\}/g, ' ')
    .replace(
      new RegExp(`\\\\(?:${TEXT_WRAPPER_CMD_NAMES})\\s*\\{(?:[^{}]|\\{[^{}]*\\})*\\}`, 'g'),
      ' '
    );
  const words = withoutEnvsAndText.match(ARABIC_PROSE_WORD_RE);
  if (!words) return false;
  return words.some((w) => !ARABIC_MATH_ABBREV_SET.has(w));
}

/**
 * Recovers LaTeX commands corrupted into control characters (`\t`, `\f`, `\b`) when
 * an AI model emits single-escaped `\text`, `\frac`, `\theta`, `\begin`, etc. inside JSON.
 */
export function recoverCorruptedLatexControlChars(input: string): string {
  return input
    .replace(/\u000c(?=rac\b|orall\b|box\b|colorbox\b)/g, '\\f')
    .replace(
      /\u0009(?=ext(?:bf|rm|it|tt|sf|normal|up|md|sl|sc|color)?\b|imes\b|heta\b|an\b|anh\b|o\b|op\b|riangle[a-z]*\b|herefore\b|au\b|frac\b|binom\b|ilde\b)/g,
      '\\t'
    )
    .replace(
      /\u0008(?=eta\b|ar\b|egin\b|inom\b|ecause\b|ig[a-z]*\b|oxed\b|oldsymbol\b|m\b|cancel\b)/g,
      '\\b'
    );
}

/**
 * Cleans `\text{...}` (and missing-backslash `text{...}` / unclosed `\text{...`):
 * 1. Strips any nested `$` inside `\text{...}` so inner `$` never shatters outer `$...$`.
 * 2. Unwraps `\text{...}` containing Arabic words (outside `\begin{array|tabular...}`) to plain Arabic text.
 * 3. Unwraps missing-backslash `text{...}` and heals unclosed `\text{...` (missing `}`).
 */
export function sanitizeLatexTextWrappers(input: string): string {
  if (!input) return '';
  const cleanedInput = stripUnicodeBidiControls(input);
  if (!cleanedInput) return '';

  const envPlaceholders: string[] = [];
  let working = cleanedInput.replace(
    /\\begin\{([a-zA-Z]+\*?)\}[\s\S]*?\\end\{\1\}/g,
    (envBlock) => {
      const cleanedEnv = envBlock.replace(
        new RegExp(`\\\\(?:${TEXT_WRAPPER_CMD_NAMES})\\s*\\{([^{}]*)\\}`, 'g'),
        (full, inner: string) =>
          inner.includes('$') ? full.replace(/\$/g, '') : full
      );
      const token = `\uFDD1ENV_${envPlaceholders.length}\uFDD1`;
      envPlaceholders.push(cleanedEnv);
      return token;
    }
  );

  // 0. Strip illegal nested `$` inside `\text{...}` first so inner `$` never breaks outer `$...$`
  working = working.replace(
    new RegExp(`(\\\\(?:${TEXT_WRAPPER_CMD_NAMES})\\s*\\{)([^{}\\n]*)(\\})`, 'g'),
    (_m, open: string, inner: string, close: string) =>
      inner.includes('$') ? `${open}${inner.replace(/\\?\$/g, '')}${close}` : _m
  );

  // 1. Missing-backslash `text{...}` (e.g. "5 text{ سم}" or "text{cm}") -> unwrap to inner content
  working = working.replace(
    new RegExp(`(?<![\\\\a-zA-Z])(?:${TEXT_WRAPPER_CMD_NAMES})\\s*\\{([^{}\\n]*)\\}`, 'g'),
    (_m, inner: string) => inner.replace(/\\?\$/g, '')
  );

  // 1b. Move leading/trailing/whole Arabic `\text{...}` cleanly outside inline `$...$` delimiters
  working = working
    .replace(
      new RegExp(
        `(?<!\\\\)\\$(?!\\$)\\s*\\\\(?:${TEXT_WRAPPER_CMD_NAMES})\\s*\\{([^${'{}'}\\n]*[\\u0600-\\u06FF][^${'{}'}\\n]*)\\}\\s*(?<!\\\\)\\$`,
        'g'
      ),
      (_m, arOnly: string) => arOnly.trim()
    )
    .replace(
      new RegExp(
        `(?<!\\\\)\\$(?!\\$)\\s*\\\\(?:${TEXT_WRAPPER_CMD_NAMES})\\s*\\{([^${'{}'}\\n]*[\\u0600-\\u06FF][^${'{}'}\\n]*)\\}\\s*([^$\\n]+?)(?<!\\\\)\\$`,
        'g'
      ),
      (_m, arLabel: string, restMath: string) => `${arLabel.trim()} $${restMath.trim()}$`
    )
    .replace(
      new RegExp(
        `(?<!\\\\)\\$(?!\\$)([^$\\n]+?)\\s*\\\\(?:${TEXT_WRAPPER_CMD_NAMES})\\s*\\{([^${'{}'}\\n]*[\\u0600-\\u06FF][^${'{}'}\\n]*)\\}\\s*(?<!\\\\)\\$`,
        'g'
      ),
      (_m, leadMath: string, arUnit: string) => {
        const cleanMath = leadMath.trim();
        const cleanUnit = arUnit.trim();
        return /^\d+(?:\.\d+)?$/.test(cleanMath)
          ? `${cleanMath} ${cleanUnit}`
          : `$${cleanMath}$ ${cleanUnit}`;
      }
    );

  // 2. Scan backslash `\text{...}` with balanced brace support
  const cmdRegex = new RegExp(`\\\\(${TEXT_WRAPPER_CMD_NAMES})(?![a-zA-Z])`, 'g');
  let out = '';
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = cmdRegex.exec(working)) !== null) {
    out += working.slice(cursor, match.index);
    const afterCmd = match.index + match[0].length;
    let braceStart = afterCmd;
    while (braceStart < working.length && (working[braceStart] === ' ' || working[braceStart] === '\t')) {
      braceStart += 1;
    }

    if (braceStart < working.length && working[braceStart] === '{') {
      const grp = scanBalancedBraces(working, braceStart);
      if (grp) {
        const cleanInner = grp.content.replace(/\\?\$/g, '');
        if (/[\u0600-\u06FF]/.test(cleanInner)) {
          out += cleanInner;
        } else {
          out += `\\${match[1]}{${cleanInner}}`;
        }
        cursor = grp.endIndex;
        cmdRegex.lastIndex = cursor;
        continue;
      }
      // Unclosed `\text{...` (missing `}`) -> drop `\text{` so raw `text{` never renders
      cursor = braceStart + 1;
      cmdRegex.lastIndex = cursor;
      continue;
    }

    // Bare `\text` with no `{` argument -> drop `\text`
    cursor = afterCmd;
    cmdRegex.lastIndex = cursor;
  }

  out += working.slice(cursor);

  // 3. Strip unclosed missing-backslash `text{`
  out = out.replace(
    new RegExp(`(?<![\\\\a-zA-Z])(?:${TEXT_WRAPPER_CMD_NAMES})\\s*\\{(?![^{}\\n]*\\})`, 'g'),
    ''
  );

  if (envPlaceholders.length > 0) {
    out = out.replace(/\uFDD1ENV_(\d+)\uFDD1/g, (_m, idxStr: string) => {
      const idx = Number(idxStr);
      return envPlaceholders[idx] ?? '';
    });
  }

  return out;
}

/**
 * Repairs malformed `$` delimiters on a single line (outside `$$...$$` and multiline `\begin{...}`):
 * - Converts AI double-escaped `\$...\$` math formulas into `$...$` (while preserving currency `\$50 ... \$100`).
 * - Fixes `$...\$` where a trailing backslash accidentally escaped the closing `$`.
 * - Drops empty `$$` and strips any orphan/unpaired `$` so raw `$` never leaks to the UI.
 */
function healInlineDollarsOnLine(line: string): string {
  if (!line.includes('$')) return line;

  // 1. Convert AI double-escaped math pairs `\$...\$` (no Arabic prose inside, contains math chars) into `$...$`
  let s = line.replace(
    /\\\$(?!\d+(?:[.,]\d+)*(?:\s|$|[،,.؛:!?)])(?![+\-*/=^_\\]))([^$\n\u0600-\u06FF]*?[a-zA-Z\\^_{}=+\-*/<>°][^$\n\u0600-\u06FF]*?)\\\$/g,
    (_m, inner: string) => `$${inner}$`
  );

  // 2. Protect valid currency `\$50` (`\$` followed by digits) and `$$...$$` display blocks BEFORE fixing `$...\$`
  const protectedChunks: string[] = [];
  const protect = (chunk: string): string => {
    const key = `\uFDD2D_${protectedChunks.length}\uFDD2`;
    protectedChunks.push(chunk);
    return key;
  };

  s = s.replace(/\\\$(?=\d)/g, () => protect('\\$'));
  s = s.replace(/(?<!\\)\$\$([\s\S]+?)(?<!\\)\$\$/g, (m) => protect(m));

  // 3. Fix unescaped opening `$` paired with accidentally-escaped closing `\$` (e.g. `$x + 5\$` -> `$x + 5$`)
  s = s.replace(/(?<!\\)\$(?!\$)([^$\n]+?)\\\$/g, (_m, inner: string) => `$${inner.trim()}$`);

  // Drop empty `$$` and stray non-currency `\$`
  s = s.replace(/(?<!\\)\$\$/g, '');
  s = s.replace(/\\\$/g, '');

  // 4. Count remaining unescaped single `$` positions on this line
  const dollarPositions: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '$') {
      dollarPositions.push(i);
    }
  }

  if (dollarPositions.length % 2 === 1) {
    if (dollarPositions.length === 1) {
      const pos = dollarPositions[0];
      s = s.slice(0, pos) + s.slice(pos + 1);
    } else {
      let dropIdx = dollarPositions[dollarPositions.length - 1];
      for (let k = 0; k < dollarPositions.length - 1; k += 2) {
        const start = dollarPositions[k];
        const end = dollarPositions[k + 1];
        const between = s.slice(start + 1, end);
        if (containsArabicProse(between)) {
          dropIdx = start;
          break;
        }
      }
      s = s.slice(0, dropIdx) + s.slice(dropIdx + 1);
    }
  }

  if (protectedChunks.length > 0) {
    s = s.replace(/\uFDD2D_(\d+)\uFDD2/g, (_m, idxStr: string) => {
      const idx = Number(idxStr);
      return protectedChunks[idx] ?? '';
    });
  }

  return s;
}

function countUnescapedSingleDollars(segment: string): number {
  const cleaned = segment
    .replace(/\\\$(?=\d)/g, '')
    .replace(/(?<!\\)\$\$/g, '')
    .replace(/\\\$/g, '');
  let count = 0;
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '$') count += 1;
  }
  return count;
}

/**
 * Collapses legitimate multiline inline `$...$` pure-math expressions (e.g. a wrapped
 * long product `$(1+i)(1+i^2)...\n\dots (1+i^{100})$`) onto a single line before per-line
 * orphan `$` healing, while refusing to merge prose lines or steal an opening `$` on the next line.
 */
function healMultilineInlineMathDollars(input: string): string {
  if (!input.includes('$') || !input.includes('\n')) return input;
  return input.replace(
    /(?<!\\)\$(?!\$)([^$]+?)(?<!\\)\$/g,
    (full: string, inner: string, offset: number, source: string) => {
      if (!inner.includes('\n')) return full;
      const lines = inner.split('\n');
      if (lines.length - 1 > 3) return full;
      if (!lines[0]?.trim() || !lines[lines.length - 1]?.trim()) return full;
      if (containsArabicProse(inner) || containsEnglishProse(inner)) return full;

      const afterEndIdx = offset + full.length;
      const nextNewlineIdx = source.indexOf('\n', afterEndIdx);
      const restOfClosingLine =
        nextNewlineIdx === -1 ? source.slice(afterEndIdx) : source.slice(afterEndIdx, nextNewlineIdx);
      if (countUnescapedSingleDollars(restOfClosingLine) % 2 === 1) return full;

      const collapsed = inner.replace(/\s*\n\s*/g, ' ').trim();
      if (!collapsed || !/[\\^_{}=+\-*/<>()0-9]/.test(collapsed)) return full;
      return `$${collapsed}$`;
    }
  );
}

/**
 * Full pre-tokenization cleaner for `parseMathTokens`.
 */
export function sanitizeRawMathInput(input: string): string {
  if (!input) return '';

  let s = recoverCorruptedLatexControlChars(stripUnicodeBidiControls(input))
    .replace(/\\{2,}([{}])/g, '\\$1')
    .replace(
      /(?<!\\)\$(?!\$)\s*(?:\\?dots|\\?ldots|\\?cdots)(?:\s*(?:\\?dots|\\?ldots|\\?cdots))+\s*\\?\$/gi,
      '......'
    )
    .replace(
      /(?:\\?dots|\\?ldots|\\?cdots)(?:\s*(?:\\?dots|\\?ldots|\\?cdots))+/gi,
      '......'
    )
    .replace(/\\n(?![a-zA-Z])/g, '\n')
    .replace(/\\r(?![a-zA-Z])/g, '');

  s = sanitizeLatexTextWrappers(s);

  const multilineBlocks: string[] = [];
  s = s.replace(
    /(?<!\\)\$\$[\s\S]+?(?<!\\)\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?!\$)\s*\\begin\{([a-zA-Z]+\*?)\}[\s\S]*?\\end\{\1\}\s*(?<!\\)\$/g,
    (block) => {
      const key = `\uFDD3BLK_${multilineBlocks.length}\uFDD3`;
      multilineBlocks.push(block);
      return key;
    }
  );

  s = healMultilineInlineMathDollars(s);

  s = s
    .split('\n')
    .map((line) => healInlineDollarsOnLine(line))
    .join('\n');

  if (multilineBlocks.length > 0) {
    s = s.replace(/\uFDD3BLK_(\d+)\uFDD3/g, (_m, idxStr: string) => {
      const idx = Number(idxStr);
      return multilineBlocks[idx] ?? '';
    });
  }

  // Collapse spaced minus signs after Arabic math keywords (e.g. "العدد - 28" -> "العدد -28")
  // outside $...$ so tokenizer isolates "-28" in LTR instead of letting RTL bidi flip it to "28 -".
  if (/[\u0600-\u06FF]/.test(s)) {
    const mathBlockSplitRe =
      /((?<!\\)\$\$[\s\S]+?(?<!\\)\$\$|\\\[[\s\S]+?\\\]|(?<!\\)\$(?!\$)[^$\n]+?(?<!\\)\$|\\\([\s\S]+?\\\))/g;
    s = s
      .split(mathBlockSplitRe)
      .map((chunk, idx) =>
        idx % 2 === 1
          ? chunk
          : chunk.replace(
              /((?:العدد|القيمة|يساوي|تساوي|الناتج|الإجابة|الاجابة|الجواب)(?:\s+(?:هو|هي))?\s+)[-\u2212]\s+(\d+(?:\.\d+)?)(?![0-9a-zA-Z⁰¹²³⁴⁵⁶⁷⁸⁹_^\-/])/g,
              '$1-$2'
            )
      )
      .join('');
  }

  return s;
}
