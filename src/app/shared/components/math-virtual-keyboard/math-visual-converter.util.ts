/**
 * Visual math symbol conversion helpers and module-scoped superscript/subscript maps.
 * Converts raw LaTeX expressions into clean teacher-facing Unicode math display text.
 */

export const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  'n': 'ⁿ',
  'i': 'ⁱ'
};

export const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  'a': 'ₐ',
  'e': 'ₑ',
  'i': 'ᵢ',
  'k': 'ₖ',
  'm': 'ₘ',
  'n': 'ₙ',
  'r': 'ᵣ',
  'x': 'ₓ'
};

export const REVERSE_SUPERSCRIPT_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(SUPERSCRIPT_MAP).map(([k, v]) => [v, k])
);

export const REVERSE_SUBSCRIPT_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(SUBSCRIPT_MAP).map(([k, v]) => [v, k])
);

const SIMPLE_ROOT_RADICAND_RE = /^[a-zA-Z0-9\u0600-\u06FF⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+$/;

function convertToSuperscript(expr: string): string {
  const trimmed = expr.trim();
  if (!trimmed) return '';
  let result = '';
  for (const ch of trimmed) {
    if (!SUPERSCRIPT_MAP[ch]) {
      return `^(${trimmed})`;
    }
    result += SUPERSCRIPT_MAP[ch];
  }
  return result;
}

function convertToSubscript(expr: string): string {
  const trimmed = expr.trim();
  if (!trimmed) return '';
  let result = '';
  for (const ch of trimmed) {
    if (!SUBSCRIPT_MAP[ch]) {
      return `_${trimmed}`;
    }
    result += SUBSCRIPT_MAP[ch];
  }
  return result;
}

export function decodeSuperscriptString(sup: string): string {
  return Array.from(sup)
    .map((ch) => REVERSE_SUPERSCRIPT_MAP[ch] ?? ch)
    .join('');
}

export function decodeSubscriptString(sub: string): string {
  return Array.from(sub)
    .map((ch) => REVERSE_SUBSCRIPT_MAP[ch] ?? ch)
    .join('');
}

/**
 * Converts raw LaTeX commands to clean visual mathematical symbols
 * and strips raw LaTeX delimiters ($...$, $$...$$, \(...\), \[...\]).
 */
export function toVisualMath(text: string): string {
  if (!text) return '';

  let out = text
    .replace(/\u000c(?=rac\b|orall\b|box\b|colorbox\b)/g, '\\f')
    .replace(
      /\u0009(?=ext(?:bf|rm|it|tt|sf|normal|up|md|sl|sc|color)?\b|imes\b|heta\b|an\b|anh\b|o\b|op\b|riangle[a-z]*\b|herefore\b|au\b|frac\b|binom\b|ilde\b)/g,
      '\\t'
    )
    .replace(
      /\u0008(?=eta\b|ar\b|egin\b|inom\b|ecause\b|ig[a-z]*\b|oxed\b|oldsymbol\b|m\b|cancel\b)/g,
      '\\b'
    )
    .replace(/\$\$/g, '')
    .replace(/\\\$(?!\d)/g, '')
    .replace(/\\\$(?=\d)/g, '$')
    .replace(/\$/g, '')
    .replace(/\\\[/g, '')
    .replace(/\\\]/g, '')
    .replace(/\\\(/g, '')
    .replace(/\\\)/g, '')
    .replace(/\\left\s*([(\[|.]|\\+\{)/g, (_m, d: string) =>
      d === '.' ? '' : d.endsWith('{') ? '{' : d
    )
    .replace(/\\right\s*([)\]|.]|\\+\})/g, (_m, d: string) =>
      d === '.' ? '' : d.endsWith('}') ? '}' : d
    )
    .replace(/\\+\{/g, '{')
    .replace(/\\+\}/g, '}')
    .replace(/\\qquad|\\quad/g, ' ')
    .replace(/\s*\\,\s*dx/g, ' dx')
    .replace(/\\[,;:!]/g, ' ');

  out = out
    .replace(
      /\\begin\{(bmatrix|pmatrix|vmatrix|Bmatrix|matrix)\}([\s\S]*?)\\end\{\1\}/g,
      (_m, env, body) => {
        const rows = (body as string)
          .split('\\\\')
          .map((r) =>
            r
              .split('&')
              .map((c) => c.trim())
              .join(' ')
          )
          .map((r) => r.trim())
          .filter(Boolean);
        const formatted = `[${rows.join(' ; ')}]`;
        return env === 'pmatrix'
          ? `(${rows.join(' ; ')})`
          : env === 'vmatrix'
            ? `|${rows.join(' ; ')}|`
            : formatted;
      }
    )
    .replace(/\\sum_\{([^{}]*)\}\^\{([^{}]*)\}\s*/g, '∑($1 to $2) ')
    .replace(/\\int_\{([^{}]*)\}\^\{([^{}]*)\}\s*/g, '∫($1 to $2) ')
    .replace(
      /\\lim_\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*?)\s*\\to\s*((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*?)\}\s*/g,
      (_m, v, t) => `lim(${v.trim()}→${t.trim()}) `
    )
    .replace(/\\log_\{([^{}]*)\}\(([^)]*)\)/g, 'log_$1($2)')
    .replace(/\\ln\(([^)]*)\)/g, 'ln($1)')
    .replace(/\\(?:binom|tbinom|dbinom)\{([^{}]*)\}\{([^{}]*)\}/g, 'C($1,$2)')
    .replace(/\{\}\^/g, '^');

  out = out
    .replace(/\\mathbb\{R\}/g, 'ℝ')
    .replace(/\\mathbb\{N\}/g, 'ℕ')
    .replace(/\\mathbb\{Z\}/g, 'ℤ')
    .replace(/\\mathbb\{Q\}/g, 'ℚ')
    .replace(/\\mathbb\{C\}/g, 'ℂ');

  for (let tPass = 0; tPass < 3; tPass++) {
    const prevT = out;
    out = out
      .replace(
        /\\(?:text|textrm|textbf|textit|texttt|textsf|textnormal|textup|textmd|textsl|textsc|mathrm|mathbf|mathit|mathsf|mbox|hbox|operatorname)\s*\{([^{}]*)\}/g,
        '$1'
      )
      .replace(
        /(?<![\\a-zA-Z])(?:text|textrm|textbf|textit|texttt|textsf|textnormal|textup|mathrm|mbox|hbox)\s*\{([^{}\n]*)\}/g,
        '$1'
      );
    if (out === prevT) break;
  }

  out = out
    .replace(
      /\\?(?:text|textrm|textbf|textit|texttt|textsf|textnormal|textup|mbox|hbox)\s*\{(?![^{}\n]*\})/g,
      ''
    )
    .replace(/\\(?:text|textrm|textbf|textit|texttt|textsf|textnormal|textup|mbox|hbox)(?![a-zA-Z])/g, '')
    .replace(/\\overline\{([^{}]*)\}/g, (_m, inner: string) => {
      const trimmed = inner.trim();
      if (/^[a-zA-Z0-9\u0600-\u06FF]{1,4}$/.test(trimmed)) {
        return Array.from(trimmed)
          .map((ch) => `${ch}\u0305`)
          .join('');
      }
      return `overline(${trimmed})`;
    })
    .replace(/\\bar\{([^{}]*)\}/g, (_m, inner: string) => `${inner.trim()}\u0304`)
    .replace(/\\overrightarrow\{([^{}]*)\}/g, (_m, inner: string) => `${inner.trim()}\u20D7`)
    .replace(/\\vec\{([^{}]*)\}/g, (_m, inner: string) => `${inner.trim()}\u20D7`)
    .replace(/\\widehat\{([^{}]*)\}/g, (_m, inner: string) => {
      const trimmed = inner.trim();
      return trimmed.length === 1 ? `${trimmed}\u0302` : `∠${trimmed}`;
    })
    .replace(/\^\{\\prime\\prime\}|\\prime\\prime(?![a-zA-Z])/g, '″')
    .replace(/\^\{\\prime\}|\\prime(?![a-zA-Z])/g, '′')
    .replace(/\^\{\\circ\}|\\circ(?![a-zA-Z])/g, '°')
    .replace(/\\degree(?![a-zA-Z])/g, '°');

  out = out
    .replace(/\^\{([^{}]*)\}/g, (_m, exp) => convertToSuperscript(exp))
    .replace(/\^([0-9ni+-])/g, (_m, ch) => SUPERSCRIPT_MAP[ch] || `^${ch}`)
    .replace(/(?<!log)_\{([^{}]*)\}/g, (_m, sub) => convertToSubscript(sub))
    .replace(/(?<!log)_([0-9r])/g, (_m, ch) => SUBSCRIPT_MAP[ch] || `_${ch}`);

  for (let pass = 0; pass < 3; pass++) {
    const prev = out;
    out = out
      .replace(/\\frac\{d\}\{dx\}/g, 'd/dx')
      .replace(/\\frac\{dy\}\{dx\}/g, 'dy/dx')
      .replace(/\\(?:frac|tfrac|dfrac)\{d²y\}\{dx²\}/g, 'd²y/dx²')
      .replace(/\\frac\{\\partial\}\{\\partial x\}/g, '∂/∂x')
      .replace(/\\frac\{1\}\{2\}/g, '½')
      .replace(/\\sqrt\[([^\]]*)\]\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_m, deg, rad) =>
        SIMPLE_ROOT_RADICAND_RE.test(rad.trim())
          ? `${deg}√${rad.trim()}`
          : `${deg}√(${rad.trim()})`
      )
      .replace(/\\sqrt\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_m, rad) =>
        SIMPLE_ROOT_RADICAND_RE.test(rad.trim()) ? `√${rad.trim()}` : `√(${rad.trim()})`
      )
      .replace(/\\frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g, '($1/$2)');
    if (out === prev) break;
  }

  return out
    .replace(/\\not\s*\\subset(?![a-zA-Z])|\\nsubset(?![a-zA-Z])/g, '⊄')
    .replace(/\\lfloor\s*/g, '⌊')
    .replace(/\s*\\rfloor(?![a-zA-Z])/g, '⌋')
    .replace(/\\lceil\s*/g, '⌈')
    .replace(/\s*\\rceil(?![a-zA-Z])/g, '⌉')
    .replace(/\s*\\mid(?![a-zA-Z])\s*/g, '|')
    .replace(/\\le(?![a-zA-Z])/g, '≤')
    .replace(/\\leq(?![a-zA-Z])/g, '≤')
    .replace(/\\ge(?![a-zA-Z])/g, '≥')
    .replace(/\\geq(?![a-zA-Z])/g, '≥')
    .replace(/\\neq(?![a-zA-Z])/g, '≠')
    .replace(/\\ne(?![a-zA-Z])/g, '≠')
    .replace(/\\equiv(?![a-zA-Z])/g, '≡')
    .replace(/\\approx(?![a-zA-Z])/g, '≈')
    .replace(/\\propto(?![a-zA-Z])/g, '∝')
    .replace(/\\pm(?![a-zA-Z])/g, '±')
    .replace(/\\mp(?![a-zA-Z])/g, '∓')
    .replace(/\\times(?![a-zA-Z])/g, '×')
    .replace(/\\div(?![a-zA-Z])/g, '÷')
    .replace(/\\infty(?![a-zA-Z])/g, '∞')
    .replace(/\\cdot(?![a-zA-Z])/g, '·')
    .replace(/\\in(?![a-zA-Z])/g, '∈')
    .replace(/\\notin(?![a-zA-Z])/g, '∉')
    .replace(/\\subset(?![a-zA-Z])/g, '⊂')
    .replace(/\\subseteq(?![a-zA-Z])/g, '⊆')
    .replace(/\\supset(?![a-zA-Z])/g, '⊃')
    .replace(/\\supseteq(?![a-zA-Z])/g, '⊇')
    .replace(/\\cup(?![a-zA-Z])/g, '∪')
    .replace(/\\cap(?![a-zA-Z])/g, '∩')
    .replace(/\\forall(?![a-zA-Z])/g, '∀')
    .replace(/\\exists(?![a-zA-Z])/g, '∃')
    .replace(/\\emptyset(?![a-zA-Z])|\\varnothing(?![a-zA-Z])/g, '∅')
    .replace(/\\therefore(?![a-zA-Z])/g, '∴')
    .replace(/\\because(?![a-zA-Z])/g, '∵')
    .replace(/\\implies(?![a-zA-Z])|\\Rightarrow(?![a-zA-Z])/g, '⇒')
    .replace(/\\iff(?![a-zA-Z])|\\Leftrightarrow(?![a-zA-Z])/g, '⇔')
    .replace(/\\leftrightarrow(?![a-zA-Z])/g, '↔')
    .replace(/\\uparrow(?![a-zA-Z])/g, '↑')
    .replace(/\\downarrow(?![a-zA-Z])/g, '↓')
    .replace(/\\pi(?![a-zA-Z])/g, 'π')
    .replace(/\\Pi(?![a-zA-Z])/g, 'Π')
    .replace(/\\theta(?![a-zA-Z])/g, 'θ')
    .replace(/\\alpha(?![a-zA-Z])/g, 'α')
    .replace(/\\beta(?![a-zA-Z])/g, 'β')
    .replace(/\\gamma(?![a-zA-Z])/g, 'γ')
    .replace(/\\Delta(?![a-zA-Z])/g, 'Δ')
    .replace(/\\delta(?![a-zA-Z])/g, 'δ')
    .replace(/\\lambda(?![a-zA-Z])/g, 'λ')
    .replace(/\\omega(?![a-zA-Z])/g, 'ω')
    .replace(/\\Omega(?![a-zA-Z])/g, 'Ω')
    .replace(/\\phi(?![a-zA-Z])|\\varphi(?![a-zA-Z])/g, 'φ')
    .replace(/\\Phi(?![a-zA-Z])/g, 'Φ')
    .replace(/\\sigma(?![a-zA-Z])/g, 'σ')
    .replace(/\\Sigma(?![a-zA-Z])/g, 'Σ')
    .replace(/\\mu(?![a-zA-Z])/g, 'μ')
    .replace(/\\rho(?![a-zA-Z])/g, 'ρ')
    .replace(/\\varepsilon(?![a-zA-Z])|\\epsilon(?![a-zA-Z])/g, 'ε')
    .replace(/\\angle(?![a-zA-Z])/g, '∠')
    .replace(/\\measuredangle(?![a-zA-Z])/g, '∡')
    .replace(/\\perp(?![a-zA-Z])/g, '⊥')
    .replace(/\\parallel(?![a-zA-Z])/g, '∥')
    .replace(/\\triangle(?![a-zA-Z])/g, '△')
    .replace(/\\cong(?![a-zA-Z])/g, '≅')
    .replace(/\\sim(?![a-zA-Z])/g, '∼')
    .replace(/\\sin(?![a-zA-Z])/g, 'sin')
    .replace(/\\cos(?![a-zA-Z])/g, 'cos')
    .replace(/\\tan(?![a-zA-Z])/g, 'tan')
    .replace(/\\cot(?![a-zA-Z])/g, 'cot')
    .replace(/\\sec(?![a-zA-Z])/g, 'sec')
    .replace(/\\csc(?![a-zA-Z])/g, 'csc')
    .replace(/\\log(?![a-zA-Z])/g, 'log')
    .replace(/\\ln(?![a-zA-Z])/g, 'ln')
    .replace(/\\lim(?![a-zA-Z])/g, 'lim')
    .replace(/\\partial(?![a-zA-Z])/g, '∂')
    .replace(/\\to(?![a-zA-Z])/g, '→')
    .replace(/\\rightarrow(?![a-zA-Z])/g, '→')
    .replace(/\\leftarrow(?![a-zA-Z])/g, '←')
    .replace(/\\int(?![a-zA-Z])/g, '∫')
    .replace(/\\iint(?![a-zA-Z])/g, '∬')
    .replace(/\\sum(?![a-zA-Z])/g, '∑')
    .replace(/\\prod(?![a-zA-Z])/g, '∏')
    .replace(/\\ldots(?![a-zA-Z])|\\cdots(?![a-zA-Z])|\\dots(?![a-zA-Z])/g, '…')
    .replace(/\\%/g, '%');
}

export const stripLatexDelimiters = toVisualMath;
