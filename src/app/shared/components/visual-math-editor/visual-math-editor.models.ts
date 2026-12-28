import katex from 'katex';
import {
  parseMathTokens,
  normalizeForKaTeX,
  ensureKatexStylesLoaded,
  sanitizeKatexRenderedHtml
} from '../math-formula/math-formula.models';
import { toVisualMath } from '../math-virtual-keyboard/math-virtual-keyboard.models';

export type VisualEditorAtomNode = {
  kind: 'ATOM';
  id: string;
  latex: string;
};

export type VisualEditorTextNode = {
  kind: 'TEXT';
  text: string;
};

export type VisualEditorRunNode = {
  kind: 'MATH_RUN';
  children: Array<VisualEditorTextNode | VisualEditorAtomNode>;
};

export type VisualEditorNode = VisualEditorTextNode | VisualEditorAtomNode | VisualEditorRunNode;

let atomSeqCounter = 0;
export function nextVisualAtomId(): string {
  atomSeqCounter += 1;
  return `vme_atom_${Date.now()}_${atomSeqCounter}`;
}

/**
 * Consumes a balanced `{ ... }` group starting at `startIdx`, supporting nested braces and escaped `\{` / `\}`.
 */
export function consumeBalancedBraces(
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
 * Consumes an optional `[ ... ]` argument starting at `startIdx`.
 */
function consumeOptionalBrackets(src: string, startIdx: number): { content: string; endIndex: number } | null {
  if (startIdx >= src.length || src[startIdx] !== '[') return null;
  let depth = 0;
  let i = startIdx;
  while (i < src.length) {
    if (src[i] === '[') depth += 1;
    else if (src[i] === ']') {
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
 * Consumes a balanced `( ... )` group starting at `startIdx`, supporting nested parentheses.
 */
function consumeBalancedParens(src: string, startIdx: number): { content: string; endIndex: number } | null {
  if (startIdx >= src.length || src[startIdx] !== '(') return null;
  let depth = 0;
  let i = startIdx;
  while (i < src.length) {
    if (src[i] === '(') depth += 1;
    else if (src[i] === ')') {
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

function skipWs(src: string, idx: number): number {
  let i = idx;
  while (i < src.length && /\s/.test(src[i])) i += 1;
  return i;
}

/**
 * Consumes a subscript/superscript pair like `_{...}^{...}` or `^2` starting at `startIdx`.
 */
function consumeScriptSuffix(src: string, startIdx: number): number {
  let i = startIdx;
  for (let pass = 0; pass < 2; pass++) {
    const pos = skipWs(src, i);
    if (pos >= src.length || (src[pos] !== '_' && src[pos] !== '^')) break;
    const afterOp = skipWs(src, pos + 1);
    if (afterOp < src.length && src[afterOp] === '{') {
      const grp = consumeBalancedBraces(src, afterOp);
      if (grp) {
        i = grp.endIndex;
        continue;
      }
    } else if (afterOp < src.length && src[afterOp] === '\\') {
      const cmdMatch = /^\\[a-zA-Z]+/.exec(src.slice(afterOp));
      if (cmdMatch) {
        i = afterOp + cmdMatch[0].length;
        continue;
      }
    } else if (afterOp < src.length) {
      i = afterOp + 1;
      continue;
    }
    break;
  }
  return i;
}

const KNOWN_VISUAL_SYMBOL_COMMANDS = new Set([
  'pi', 'Pi', 'theta', 'alpha', 'beta', 'gamma', 'Delta', 'delta', 'lambda', 'omega', 'Omega',
  'phi', 'varphi', 'Phi', 'sigma', 'Sigma', 'mu', 'rho', 'varepsilon', 'epsilon',
  'le', 'leq', 'ge', 'geq', 'neq', 'ne', 'equiv', 'approx', 'propto', 'pm', 'mp',
  'times', 'div', 'infty', 'cdot', 'in', 'notin', 'subset', 'subseteq', 'supset', 'supseteq',
  'cup', 'cap', 'forall', 'exists', 'emptyset', 'varnothing', 'therefore', 'because',
  'implies', 'Rightarrow', 'iff', 'Leftrightarrow', 'leftrightarrow', 'uparrow', 'downarrow',
  'angle', 'measuredangle', 'perp', 'parallel', 'triangle', 'cong', 'sim',
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'partial', 'to', 'rightarrow', 'leftarrow',
  'circ', 'degree', 'ldots', 'cdots', 'dots', 'quad', 'qquad', 'left', 'right'
]);

/**
 * Splits a raw LaTeX expression (already unwrapped from $ or \( \))
 * into atomic clickable KaTeX nodes (`ATOM`) and plain visual text/operators (`TEXT`),
 * ensuring zero raw LaTeX commands ever remain in plain text.
 */
export function decomposeMathExpression(
  mathRaw: string
): Array<VisualEditorTextNode | VisualEditorAtomNode> {
  const src = (mathRaw || '').trim();
  if (!src) return [];

  const result: Array<VisualEditorTextNode | VisualEditorAtomNode> = [];
  let textBuffer = '';

  const flushText = () => {
    if (!textBuffer) return;
    const cleaned = toVisualMath(textBuffer);
    if (cleaned) {
      const prev = result[result.length - 1];
      if (prev && prev.kind === 'TEXT') {
        prev.text += cleaned;
      } else {
        result.push({ kind: 'TEXT', text: cleaned });
      }
    }
    textBuffer = '';
  };

  let i = 0;
  while (i < src.length) {
    // 1. \begin{env}...\end{env}
    if (src.startsWith('\\begin{', i)) {
      const envMatch = /^\\begin\{([a-zA-Z]+\*?)\}/.exec(src.slice(i));
      if (envMatch) {
        const endTag = `\\end{${envMatch[1]}}`;
        const endIdx = src.indexOf(endTag, i + envMatch[0].length);
        if (endIdx !== -1) {
          flushText();
          const fullEnv = src.slice(i, endIdx + endTag.length);
          result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: fullEnv });
          i = endIdx + endTag.length;
          continue;
        }
      }
    }

    // 2. \frac / \dfrac / \tfrac {num}{den}
    const fracMatch = /^\\(?:frac|dfrac|tfrac)(?![a-zA-Z])/.exec(src.slice(i));
    if (fracMatch) {
      const g1Start = skipWs(src, i + fracMatch[0].length);
      const g1 = consumeBalancedBraces(src, g1Start);
      if (g1) {
        const g2Start = skipWs(src, g1.endIndex);
        const g2 = consumeBalancedBraces(src, g2Start);
        if (g2) {
          flushText();
          result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: src.slice(i, g2.endIndex) });
          i = g2.endIndex;
          continue;
        }
      }
    }

    // 3. \sqrt[deg]{rad} or \sqrt{rad}
    if (/^\\sqrt(?![a-zA-Z])/.test(src.slice(i))) {
      let cur = skipWs(src, i + 5);
      const opt = consumeOptionalBrackets(src, cur);
      if (opt) cur = skipWs(src, opt.endIndex);
      const rad = consumeBalancedBraces(src, cur);
      if (rad) {
        flushText();
        result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: src.slice(i, rad.endIndex) });
        i = rad.endIndex;
        continue;
      }
    }

    // 4. \lim_{...}, \sum_{...}^{...}, \prod_{...}^{...}, \int_{...}^{...} ... dx
    const calcMatch = /^\\(lim|sum|prod|int)(?![a-zA-Z])/.exec(src.slice(i));
    if (calcMatch) {
      const cmd = calcMatch[1];
      const afterScripts = consumeScriptSuffix(src, i + calcMatch[0].length);
      if (cmd === 'lim' && afterScripts > i + calcMatch[0].length) {
        flushText();
        result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: src.slice(i, afterScripts) });
        i = afterScripts;
        continue;
      }
      if ((cmd === 'sum' || cmd === 'prod' || cmd === 'int') && afterScripts > i + calcMatch[0].length) {
        // Check optional trailing `... \, dx` for integral
        let endIdx = afterScripts;
        if (cmd === 'int') {
          const rest = src.slice(afterScripts);
          const dxMatch = /^([\s\S]*?(?:\\,\s*dx|\bdx\b))/.exec(rest);
          if (dxMatch) {
            endIdx = afterScripts + dxMatch[1].length;
          }
        }
        flushText();
        result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: src.slice(i, endIdx) });
        i = endIdx;
        continue;
      }
    }

    // 5. \log_{base}(val) or \ln(val)
    const logMatch = /^\\log\s*_/.exec(src.slice(i));
    if (logMatch) {
      const bStart = skipWs(src, i + logMatch[0].length);
      const bGrp = consumeBalancedBraces(src, bStart);
      if (bGrp) {
        const pStart = skipWs(src, bGrp.endIndex);
        const pGrp = consumeBalancedParens(src, pStart);
        if (pGrp) {
          flushText();
          result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: src.slice(i, pGrp.endIndex) });
          i = pGrp.endIndex;
          continue;
        }
      }
    }

    if (/^\\ln(?![a-zA-Z])/.test(src.slice(i))) {
      const pStart = skipWs(src, i + 3);
      const pGrp = consumeBalancedParens(src, pStart);
      if (pGrp) {
        flushText();
        result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: src.slice(i, pGrp.endIndex) });
        i = pGrp.endIndex;
        continue;
      }
    }

    // 5b. Permutations / Combinations {}^{n}P_{r}, {}^{n}C_{r}
    const permCombMatch = /^\{\}\^(?:\{[^{}]*\}|[0-9a-zA-Z])[PC]_(?:\{[^{}]*\}|[0-9a-zA-Z])/.exec(src.slice(i));
    if (permCombMatch) {
      flushText();
      result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: permCombMatch[0] });
      i += permCombMatch[0].length;
      continue;
    }

    // 5c. Floor / Ceiling \lfloor ... \rfloor, \lceil ... \rceil
    const floorCeilMatch = /^(?:\\left\s*)?\\(lfloor|lceil)(?![a-zA-Z])/.exec(src.slice(i));
    if (floorCeilMatch) {
      const closingCmd = floorCeilMatch[1] === 'lfloor' ? 'rfloor' : 'rceil';
      const rest = src.slice(i + floorCeilMatch[0].length);
      const closeRe = new RegExp(`(?:\\\\right\\s*)?\\\\${closingCmd}(?![a-zA-Z])`);
      const closeMatch = closeRe.exec(rest);
      if (closeMatch) {
        const totalLen = floorCeilMatch[0].length + closeMatch.index + closeMatch[0].length;
        flushText();
        result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: src.slice(i, i + totalLen) });
        i += totalLen;
        continue;
      }
    }

    // 5d. Conditional probability P(A \mid B) or P(A|B)
    if (src[i] === 'P' && src[i + 1] === '(') {
      const pGrp = consumeBalancedParens(src, i + 1);
      if (pGrp && /\\mid|\|/.test(pGrp.content)) {
        const normalizedCond = `P(${pGrp.content.replace(/\s*\|\s*/g, ' \\mid ')})`;
        flushText();
        result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: normalizedCond });
        i = pGrp.endIndex;
        continue;
      }
    }

    // 6. Power / Subscript base^{exp} or base_{sub} or base^x or base_i
    const scriptBaseMatch = /^([a-zA-Z0-9]+|\([^()]+\))(\^|_)/.exec(src.slice(i));
    if (scriptBaseMatch && !src.slice(i).startsWith('dx')) {
      const endPos = consumeScriptSuffix(src, i + scriptBaseMatch[1].length);
      if (endPos > i + scriptBaseMatch[1].length) {
        flushText();
        result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: src.slice(i, endPos) });
        i = endPos;
        continue;
      }
    }

    // 7. Other \command or \command{...}
    if (src[i] === '\\') {
      const notSubsetMatch = /^\\not\s*\\subset(?![a-zA-Z])/.exec(src.slice(i));
      if (notSubsetMatch) {
        textBuffer += '\\not\\subset';
        i += notSubsetMatch[0].length;
        continue;
      }

      const cmdMatch = /^\\([a-zA-Z]+)/.exec(src.slice(i));
      if (cmdMatch) {
        const cmdName = cmdMatch[1];
        // Text-wrapping commands (\text{...}, \mathrm{...}, \mbox{...}) simplify to clean text
        if (
          [
            'text',
            'textrm',
            'textbf',
            'textit',
            'texttt',
            'textsf',
            'textnormal',
            'textup',
            'textmd',
            'textsl',
            'textsc',
            'mathrm',
            'mathbf',
            'mathit',
            'mathsf',
            'mbox',
            'hbox',
            'operatorname'
          ].includes(cmdName)
        ) {
          const grpStart = skipWs(src, i + cmdMatch[0].length);
          const grp = consumeBalancedBraces(src, grpStart);
          if (grp) {
            textBuffer += grp.content;
            i = grp.endIndex;
            continue;
          }
        }
        // Known symbol commands translate via toVisualMath in textBuffer
        if (KNOWN_VISUAL_SYMBOL_COMMANDS.has(cmdName)) {
          // \left( or \right) or \left. etc. consume the adjacent delimiter
          if (cmdName === 'left' || cmdName === 'right') {
            const after = src.slice(i, i + cmdMatch[0].length + 3);
            const delimMatch = /^\\(?:left|right)\s*(?:\\\{|\\\}|[()[\]|.])/.exec(after);
            if (delimMatch) {
              textBuffer += delimMatch[0];
              i += delimMatch[0].length;
              continue;
            }
          }
          textBuffer += cmdMatch[0];
          i += cmdMatch[0].length;
          continue;
        }
        // Any other LaTeX command with braces -> keep safely as visual KaTeX atom
        let endPos = i + cmdMatch[0].length;
        const g1 = consumeBalancedBraces(src, skipWs(src, endPos));
        if (g1) {
          endPos = g1.endIndex;
          const g2 = consumeBalancedBraces(src, skipWs(src, endPos));
          if (g2) endPos = g2.endIndex;
        }
        flushText();
        result.push({ kind: 'ATOM', id: nextVisualAtomId(), latex: src.slice(i, endPos) });
        i = endPos;
        continue;
      }
      // Escaped spacing / symbol like \, or \; or \\
      if (i + 1 < src.length) {
        textBuffer += src.slice(i, i + 2);
        i += 2;
        continue;
      }
    }

    textBuffer += src[i];
    i += 1;
  }

  flushText();
  return result;
}

/**
 * Parses a question/option/answer string into Visual Editor nodes (`TEXT`, `ATOM`, `MATH_RUN`),
 * hiding all raw LaTeX delimiters while keeping equations properly LTR-grouped.
 */
export function parseVisualEditorNodes(rawValue: string | null | undefined): VisualEditorNode[] {
  if (!rawValue) return [];

  const tokens = parseMathTokens(rawValue);
  const nodes: VisualEditorNode[] = [];

  for (const token of tokens) {
    if (token.type === 'TEXT') {
      // Preserve explicit currency `$50` (already validated by parseMathTokens) while still running
      // toVisualMath so stray `\text{...}` or LaTeX symbols never bypass cleanup when `$` is present.
      const protectedCurrency = token.raw.replace(/\$(?=\d)/g, '\uFDD4');
      const cleanText = toVisualMath(protectedCurrency).replace(/\uFDD4/g, '$');
      if (cleanText) {
        const last = nodes[nodes.length - 1];
        if (last && last.kind === 'TEXT') {
          last.text += cleanText;
        } else {
          nodes.push({ kind: 'TEXT', text: cleanText });
        }
      }
      continue;
    }

    const parts = decomposeMathExpression(normalizeForKaTeX(token.raw));
    if (parts.length === 0) continue;

    if (parts.length === 1 && parts[0].kind === 'ATOM') {
      nodes.push(parts[0]);
      continue;
    }

    if (parts.length === 1 && parts[0].kind === 'TEXT') {
      // Single plain math expression (e.g. "x + 5 = 10", "-5", "(2, 3)", "∠K", or "{1, 2} ∪ {3}"): keep LTR run isolated
      if (
        /[=<>+\-*/∠∡△°±×÷≤≥≠≈{}∪∩∈∉⊂⊆⊄⊃⊇∅ℝℕℤℚℂ]|[a-zA-Z]/.test(parts[0].text) ||
        /^\([^()]+\s*,\s*[^()]+\)$/.test(parts[0].text.trim())
      ) {
        nodes.push({ kind: 'MATH_RUN', children: parts });
      } else {
        const last = nodes[nodes.length - 1];
        if (last && last.kind === 'TEXT') {
          last.text += parts[0].text;
        } else {
          nodes.push(parts[0]);
        }
      }
      continue;
    }

    nodes.push({ kind: 'MATH_RUN', children: parts });
  }

  return nodes;
}

function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders a LaTeX expression to crisp HTML for `.vme-math-atom` using `output: 'html'`
 * so hidden MathML `<annotation>` tags never pollute visible DOM textContent.
 */
export function renderAtomKatexHtml(latex: string): string {
  ensureKatexStylesLoaded();
  try {
    const katexInput = normalizeForKaTeX(latex);
    return sanitizeKatexRenderedHtml(
      katex.renderToString(katexInput, {
        displayMode: false,
        throwOnError: false,
        strict: 'ignore',
        output: 'html',
        trust: false
      })
    );
  } catch {
    return escapeHtmlText(toVisualMath(latex));
  }
}

import type { VisualMathEditorComponent } from './visual-math-editor.component';

export interface IVisualAtomEditRequest {
  editor: VisualMathEditorComponent;
  atomId: string;
  latex: string;
}
