/**
 * Helpers for math formula parsing & KaTeX normalization:
 * 1. `containsEnglishProse`: prevents English sentences with embedded LaTeX/math
 *    (e.g. "Central angle of a sector with area \frac{1}{2} of the circle is ....")
 *    from being misclassified as pure LaTeX and rendered in spaceless italic math mode.
 * 2. `escapeUnescapedSetBracesInLatex`: escapes literal mathematical set braces `{ ... }`
 *    into `\{ ... \}` inside LaTeX math mode while preserving all structural LaTeX braces.
 */

const PURE_MATH_WORDS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'cosec',
  'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'log', 'ln', 'exp', 'lim', 'max', 'min', 'sup', 'inf',
  'det', 'dim', 'gcd', 'lcm', 'mod', 'deg', 'arg', 'sgn',
  're', 'im', 'dx', 'dy', 'dz', 'dt', 'du', 'dv', 'to',
  'cm', 'mm', 'km', 'kg', 'gm', 'mg', 'ml', 'hr'
]);

const SHORT_ENGLISH_PROSE_WORDS = new Set([
  'if', 'in', 'is', 'of', 'on', 'or', 'by', 'at', 'as', 'an', 'no', 'so', 'up', 'we', 'it',
  'the', 'and', 'for', 'are', 'but', 'not', 'all', 'can', 'was', 'one', 'two', 'has', 'how',
  'its', 'let', 'sum', 'set', 'add', 'per', 'use', 'any', 'end', 'yes', 'who', 'why', 'get',
  'may', 'new', 'now', 'old', 'out', 'our', 'see', 'way', 'yet'
]);

const UPPERCASE_GEOM_LABEL_RE = /^[A-Z]{2,4}$/;

/**
 * Strips LaTeX commands and `\text{...}` / `\begin{...}` / `\end{...}` blocks
 * before checking whether the remaining string contains natural English prose words.
 */
export function containsEnglishProse(text: string): boolean {
  if (!text) return false;

  const stripped = text
    .replace(/\\begin\{(?:array|tabular|alignedat|alignat\*?)\}(?:\[[^\]]*\])?\{[^{}]*\}/g, ' ')
    .replace(/\\(?:begin|end)\{[a-zA-Z*]+\}/g, ' ')
    .replace(
      /\\(?:text|textrm|textbf|textit|texttt|textsf|textnormal|textup|textmd|textlf|textsl|textsc|mbox|hbox|mathrm|mathbf|mathit|mathsf|operatorname|color|mathcolor)\{(?:[^{}]|\{[^{}]*\})*\}/g,
      ' '
    )
    .replace(/\\[a-zA-Z]+/g, ' ');

  const words = stripped.match(/[a-zA-Z]{2,}/g);
  if (!words || words.length === 0) return false;

  const proseWords = words.filter(
    (w) => !PURE_MATH_WORDS.has(w.toLowerCase()) && !UPPERCASE_GEOM_LABEL_RE.test(w)
  );
  if (proseWords.length === 0) return false;

  // Any single 4+ letter English prose word (e.g. "area", "angle", "circle", "Find")
  if (proseWords.some((w) => w.length >= 4)) return true;

  const hasWhitespace = /\s/.test(stripped.trim());
  // Two or more prose words (e.g. "of a", "is the") separated by spaces
  if (proseWords.length >= 2 && hasWhitespace) return true;

  // Common 2-3 letter English prose words in space-separated sentences (e.g. "If x = 2", "Let x = 5", "For x > 0", "In △ABC")
  if (hasWhitespace && proseWords.some((w) => SHORT_ENGLISH_PROSE_WORDS.has(w.toLowerCase()))) {
    return true;
  }

  return false;
}

const ONE_ARG_LATEX_COMMANDS = new Set([
  'sqrt', 'text', 'textrm', 'textbf', 'textit', 'texttt', 'textsf',
  'textnormal', 'textup', 'textmd', 'textlf', 'textsl', 'textsc', 'mbox', 'hbox', 'fbox', 'vcenter',
  'mathrm', 'mathbf', 'mathit', 'mathsf', 'mathtt', 'mathnormal', 'mathord', 'mathbin', 'mathrel',
  'mathopen', 'mathclose', 'mathpunct', 'mathinner', 'mathop',
  'mathbb', 'Bbb', 'mathcal', 'cal', 'mathfrak', 'frak', 'mathscr', 'boldsymbol', 'bm',
  'operatorname', 'operatornamewithlimits', 'overline', 'underline', 'bar',
  'hat', 'widehat', 'tilde', 'widetilde', 'utilde', 'vec', 'overrightarrow',
  'overleftarrow', 'overleftrightarrow', 'underleftarrow', 'underrightarrow', 'underleftrightarrow',
  'overgroup', 'undergroup', 'overlinesegment', 'underlinesegment',
  'dot', 'ddot', 'acute', 'grave', 'breve', 'check', 'widecheck', 'mathring',
  'cancel', 'bcancel', 'xcancel', 'sout', 'phase', 'boxed',
  'phantom', 'hphantom', 'vphantom', 'smash', 'begin', 'end', 'color',
  'mathcolor', 'emph', 'xrightarrow', 'xleftarrow', 'xRightarrow', 'xLeftarrow', 'xLeftrightarrow',
  'xhookleftarrow', 'xhookrightarrow', 'xmapsto', 'xlongequal', 'xtofrom', 'xtwoheadleftarrow',
  'xtwoheadrightarrow', 'overbrace', 'underbrace', 'substack', 'mathclap', 'llap', 'rlap',
  'hspace', 'vspace', 'kern', 'mkern', 'mskip', 'hskip', 'pmod', 'pod', 'not',
  'tag', 'label', 'ref', 'eqref', 'url'
]);

const TWO_ARG_LATEX_COMMANDS = new Set([
  'frac', 'dfrac', 'tfrac', 'cfrac', 'binom', 'dbinom', 'tbinom',
  'overset', 'underset', 'stackrel', 'textcolor', 'colorbox', 'rule',
  'raisebox', 'scalebox', 'rotatebox', 'sideset', 'enclose', 'href',
  'htmlClass', 'htmlId', 'htmlStyle', 'htmlData'
]);

const THREE_ARG_LATEX_COMMANDS = new Set(['fcolorbox']);

const RAW_TEXT_ARG_COMMANDS = new Set([
  'text', 'textrm', 'textbf', 'textit', 'texttt', 'textsf',
  'textnormal', 'textup', 'textmd', 'textlf', 'textsl', 'textsc', 'mbox', 'hbox',
  'begin', 'end', 'color', 'mathcolor', 'hspace', 'vspace', 'kern',
  'mkern', 'mskip', 'hskip', 'tag', 'label', 'ref', 'eqref', 'url'
]);

const TWO_ARG_FIRST_RAW_COMMANDS = new Set([
  'textcolor', 'colorbox', 'raisebox', 'scalebox', 'rotatebox',
  'enclose', 'href', 'htmlClass', 'htmlId', 'htmlStyle', 'htmlData'
]);

const EXTRA_ARG_ENVIRONMENTS = new Set(['array', 'tabular', 'alignedat', 'alignat', 'alignat*']);

const SCOPED_STYLE_SWITCH_RE =
  /^\s*\\(?:rm|bf|it|tt|sf|cal|color|mathcolor|displaystyle|textstyle|scriptstyle|scriptscriptstyle|tiny|small|normalsize|large|Large|LARGE|huge|Huge|bfseries|itshape)(?![a-zA-Z])/;

const DELIMITER_MODIFIER_COMMANDS = new Set([
  'left', 'right', 'big', 'Big', 'bigg', 'Bigg',
  'bigl', 'bigr', 'Bigl', 'Bigr', 'biggl', 'biggr', 'Biggl', 'Biggr'
]);

function skipWhitespace(src: string, idx: number): number {
  let i = idx;
  while (i < src.length && /\s/.test(src[i])) i += 1;
  return i;
}

function findMatchingCloseBrace(src: string, openIdx: number): number {
  if (openIdx >= src.length || src[openIdx] !== '{') return -1;
  let depth = 0;
  let i = openIdx;
  while (i < src.length) {
    if (src[i] === '\\' && i + 1 < src.length) {
      i += 2;
      continue;
    }
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return -1;
}

function findMatchingCloseBracket(src: string, openIdx: number): number {
  if (openIdx >= src.length || src[openIdx] !== '[') return -1;
  let depth = 0;
  let i = openIdx;
  while (i < src.length) {
    if (src[i] === '\\' && i + 1 < src.length) {
      i += 2;
      continue;
    }
    if (src[i] === '[') depth += 1;
    else if (src[i] === ']') {
      depth -= 1;
      if (depth === 0) return i;
    }
    i += 1;
  }
  return -1;
}

function hasTopLevelInfixOperator(inner: string): boolean {
  let depth = 0;
  let i = 0;
  while (i < inner.length) {
    if (inner[i] === '\\') {
      const cmdMatch = /^\\(over|choose|atop|above|abovewithdelims)(?![a-zA-Z])/.exec(
        inner.slice(i)
      );
      if (cmdMatch && depth === 0) return true;
      i += 2;
      continue;
    }
    if (inner[i] === '{') depth += 1;
    else if (inner[i] === '}') depth = Math.max(0, depth - 1);
    i += 1;
  }
  return false;
}

function hasTopLevelSetDelimiter(inner: string): boolean {
  let depth = 0;
  let i = 0;
  while (i < inner.length) {
    if (inner[i] === '\\') {
      if (depth === 0 && /^\\mid(?![a-zA-Z])/.test(inner.slice(i))) {
        return true;
      }
      i += 2;
      continue;
    }
    if (inner[i] === '{' || inner[i] === '(' || inner[i] === '[') {
      depth += 1;
    } else if (inner[i] === '}' || inner[i] === ')' || inner[i] === ']') {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && (inner[i] === ',' || inner[i] === ';' || inner[i] === ':' || inner[i] === '|')) {
      return true;
    }
    i += 1;
  }
  return false;
}

function getCommandArgCount(cmdName: string): number {
  if (THREE_ARG_LATEX_COMMANDS.has(cmdName)) return 3;
  if (TWO_ARG_LATEX_COMMANDS.has(cmdName)) return 2;
  if (ONE_ARG_LATEX_COMMANDS.has(cmdName)) return 1;
  return 0;
}

export function escapeUnescapedSetBracesInLatex(mathInner: string): string {
  if (!mathInner || (!mathInner.includes('{') && !mathInner.includes('}'))) {
    return mathInner;
  }

  let out = '';
  let i = 0;

  while (i < mathInner.length) {
    const ch = mathInner[i];

    if (ch === '\\') {
      const cmdMatch = /^\\([a-zA-Z]+\*?)/.exec(mathInner.slice(i));
      if (cmdMatch) {
        const fullCmd = cmdMatch[0];
        const cmdName = cmdMatch[1];

        if (DELIMITER_MODIFIER_COMMANDS.has(cmdName)) {
          const afterWs = skipWhitespace(mathInner, i + fullCmd.length);
          if (
            afterWs < mathInner.length &&
            (mathInner[afterWs] === '{' || mathInner[afterWs] === '}')
          ) {
            out += `${fullCmd}\\${mathInner[afterWs]}`;
            i = afterWs + 1;
            continue;
          }
          out += fullCmd;
          i += fullCmd.length;
          continue;
        }

        const argCount = getCommandArgCount(cmdName);
        if (argCount > 0) {
          out += fullCmd;
          i += fullCmd.length;

          let requiredArgs = argCount;
          for (let argIdx = 0; argIdx < requiredArgs; argIdx += 1) {
            while (true) {
              const optCursor = skipWhitespace(mathInner, i);
              if (optCursor < mathInner.length && mathInner[optCursor] === '[') {
                const closeBr = findMatchingCloseBracket(mathInner, optCursor);
                if (closeBr !== -1) {
                  out += mathInner.slice(i, closeBr + 1);
                  i = closeBr + 1;
                  continue;
                }
              }
              break;
            }

            const wsEnd = skipWhitespace(mathInner, i);
            if (wsEnd >= mathInner.length || mathInner[wsEnd] !== '{') break;
            const closeIdx = findMatchingCloseBrace(mathInner, wsEnd);
            if (closeIdx === -1) break;

            const rawInner = mathInner.slice(wsEnd + 1, closeIdx);
            if (cmdName === 'begin' && argIdx === 0 && EXTRA_ARG_ENVIRONMENTS.has(rawInner.trim())) {
              requiredArgs += 1;
            }

            const keepRaw =
              RAW_TEXT_ARG_COMMANDS.has(cmdName) ||
              (cmdName === 'begin' && argIdx === 1) ||
              (TWO_ARG_FIRST_RAW_COMMANDS.has(cmdName) && argIdx === 0) ||
              (cmdName === 'fcolorbox' && argIdx < 2);

            const processedInner = keepRaw
              ? rawInner
              : escapeUnescapedSetBracesInLatex(rawInner);
            out += `${mathInner.slice(i, wsEnd)}{${processedInner}}`;
            i = closeIdx + 1;
          }
          continue;
        }

        out += fullCmd;
        i += fullCmd.length;
        continue;
      }

      if (i + 1 < mathInner.length) {
        out += mathInner.slice(i, i + 2);
        i += 2;
        continue;
      }
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '^' || ch === '_') {
      const wsEnd = skipWhitespace(mathInner, i + 1);
      if (wsEnd < mathInner.length && mathInner[wsEnd] === '{') {
        const closeIdx = findMatchingCloseBrace(mathInner, wsEnd);
        if (closeIdx !== -1) {
          const inner = mathInner.slice(wsEnd + 1, closeIdx);
          out += `${mathInner.slice(i, wsEnd)}{${escapeUnescapedSetBracesInLatex(inner)}}`;
          i = closeIdx + 1;
          continue;
        }
      }
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '{') {
      const closeIdx = findMatchingCloseBrace(mathInner, i);
      if (closeIdx !== -1) {
        const inner = mathInner.slice(i + 1, closeIdx);
        const afterCloseWs = skipWhitespace(mathInner, closeIdx + 1);
        const followedByScript =
          afterCloseWs < mathInner.length &&
          (mathInner[afterCloseWs] === '^' || mathInner[afterCloseWs] === '_');
        const isStructuralScriptBase =
          followedByScript && (inner.trim() === '' || !hasTopLevelSetDelimiter(inner));
        const isScopedTeXBlock =
          hasTopLevelInfixOperator(inner) || SCOPED_STYLE_SWITCH_RE.test(inner);

        if (isScopedTeXBlock) {
          out += `{${inner}}`;
        } else if (isStructuralScriptBase) {
          out += `{${escapeUnescapedSetBracesInLatex(inner)}}`;
        } else {
          out += `\\{${escapeUnescapedSetBracesInLatex(inner)}\\}`;
        }
        i = closeIdx + 1;
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}
