import { AppIconName } from '../app-icon/app-icon.component';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 2: Teacher Virtual Math Keyboard Models
 */

export type MathKeyboardCategory = 'BASIC' | 'ALGEBRA' | 'GEOMETRY' | 'CALCULUS';

export type VisualTemplateType =
  | 'FRACTION'
  | 'SQRT'
  | 'NTH_ROOT'
  | 'POWER'
  | 'SUBSCRIPT'
  | 'MATRIX'
  | 'INTEGRAL'
  | 'INDEFINITE_INTEGRAL'
  | 'LIMIT'
  | 'SUMMATION'
  | 'LOG'
  | 'LN'
  | 'ABS'
  | 'PARENS';

export type MatrixBracketStyle = 'bmatrix' | 'pmatrix' | 'vmatrix' | 'Bmatrix';

export interface IVisualMathEditorTarget {
  isConnected?: boolean;
  focus(): void;
  getRawValue(): string;
  insertTextOrSymbol(content: string): void;
  insertMathAtom(latex: string): void;
  updateAtomLatex(atomId: string, latex: string): void;
  deleteAtom(atomId: string): void;
  backspace(): void;
  clear(): void;
  setInputMode(mode: 'none' | 'text'): void;
}

export interface IVisualSlot {
  id: string;
  labelAr: string;
  labelEn: string;
  placeholder: string;
  value: string;
}

export interface IVisualTemplate {
  type: VisualTemplateType;
  titleAr: string;
  titleEn: string;
  slots: IVisualSlot[];
  activeSlotIndex: number;
  matrixRows?: number;
  matrixCols?: number;
  matrixStyle?: MatrixBracketStyle;
}

export interface IParsedMathSymbol {
  id: string;
  type: VisualTemplateType;
  titleAr: string;
  titleEn: string;
  startIndex: number;
  endIndex: number;
  rawLatex: string;
  displayPreview: string;
  template: IVisualTemplate;
}

export interface IMathSymbolKey {
  label: string; // KaTeX code to display on key or display symbol
  latex: string; // LaTeX code to insert
  cursorOffset?: number; // Cursor position offset from insertion end
  ariaLabel?: string;
  category: MathKeyboardCategory;
  templateType?: VisualTemplateType;
}

export interface INumericKey {
  label: string;
  value: string;
  ariaLabel?: string;
}

const SUPERSCRIPT_MAP: Record<string, string> = {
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

const SUBSCRIPT_MAP: Record<string, string> = {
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
  'x': 'ₓ'
};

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

/**
 * Converts raw LaTeX commands to clean visual mathematical symbols
 * and strips raw LaTeX delimiters ($...$, $$...$$, \(...\), \[...\]),
 * ensuring no raw LaTeX syntax or delimiters are ever displayed as plain text in the UI.
 */
export function toVisualMath(text: string): string {
  if (!text) return '';

  // 1. Strip math delimiters, delimiter sizing commands, and LaTeX spacing
  let out = text
    .replace(/\$\$/g, '')
    .replace(/(?<!\\)\$/g, '')
    .replace(/\\\[/g, '')
    .replace(/\\\]/g, '')
    .replace(/\\\(/g, '')
    .replace(/\\\)/g, '')
    .replace(/\\left\s*([(\[|.]|\\\{)/g, (_m, d) => (d === '.' ? '' : d === '\\{' ? '{' : d))
    .replace(/\\right\s*([)\]|.]|\\\})/g, (_m, d) => (d === '.' ? '' : d === '\\}' ? '}' : d))
    .replace(/\\\{/g, '{')
    .replace(/\\\}/g, '}')
    .replace(/\\qquad|\\quad/g, ' ')
    .replace(/\s*\\,\s*dx/g, ' dx')
    .replace(/\\[,;:!]/g, ' ');

  // 2. Matrix & structured calculus/log forms BEFORE standalone command replacements strip backslashes
  out = out
    .replace(/\\begin\{(bmatrix|pmatrix|vmatrix|Bmatrix|matrix)\}([\s\S]*?)\\end\{\1\}/g, (_m, env, body) => {
      const rows = (body as string)
        .split('\\\\')
        .map((r) => r.split('&').map((c) => c.trim()).join(' '))
        .map((r) => r.trim())
        .filter(Boolean);
      const formatted = `[${rows.join(' ; ')}]`;
      return env === 'pmatrix' ? `(${rows.join(' ; ')})` : env === 'vmatrix' ? `|${rows.join(' ; ')}|` : formatted;
    })
    .replace(/\\sum_\{([^{}]*)\}\^\{([^{}]*)\}\s*/g, '∑($1 to $2) ')
    .replace(/\\int_\{([^{}]*)\}\^\{([^{}]*)\}\s*/g, '∫($1 to $2) ')
    .replace(/\\lim_\{([^{}]*?)\s*\\to\s*([^{}]*?)\}\s*/g, (_m, v, t) => `lim(${v.trim()}→${t.trim()}) `)
    .replace(/\\log_\{([^{}]*)\}\(([^)]*)\)/g, 'log_$1($2)')
    .replace(/\\ln\(([^)]*)\)/g, 'ln($1)');

  // 3. Unwrap font/text/accent commands and degree symbol
  out = out
    .replace(/\\mathbb\{R\}/g, 'ℝ')
    .replace(/\\mathbb\{N\}/g, 'ℕ')
    .replace(/\\mathbb\{Z\}/g, 'ℤ')
    .replace(/\\mathbb\{Q\}/g, 'ℚ')
    .replace(/\\mathbb\{C\}/g, 'ℂ')
    .replace(/\\(?:text|textrm|textbf|mathrm|mathbf|mathit|mathsf|overline)\{([^{}]*)\}/g, '$1')
    .replace(/\\bar\{([^{}]*)\}/g, '$1')
    .replace(/\\vec\{([^{}]*)\}/g, '$1')
    .replace(/\^\{\\circ\}|\\circ(?![a-zA-Z])/g, '°')
    .replace(/\\degree(?![a-zA-Z])/g, '°');

  // 4. Convert simple powers and subscripts before resolving nested braces inside \frac / \sqrt
  out = out
    .replace(/\^\{([^{}]*)\}/g, (_m, exp) => convertToSuperscript(exp))
    .replace(/\^([0-9ni])/g, (_m, ch) => SUPERSCRIPT_MAP[ch] || `^${ch}`)
    .replace(/(?<!log)_\{([^{}]*)\}/g, (_m, sub) => convertToSubscript(sub))
    .replace(/(?<!log)_([0-9])/g, (_m, ch) => SUBSCRIPT_MAP[ch] || `_${ch}`);

  // 5. Resolve derivatives, roots, and fractions (multi-pass handles nested roots inside fractions)
  for (let pass = 0; pass < 3; pass++) {
    const prev = out;
    out = out
      .replace(/\\frac\{d\}\{dx\}/g, 'd/dx')
      .replace(/\\frac\{dy\}\{dx\}/g, 'dy/dx')
      .replace(/\\frac\{\\partial\}\{\\partial x\}/g, '∂/∂x')
      .replace(/\\frac\{1\}\{2\}/g, '½')
      .replace(/\\sqrt\[([^\]]*)\]\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_m, deg, rad) =>
        SIMPLE_ROOT_RADICAND_RE.test(rad.trim()) ? `${deg}√${rad.trim()}` : `${deg}√(${rad.trim()})`
      )
      .replace(/\\sqrt\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_m, rad) =>
        SIMPLE_ROOT_RADICAND_RE.test(rad.trim()) ? `√${rad.trim()}` : `√(${rad.trim()})`
      )
      .replace(/\\frac\{((?:[^{}]|\{[^{}]*\})*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g, '($1/$2)');
    if (out === prev) break;
  }

  // 6. Named LaTeX operators, relations, arrows, sets, and Greek letters
  return out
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

/**
 * Strips raw LaTeX delimiters ($...$, $$...$$, \(...\), \[...\]) and formats math symbols
 * cleanly so that users never see raw code delimiters in the user interface.
 * Implemented as a direct alias to `toVisualMath` adhering strictly to DRY (RULES.md §1.1).
 */
export const stripLatexDelimiters = toVisualMath;

export function createVisualTemplate(type: VisualTemplateType): IVisualTemplate {
  switch (type) {
    case 'FRACTION':
      return {
        type: 'FRACTION',
        titleAr: 'تعديل الكسر',
        titleEn: 'Edit Fraction',
        slots: [
          { id: 'num', labelAr: 'البسط', labelEn: 'Numerator', placeholder: '3', value: '' },
          { id: 'den', labelAr: 'المقام', labelEn: 'Denominator', placeholder: '5', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'SQRT':
      return {
        type: 'SQRT',
        titleAr: 'تعديل الجذر التربيعي',
        titleEn: 'Edit Square Root',
        slots: [
          { id: 'radicand', labelAr: 'ما بداخل الجذر', labelEn: 'Radicand', placeholder: '16', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'NTH_ROOT':
      return {
        type: 'NTH_ROOT',
        titleAr: 'تعديل الجذر النوني',
        titleEn: 'Edit N-th Root',
        slots: [
          { id: 'degree', labelAr: 'دليل الجذر (n)', labelEn: 'Degree (n)', placeholder: '3', value: '' },
          { id: 'radicand', labelAr: 'ما بداخل الجذر', labelEn: 'Radicand', placeholder: '27', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'POWER':
      return {
        type: 'POWER',
        titleAr: 'تعديل الأس',
        titleEn: 'Edit Exponent',
        slots: [
          { id: 'base', labelAr: 'الأساس', labelEn: 'Base', placeholder: 'x', value: 'x' },
          { id: 'exp', labelAr: 'الأس', labelEn: 'Exponent', placeholder: '2', value: '2' }
        ],
        activeSlotIndex: 1
      };
    case 'SUBSCRIPT':
      return {
        type: 'SUBSCRIPT',
        titleAr: 'تعديل الدليل السفلي',
        titleEn: 'Edit Subscript',
        slots: [
          { id: 'base', labelAr: 'الرمز الأساسي', labelEn: 'Base', placeholder: 'x', value: 'x' },
          { id: 'sub', labelAr: 'الدليل السفلي', labelEn: 'Subscript', placeholder: '1', value: '1' }
        ],
        activeSlotIndex: 1
      };
    case 'INTEGRAL':
      return {
        type: 'INTEGRAL',
        titleAr: 'تعديل التكامل المحدد',
        titleEn: 'Edit Definite Integral',
        slots: [
          { id: 'lower', labelAr: 'الحد السفلي (a)', labelEn: 'Lower (a)', placeholder: '0', value: '0' },
          { id: 'upper', labelAr: 'الحد العلوي (b)', labelEn: 'Upper (b)', placeholder: '1', value: '1' },
          { id: 'expr', labelAr: 'الدالة f(x)', labelEn: 'Integrand', placeholder: 'x', value: 'x' }
        ],
        activeSlotIndex: 2
      };
    case 'INDEFINITE_INTEGRAL':
      return {
        type: 'INDEFINITE_INTEGRAL',
        titleAr: 'تعديل التكامل غير المحدد',
        titleEn: 'Edit Indefinite Integral',
        slots: [
          { id: 'expr', labelAr: 'الدالة المراد مكاملتها', labelEn: 'Integrand', placeholder: 'x', value: 'x' }
        ],
        activeSlotIndex: 0
      };
    case 'LIMIT':
      return {
        type: 'LIMIT',
        titleAr: 'تعديل النهاية',
        titleEn: 'Edit Limit',
        slots: [
          { id: 'to', labelAr: 'تقترب x من', labelEn: 'x approaches', placeholder: '0', value: '0' },
          { id: 'expr', labelAr: 'الدالة المراد دراستها', labelEn: 'Expression', placeholder: 'f(x)', value: '' }
        ],
        activeSlotIndex: 1
      };
    case 'SUMMATION':
      return {
        type: 'SUMMATION',
        titleAr: 'تعديل التجميع',
        titleEn: 'Edit Summation',
        slots: [
          { id: 'lower', labelAr: 'بداية التجميع', labelEn: 'Lower limit', placeholder: 'i=1', value: 'i=1' },
          { id: 'upper', labelAr: 'نهاية التجميع', labelEn: 'Upper limit', placeholder: 'n', value: 'n' },
          { id: 'expr', labelAr: 'المقدار المراد جمعه', labelEn: 'Expression', placeholder: 'i', value: 'i' }
        ],
        activeSlotIndex: 2
      };
    case 'LOG':
      return {
        type: 'LOG',
        titleAr: 'تعديل اللوغاريتم',
        titleEn: 'Edit Logarithm',
        slots: [
          { id: 'base', labelAr: 'أساس اللوغاريتم (a)', labelEn: 'Base (a)', placeholder: '10', value: '10' },
          { id: 'val', labelAr: 'العدد (b)', labelEn: 'Value (b)', placeholder: 'x', value: 'x' }
        ],
        activeSlotIndex: 1
      };
    case 'LN':
      return {
        type: 'LN',
        titleAr: 'تعديل اللوغاريتم (ln)',
        titleEn: 'Edit Natural Log',
        slots: [
          { id: 'val', labelAr: 'العدد (x)', labelEn: 'Value (x)', placeholder: 'x', value: 'x' }
        ],
        activeSlotIndex: 0
      };
    case 'ABS':
      return {
        type: 'ABS',
        titleAr: 'تعديل القيمة المطلقة',
        titleEn: 'Edit Absolute Value',
        slots: [
          { id: 'val', labelAr: 'ما بداخل المقياس', labelEn: 'Inside Value', placeholder: 'x', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'PARENS':
      return {
        type: 'PARENS',
        titleAr: 'تعديل الأقواس',
        titleEn: 'Edit Parentheses',
        slots: [
          { id: 'val', labelAr: 'ما بداخل القوسين', labelEn: 'Inside Parentheses', placeholder: 'x', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'MATRIX':
      return {
        type: 'MATRIX',
        titleAr: 'تعديل المصفوفة',
        titleEn: 'Edit Matrix',
        matrixRows: 2,
        matrixCols: 2,
        matrixStyle: 'bmatrix',
        slots: [
          { id: 'r0_c0', labelAr: '1,1', labelEn: '1,1', placeholder: 'a', value: '' },
          { id: 'r0_c1', labelAr: '1,2', labelEn: '1,2', placeholder: 'b', value: '' },
          { id: 'r1_c0', labelAr: '2,1', labelEn: '2,1', placeholder: 'c', value: '' },
          { id: 'r1_c1', labelAr: '2,2', labelEn: '2,2', placeholder: 'd', value: '' }
        ],
        activeSlotIndex: 0
      };
  }
}

const SLOT_VISUAL_SUPER_MAP: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', 'ⁿ': 'n', 'ⁱ': 'i'
};

const SLOT_VISUAL_SUB_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  'ₐ': 'a', 'ₑ': 'e', 'ᵢ': 'i', 'ₖ': 'k', 'ₘ': 'm', 'ₙ': 'n', 'ₓ': 'x'
};

/**
 * Converts a teacher-facing visual slot string back to valid LaTeX behind the scenes
 * while preserving any existing valid LaTeX commands (e.g. \pi, \sin(x)).
 */
export function visualSlotToLatex(rawSlot: string): string {
  const trimmed = (rawSlot || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ]+)/g, (_m, seq) => {
      const ascii = Array.from(seq as string).map((ch) => SLOT_VISUAL_SUPER_MAP[ch] ?? ch).join('');
      return `^{${ascii}}`;
    })
    .replace(/([₀₁₂₃₄₅₆₇₈₉ₐₑᵢₖₘₙₓ]+)/g, (_m, seq) => {
      const ascii = Array.from(seq as string).map((ch) => SLOT_VISUAL_SUB_MAP[ch] ?? ch).join('');
      return ascii.length === 1 ? `_${ascii}` : `_{${ascii}}`;
    })
    .replace(/½/g, '\\frac{1}{2}')
    .replace(/([0-9a-zA-Z]+)√\(([^()]+)\)/g, '\\sqrt[$1]{$2}')
    .replace(/([0-9a-zA-Z]+)√([0-9a-zA-Z]+(?:\^\{[^{}]*\})?)/g, '\\sqrt[$1]{$2}')
    .replace(/√\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/√([0-9a-zA-Z]+(?:\^\{[^{}]*\})?)/g, '\\sqrt{$1}')
    .replace(/π/g, '\\pi ')
    .replace(/θ/g, '\\theta ')
    .replace(/∞/g, '\\infty ')
    .replace(/≤/g, '\\le ')
    .replace(/≥/g, '\\ge ')
    .replace(/≠/g, '\\neq ')
    .replace(/±/g, '\\pm ')
    .replace(/×/g, '\\times ')
    .replace(/÷/g, '\\div ')
    .replace(/°/g, '^{\\circ}')
    .trim();
}

export function compileTemplateLatex(template: IVisualTemplate): string {
  const s = template.slots;
  const val = (idx: number, fallback: string): string => {
    const converted = visualSlotToLatex(s[idx]?.value ?? '');
    return converted || fallback;
  };
  switch (template.type) {
    case 'FRACTION': {
      return `\\frac{${val(0, 'a')}}{${val(1, 'b')}}`;
    }
    case 'SQRT': {
      return `\\sqrt{${val(0, 'x')}}`;
    }
    case 'NTH_ROOT': {
      return `\\sqrt[${val(0, 'n')}]{${val(1, 'x')}}`;
    }
    case 'POWER': {
      return `${val(0, 'x')}^{${val(1, '2')}}`;
    }
    case 'SUBSCRIPT': {
      return `${val(0, 'x')}_{${val(1, '1')}}`;
    }
    case 'MATRIX': {
      const rows = Math.max(1, template.matrixRows || 2);
      const cols = Math.max(1, template.matrixCols || 2);
      const style = template.matrixStyle || 'bmatrix';
      const rowStrings: string[] = [];
      for (let r = 0; r < rows; r++) {
        const colVals: string[] = [];
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          colVals.push(val(idx, '0'));
        }
        rowStrings.push(colVals.join(' & '));
      }
      return `\\begin{${style}} ${rowStrings.join(' \\\\ ')} \\end{${style}}`;
    }
    case 'INTEGRAL': {
      return `\\int_{${val(0, '0')}}^{${val(1, '1')}} ${val(2, 'x')} \\, dx`;
    }
    case 'INDEFINITE_INTEGRAL': {
      return `\\int ${val(0, 'x')} \\, dx`;
    }
    case 'LIMIT': {
      return `\\lim_{x \\to ${val(0, '0')}} ${val(1, 'f(x)')}`;
    }
    case 'SUMMATION': {
      return `\\sum_{${val(0, 'i=1')}}^{${val(1, 'n')}} ${val(2, 'i')}`;
    }
    case 'LOG': {
      return `\\log_{${val(0, '10')}}(${val(1, 'x')})`;
    }
    case 'LN': {
      return `\\ln(${val(0, 'x')})`;
    }
    case 'ABS': {
      return `|${val(0, 'x')}|`;
    }
    case 'PARENS': {
      return `(${val(0, 'x')})`;
    }
  }
}

export const NUMERIC_KEYPAD_KEYS: INumericKey[] = [
  { label: '1', value: '1', ariaLabel: 'Digit 1' },
  { label: '2', value: '2', ariaLabel: 'Digit 2' },
  { label: '3', value: '3', ariaLabel: 'Digit 3' },
  { label: '4', value: '4', ariaLabel: 'Digit 4' },
  { label: '5', value: '5', ariaLabel: 'Digit 5' },
  { label: '6', value: '6', ariaLabel: 'Digit 6' },
  { label: '7', value: '7', ariaLabel: 'Digit 7' },
  { label: '8', value: '8', ariaLabel: 'Digit 8' },
  { label: '9', value: '9', ariaLabel: 'Digit 9' },
  { label: '0', value: '0', ariaLabel: 'Digit 0' },
  { label: '.', value: '.', ariaLabel: 'Decimal point' },
  { label: ',', value: ',', ariaLabel: 'Comma' },
  { label: '+', value: '+', ariaLabel: 'Plus' },
  { label: '-', value: '-', ariaLabel: 'Minus' },
  { label: '=', value: '=', ariaLabel: 'Equals' }
];

export interface IMathCategoryTab {
  id: MathKeyboardCategory;
  titleAr: string;
  titleEn: string;
  icon: AppIconName;
}

export const MATH_CATEGORY_TABS: IMathCategoryTab[] = [
  { id: 'BASIC', titleAr: 'رموز وعمليات', titleEn: 'Basic & Ops', icon: 'calculator' },
  { id: 'ALGEBRA', titleAr: 'جبر وأسس وكسور', titleEn: 'Algebra & Roots', icon: 'hash' },
  { id: 'GEOMETRY', titleAr: 'هندسة وزوايا', titleEn: 'Geometry & Angles', icon: 'grid' },
  { id: 'CALCULUS', titleAr: 'تفاضل وتكامل', titleEn: 'Calculus & Limits', icon: 'activity' }
];

export const MATH_KEYBOARD_KEYS: IMathSymbolKey[] = [
  // --- BASIC & OPERATIONS ---
  { label: 'π', latex: 'π', category: 'BASIC', ariaLabel: 'Pi' },
  { label: 'θ', latex: 'θ', category: 'BASIC', ariaLabel: 'Theta' },
  { label: '±', latex: '±', category: 'BASIC', ariaLabel: 'Plus minus' },
  { label: '×', latex: '×', category: 'BASIC', ariaLabel: 'Multiply' },
  { label: '÷', latex: '÷', category: 'BASIC', ariaLabel: 'Divide' },
  { label: '≤', latex: '≤', category: 'BASIC', ariaLabel: 'Less than or equal' },
  { label: '≥', latex: '≥', category: 'BASIC', ariaLabel: 'Greater than or equal' },
  { label: '≠', latex: '≠', category: 'BASIC', ariaLabel: 'Not equal' },
  { label: '≈', latex: '≈', category: 'BASIC', ariaLabel: 'Approximately equal' },
  { label: '=', latex: '=', category: 'BASIC', ariaLabel: 'Equals' },
  { label: '+', latex: '+', category: 'BASIC', ariaLabel: 'Plus' },
  { label: '-', latex: '-', category: 'BASIC', ariaLabel: 'Minus' },
  { label: '·', latex: '·', category: 'BASIC', ariaLabel: 'Dot product' },
  { label: '∞', latex: '∞', category: 'BASIC', ariaLabel: 'Infinity' },
  { label: '∈', latex: '∈', category: 'BASIC', ariaLabel: 'Element of' },
  { label: '∉', latex: '∉', category: 'BASIC', ariaLabel: 'Not element of' },
  { label: '⊂', latex: '⊂', category: 'BASIC', ariaLabel: 'Subset' },
  { label: '∪', latex: '∪', category: 'BASIC', ariaLabel: 'Union' },
  { label: '∩', latex: '∩', category: 'BASIC', ariaLabel: 'Intersection' },
  { label: '%', latex: '%', category: 'BASIC', ariaLabel: 'Percent' },
  { label: '°', latex: '°', category: 'BASIC', ariaLabel: 'Degree' },
  { label: '√', latex: '√', templateType: 'SQRT', category: 'BASIC', ariaLabel: 'Square root' },
  { label: '∴', latex: '∴', category: 'BASIC', ariaLabel: 'Therefore' },
  { label: '∵', latex: '∵', category: 'BASIC', ariaLabel: 'Because' },

  // --- ALGEBRA & FRACTIONS ---
  { label: '½', latex: '½', category: 'ALGEBRA', ariaLabel: 'Fraction half' },
  { label: 'a/b', latex: '\\frac{a}{b}', templateType: 'FRACTION', category: 'ALGEBRA', ariaLabel: 'Fraction' },
  { label: '[⊞]', latex: '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}', templateType: 'MATRIX', category: 'ALGEBRA', ariaLabel: 'Matrix' },
  { label: '√x', latex: '√x', templateType: 'SQRT', category: 'ALGEBRA', ariaLabel: 'Square root of x' },
  { label: 'ⁿ√x', latex: 'ⁿ√x', templateType: 'NTH_ROOT', category: 'ALGEBRA', ariaLabel: 'Nth root' },
  { label: 'x²', latex: 'x²', category: 'ALGEBRA', ariaLabel: 'x squared' },
  { label: 'x³', latex: 'x³', category: 'ALGEBRA', ariaLabel: 'x cubed' },
  { label: 'xⁿ', latex: 'xⁿ', category: 'ALGEBRA', ariaLabel: 'x power n' },
  { label: 'xʸ', latex: 'x^{y}', templateType: 'POWER', category: 'ALGEBRA', ariaLabel: 'Custom power exponent' },
  { label: 'xᵢ', latex: 'x_{i}', templateType: 'SUBSCRIPT', category: 'ALGEBRA', ariaLabel: 'Subscript index' },
  { label: '|x|', latex: '|x|', templateType: 'ABS', category: 'ALGEBRA', ariaLabel: 'Absolute value' },
  { label: 'log', latex: 'log()', templateType: 'LOG', category: 'ALGEBRA', ariaLabel: 'Logarithm' },
  { label: 'ln', latex: 'ln()', templateType: 'LN', category: 'ALGEBRA', ariaLabel: 'Natural log' },
  { label: '(x)', latex: '(x)', templateType: 'PARENS', category: 'ALGEBRA', ariaLabel: 'Parentheses' },
  { label: '[x]', latex: '[x]', category: 'ALGEBRA', ariaLabel: 'Square brackets' },
  { label: '{x}', latex: '{x}', category: 'ALGEBRA', ariaLabel: 'Braces' },
  { label: 'f(x)', latex: 'f(x)', category: 'ALGEBRA', ariaLabel: 'Function f of x' },
  { label: 'g(x)', latex: 'g(x)', category: 'ALGEBRA', ariaLabel: 'Function g of x' },
  { label: 'x', latex: 'x', category: 'ALGEBRA', ariaLabel: 'Variable x' },
  { label: 'y', latex: 'y', category: 'ALGEBRA', ariaLabel: 'Variable y' },
  { label: 'z', latex: 'z', category: 'ALGEBRA', ariaLabel: 'Variable z' },
  { label: 'a', latex: 'a', category: 'ALGEBRA', ariaLabel: 'Variable a' },
  { label: 'b', latex: 'b', category: 'ALGEBRA', ariaLabel: 'Variable b' },
  { label: 'c', latex: 'c', category: 'ALGEBRA', ariaLabel: 'Variable c' },
  { label: 'n', latex: 'n', category: 'ALGEBRA', ariaLabel: 'Variable n' },
  { label: '²', latex: '²', category: 'ALGEBRA', ariaLabel: 'Superscript 2' },
  { label: '³', latex: '³', category: 'ALGEBRA', ariaLabel: 'Superscript 3' },
  { label: 'ⁿ', latex: 'ⁿ', category: 'ALGEBRA', ariaLabel: 'Superscript n' },

  // --- GEOMETRY & ANGLES ---
  { label: '△', latex: '△', category: 'GEOMETRY', ariaLabel: 'Triangle' },
  { label: '∠', latex: '∠', category: 'GEOMETRY', ariaLabel: 'Angle' },
  { label: '⊥', latex: '⊥', category: 'GEOMETRY', ariaLabel: 'Perpendicular' },
  { label: '∥', latex: '∥', category: 'GEOMETRY', ariaLabel: 'Parallel' },
  { label: '°', latex: '°', category: 'GEOMETRY', ariaLabel: 'Degree' },
  { label: 'sin', latex: 'sin()', category: 'GEOMETRY', ariaLabel: 'Sine' },
  { label: 'cos', latex: 'cos()', category: 'GEOMETRY', ariaLabel: 'Cosine' },
  { label: 'tan', latex: 'tan()', category: 'GEOMETRY', ariaLabel: 'Tangent' },
  { label: 'cot', latex: 'cot()', category: 'GEOMETRY', ariaLabel: 'Cotangent' },
  { label: 'sec', latex: 'sec()', category: 'GEOMETRY', ariaLabel: 'Secant' },
  { label: 'csc', latex: 'csc()', category: 'GEOMETRY', ariaLabel: 'Cosecant' },
  { label: 'α', latex: 'α', category: 'GEOMETRY', ariaLabel: 'Alpha' },
  { label: 'β', latex: 'β', category: 'GEOMETRY', ariaLabel: 'Beta' },
  { label: 'γ', latex: 'γ', category: 'GEOMETRY', ariaLabel: 'Gamma' },
  { label: 'Δ', latex: 'Δ', category: 'GEOMETRY', ariaLabel: 'Delta' },
  { label: '≅', latex: '≅', category: 'GEOMETRY', ariaLabel: 'Congruent' },
  { label: '∼', latex: '∼', category: 'GEOMETRY', ariaLabel: 'Similar' },
  { label: 'λ', latex: 'λ', category: 'GEOMETRY', ariaLabel: 'Lambda' },
  { label: 'ω', latex: 'ω', category: 'GEOMETRY', ariaLabel: 'Omega' },

  // --- CALCULUS & LIMITS ---
  { label: '∫', latex: '∫', category: 'CALCULUS', ariaLabel: 'Indefinite integral' },
  { label: '∫ₐᵇ', latex: '\\int_{a}^{b}', templateType: 'INTEGRAL', category: 'CALCULUS', ariaLabel: 'Definite integral' },
  { label: '∬', latex: '∬', category: 'CALCULUS', ariaLabel: 'Double integral' },
  { label: 'd/dx', latex: 'd/dx', category: 'CALCULUS', ariaLabel: 'Derivative d/dx' },
  { label: 'dy/dx', latex: 'dy/dx', category: 'CALCULUS', ariaLabel: 'Derivative dy/dx' },
  { label: '∂/∂x', latex: '∂/∂x', category: 'CALCULUS', ariaLabel: 'Partial derivative' },
  { label: '∑', latex: '∑', category: 'CALCULUS', ariaLabel: 'Summation' },
  { label: '∑ₐᵇ', latex: '\\sum_{i=1}^{n}', templateType: 'SUMMATION', category: 'CALCULUS', ariaLabel: 'Summation with bounds' },
  { label: '∏', latex: '∏', category: 'CALCULUS', ariaLabel: 'Product' },
  { label: 'lim', latex: 'lim', category: 'CALCULUS', ariaLabel: 'Limit' },
  { label: 'lim→', latex: '\\lim_{x \\to 0}', templateType: 'LIMIT', category: 'CALCULUS', ariaLabel: 'Limit with target' },
  { label: "f'(x)", latex: "f'(x)", category: 'CALCULUS', ariaLabel: 'First derivative' },
  { label: 'dx', latex: 'dx', category: 'CALCULUS', ariaLabel: 'dx differential' },
  { label: 'dy', latex: 'dy', category: 'CALCULUS', ariaLabel: 'dy differential' },
  { label: '→', latex: '→', category: 'CALCULUS', ariaLabel: 'Approaches arrow' }
];

/**
 * Parses all composite mathematical symbols present in text (fractions, roots, powers, integrals, etc.)
 * so the teacher can edit them directly on screen through the visual math keyboard.
 */
export function parseMathSymbolsFromText(text: string): IParsedMathSymbol[] {
  if (!text) return [];

  const candidates: IParsedMathSymbol[] = [];
  let match: RegExpExecArray | null;

  // 0. Matrices: \begin{bmatrix|pmatrix|vmatrix|Bmatrix|matrix}...\end{...}
  const matrixRegex = /\\begin\{(bmatrix|pmatrix|vmatrix|Bmatrix|matrix)\}([\s\S]*?)\\end\{\1\}/g;
  while ((match = matrixRegex.exec(text)) !== null) {
    const raw = match[0];
    const style = (match[1] === 'matrix' ? 'bmatrix' : match[1]) as MatrixBracketStyle;
    const body = match[2];
    const parsedRows = body
      .split('\\\\')
      .map((r) => r.trim())
      .filter((r, idx, arr) => r.length > 0 || idx < arr.length - 1);
    const grid = (parsedRows.length > 0 ? parsedRows : ['']).map((r) =>
      r.split('&').map((c) => toVisualMath(c.trim()))
    );
    const numRows = Math.max(1, grid.length);
    const numCols = Math.max(1, ...grid.map((r) => r.length));
    const slots: IVisualSlot[] = [];
    for (let r = 0; r < numRows; r++) {
      for (let c = 0; c < numCols; c++) {
        slots.push({
          id: `r${r}_c${c}`,
          labelAr: `${r + 1},${c + 1}`,
          labelEn: `${r + 1},${c + 1}`,
          placeholder: '0',
          value: grid[r]?.[c] ?? ''
        });
      }
    }
    candidates.push({
      id: `sym_mat_${match.index}`,
      type: 'MATRIX',
      titleAr: 'مصفوفة',
      titleEn: 'Matrix',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'MATRIX',
        titleAr: 'تعديل المصفوفة',
        titleEn: 'Edit Matrix',
        matrixRows: numRows,
        matrixCols: numCols,
        matrixStyle: style,
        slots,
        activeSlotIndex: 0
      }
    });
  }

  // 1. Fractions: \frac{num}{den}, \dfrac{num}{den}, \tfrac{num}{den}
  const nestedBrace = '(?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*';
  const fracRegex = new RegExp(`\\\\(?:frac|dfrac|tfrac)\\{(${nestedBrace})\\}\\{(${nestedBrace})\\}`, 'g');
  while ((match = fracRegex.exec(text)) !== null) {
    const raw = match[0];
    const num = match[1];
    const den = match[2];
    candidates.push({
      id: `sym_frac_${match.index}`,
      type: 'FRACTION',
      titleAr: 'كسر اعتيادي',
      titleEn: 'Fraction',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'FRACTION',
        titleAr: 'تعديل الكسر',
        titleEn: 'Edit Fraction',
        slots: [
          { id: 'num', labelAr: 'البسط', labelEn: 'Numerator', placeholder: '3', value: num },
          { id: 'den', labelAr: 'المقام', labelEn: 'Denominator', placeholder: '5', value: den }
        ],
        activeSlotIndex: 0
      }
    });
  }

const REVERSE_SUPERSCRIPT_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(SUPERSCRIPT_MAP).map(([k, v]) => [v, k])
);

const REVERSE_SUBSCRIPT_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(SUBSCRIPT_MAP).map(([k, v]) => [v, k])
);

function decodeSuperscriptString(sup: string): string {
  return Array.from(sup)
    .map((ch) => REVERSE_SUPERSCRIPT_MAP[ch] ?? ch)
    .join('');
}

function decodeSubscriptString(sub: string): string {
  return Array.from(sub)
    .map((ch) => REVERSE_SUBSCRIPT_MAP[ch] ?? ch)
    .join('');
}

// 1b. Visual Fractions: (num/den) including compound terms like (x+1/x-2), and unicode ½
  const visualFracRegex = /\(([^()/]+)\/([^()/]+)\)/g;
  while ((match = visualFracRegex.exec(text)) !== null) {
    const raw = match[0];
    const num = match[1].trim();
    const den = match[2].trim();
    const isDerivative = (num === 'd' && den === 'dx') || (num === 'dy' && den === 'dx') || (num === '∂' && den === '∂x');
    if (isDerivative) continue;
    candidates.push({
      id: `sym_vfrac_${match.index}`,
      type: 'FRACTION',
      titleAr: 'كسر اعتيادي',
      titleEn: 'Fraction',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `\\frac{${num}}{${den}}`,
      displayPreview: raw,
      template: {
        type: 'FRACTION',
        titleAr: 'تعديل الكسر',
        titleEn: 'Edit Fraction',
        slots: [
          { id: 'num', labelAr: 'البسط', labelEn: 'Numerator', placeholder: '3', value: num },
          { id: 'den', labelAr: 'المقام', labelEn: 'Denominator', placeholder: '5', value: den }
        ],
        activeSlotIndex: 0
      }
    });
  }

  const unicodeHalfRegex = /½/g;
  while ((match = unicodeHalfRegex.exec(text)) !== null) {
    candidates.push({
      id: `sym_vhalf_${match.index}`,
      type: 'FRACTION',
      titleAr: 'كسر اعتيادي',
      titleEn: 'Fraction',
      startIndex: match.index,
      endIndex: match.index + 1,
      rawLatex: '\\frac{1}{2}',
      displayPreview: '½',
      template: {
        type: 'FRACTION',
        titleAr: 'تعديل الكسر',
        titleEn: 'Edit Fraction',
        slots: [
          { id: 'num', labelAr: 'البسط', labelEn: 'Numerator', placeholder: '3', value: '1' },
          { id: 'den', labelAr: 'المقام', labelEn: 'Denominator', placeholder: '5', value: '2' }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // 2. Nth Root: \sqrt[deg]{rad}
  const nthRootRegex = /\\sqrt\[([^\]]*)\]\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
  while ((match = nthRootRegex.exec(text)) !== null) {
    const raw = match[0];
    const deg = match[1];
    const rad = match[2];
    candidates.push({
      id: `sym_nth_${match.index}`,
      type: 'NTH_ROOT',
      titleAr: 'جذر نوني',
      titleEn: 'N-th Root',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'NTH_ROOT',
        titleAr: 'تعديل الجذر النوني',
        titleEn: 'Edit N-th Root',
        slots: [
          { id: 'degree', labelAr: 'دليل الجذر (n)', labelEn: 'Degree (n)', placeholder: '3', value: deg },
          { id: 'radicand', labelAr: 'ما بداخل الجذر', labelEn: 'Radicand', placeholder: '27', value: rad }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // 2b. Visual Nth Root: deg√(rad) or deg√rad
  const visualNthRootRegex = /([0-9a-zA-Z\u0600-\u06FF]+)√(?:\(([^()]+)\)|([0-9a-zA-Z\u0600-\u06FF⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+))/g;
  while ((match = visualNthRootRegex.exec(text)) !== null) {
    const raw = match[0];
    const deg = match[1];
    const rad = (match[2] ?? match[3] ?? '').trim();
    candidates.push({
      id: `sym_vnth_${match.index}`,
      type: 'NTH_ROOT',
      titleAr: 'جذر نوني',
      titleEn: 'N-th Root',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `\\sqrt[${deg}]{${rad}}`,
      displayPreview: raw,
      template: {
        type: 'NTH_ROOT',
        titleAr: 'تعديل الجذر النوني',
        titleEn: 'Edit N-th Root',
        slots: [
          { id: 'degree', labelAr: 'دليل الجذر (n)', labelEn: 'Degree (n)', placeholder: '3', value: deg },
          { id: 'radicand', labelAr: 'ما بداخل الجذر', labelEn: 'Radicand', placeholder: '27', value: rad }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // 3. Square Root: \sqrt{rad} (must not be part of \sqrt[)
  const sqrtRegex = /(?<!\\sqrt\[[^\]]*\])\\sqrt\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
  while ((match = sqrtRegex.exec(text)) !== null) {
    const raw = match[0];
    const rad = match[1];
    candidates.push({
      id: `sym_sqrt_${match.index}`,
      type: 'SQRT',
      titleAr: 'جذر تربيعي',
      titleEn: 'Square Root',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'SQRT',
        titleAr: 'تعديل الجذر التربيعي',
        titleEn: 'Edit Square Root',
        slots: [
          { id: 'radicand', labelAr: 'ما بداخل الجذر', labelEn: 'Radicand', placeholder: '16', value: rad }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // 3b. Visual Square Root: √(rad) or √rad (excluding if preceded by deg in deg√rad)
  const visualSqrtRegex = /(?<![0-9a-zA-Z\u0600-\u06FF])√(?:\(([^()]+)\)|([a-zA-Z0-9\u0600-\u06FF⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+))/g;
  while ((match = visualSqrtRegex.exec(text)) !== null) {
    const raw = match[0];
    const rad = (match[1] ?? match[2] ?? '').trim();
    candidates.push({
      id: `sym_vsqrt_${match.index}`,
      type: 'SQRT',
      titleAr: 'جذر تربيعي',
      titleEn: 'Square Root',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `\\sqrt{${rad}}`,
      displayPreview: raw,
      template: {
        type: 'SQRT',
        titleAr: 'تعديل الجذر التربيعي',
        titleEn: 'Edit Square Root',
        slots: [
          { id: 'radicand', labelAr: 'ما بداخل الجذر', labelEn: 'Radicand', placeholder: '16', value: rad }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // 4. Summation: \sum_{lower}^{upper} expr
  const sumRegex = /\\sum_\{([^{}]*)\}\^\{([^{}]*)\}(?:\s*([^\s$+\-=]+|\S+))?/g;
  while ((match = sumRegex.exec(text)) !== null) {
    const raw = match[0];
    const lower = match[1];
    const upper = match[2];
    const expr = match[3] || 'i';
    candidates.push({
      id: `sym_sum_${match.index}`,
      type: 'SUMMATION',
      titleAr: 'رمز التجميع (سيجما)',
      titleEn: 'Summation',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'SUMMATION',
        titleAr: 'تعديل التجميع',
        titleEn: 'Edit Summation',
        slots: [
          { id: 'lower', labelAr: 'بداية التجميع', labelEn: 'Lower limit', placeholder: 'i=1', value: lower },
          { id: 'upper', labelAr: 'نهاية التجميع', labelEn: 'Upper limit', placeholder: 'n', value: upper },
          { id: 'expr', labelAr: 'المقدار المراد جمعه', labelEn: 'Expression', placeholder: 'i', value: expr }
        ],
        activeSlotIndex: 2
      }
    });
  }

  // 4b. Visual Summation: ∑(lower to upper) expr
  const visualSumRegex = /∑\(([^()]*?)\s+to\s+([^()]*?)\)\s*([^\s$+\-=]+|\S+)/g;
  while ((match = visualSumRegex.exec(text)) !== null) {
    const raw = match[0];
    const lower = match[1].trim();
    const upper = match[2].trim();
    const expr = match[3].trim();
    candidates.push({
      id: `sym_vsum_${match.index}`,
      type: 'SUMMATION',
      titleAr: 'رمز التجميع (سيجما)',
      titleEn: 'Summation',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `\\sum_{${lower}}^{${upper}} ${expr}`,
      displayPreview: raw,
      template: {
        type: 'SUMMATION',
        titleAr: 'تعديل التجميع',
        titleEn: 'Edit Summation',
        slots: [
          { id: 'lower', labelAr: 'بداية التجميع', labelEn: 'Lower limit', placeholder: 'i=1', value: lower },
          { id: 'upper', labelAr: 'نهاية التجميع', labelEn: 'Upper limit', placeholder: 'n', value: upper },
          { id: 'expr', labelAr: 'المقدار المراد جمعه', labelEn: 'Expression', placeholder: 'i', value: expr }
        ],
        activeSlotIndex: 2
      }
    });
  }

  // 5. Definite Integral: \int_{a}^{b} expr \, dx
  const defIntRegex = /\\int_\{([^{}]*)\}\^\{([^{}]*)\}(?:\s*(.*?)(?:\\,\s*dx|\s+dx|(?=\\int|\\sum|\$|\n|$)))?/g;
  while ((match = defIntRegex.exec(text)) !== null) {
    const raw = match[0];
    const a = match[1];
    const b = match[2];
    const expr = (match[3] || 'x').trim();
    candidates.push({
      id: `sym_defint_${match.index}`,
      type: 'INTEGRAL',
      titleAr: 'تكامل محدد',
      titleEn: 'Definite Integral',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'INTEGRAL',
        titleAr: 'تعديل التكامل المحدد',
        titleEn: 'Edit Definite Integral',
        slots: [
          { id: 'lower', labelAr: 'الحد السفلي (a)', labelEn: 'Lower (a)', placeholder: '0', value: a },
          { id: 'upper', labelAr: 'الحد العلوي (b)', labelEn: 'Upper (b)', placeholder: '1', value: b },
          { id: 'expr', labelAr: 'الدالة f(x)', labelEn: 'Integrand', placeholder: 'x', value: expr }
        ],
        activeSlotIndex: 2
      }
    });
  }

  // 5b. Visual Definite Integral: ∫(a to b) expr dx
  const visualDefIntRegex = /∫\(([^()]*?)\s+to\s+([^()]*?)\)\s*(.*?)\s+dx/g;
  while ((match = visualDefIntRegex.exec(text)) !== null) {
    const raw = match[0];
    const a = match[1].trim();
    const b = match[2].trim();
    const expr = (match[3] || 'x').trim();
    candidates.push({
      id: `sym_vdefint_${match.index}`,
      type: 'INTEGRAL',
      titleAr: 'تكامل محدد',
      titleEn: 'Definite Integral',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `\\int_{${a}}^{${b}} ${expr} \\, dx`,
      displayPreview: raw,
      template: {
        type: 'INTEGRAL',
        titleAr: 'تعديل التكامل المحدد',
        titleEn: 'Edit Definite Integral',
        slots: [
          { id: 'lower', labelAr: 'الحد السفلي (a)', labelEn: 'Lower (a)', placeholder: '0', value: a },
          { id: 'upper', labelAr: 'الحد العلوي (b)', labelEn: 'Upper (b)', placeholder: '1', value: b },
          { id: 'expr', labelAr: 'الدالة f(x)', labelEn: 'Integrand', placeholder: 'x', value: expr }
        ],
        activeSlotIndex: 2
      }
    });
  }

  // 6. Indefinite Integral: \int expr \, dx (must not have _ or ^ immediately following)
  const indefIntRegex = /(?<!\\int_[^{}]*\^[^{}]*)\\int(?!_[^{}]*\^[^{}]*)(?:\s*(.*?)(?:\\,\s*dx|\s+dx|(?=\\int|\\sum|\$|\n|$)))/g;
  while ((match = indefIntRegex.exec(text)) !== null) {
    const raw = match[0];
    const expr = (match[1] || 'x').trim();
    candidates.push({
      id: `sym_indefint_${match.index}`,
      type: 'INDEFINITE_INTEGRAL',
      titleAr: 'تكامل غير محدد',
      titleEn: 'Indefinite Integral',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'INDEFINITE_INTEGRAL',
        titleAr: 'تعديل التكامل غير المحدد',
        titleEn: 'Edit Indefinite Integral',
        slots: [
          { id: 'expr', labelAr: 'الدالة المراد مكاملتها', labelEn: 'Integrand', placeholder: 'x', value: expr }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // 6b. Visual Indefinite Integral: ∫ expr dx
  const visualIndefIntRegex = /∫(?!\([^()]*?\s+to\s+[^()]*?\))\s*([^\n]+?)\s+dx/g;
  while ((match = visualIndefIntRegex.exec(text)) !== null) {
    const raw = match[0];
    const expr = (match[1] || 'x').trim();
    candidates.push({
      id: `sym_vindefint_${match.index}`,
      type: 'INDEFINITE_INTEGRAL',
      titleAr: 'تكامل غير محدد',
      titleEn: 'Indefinite Integral',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `\\int ${expr} \\, dx`,
      displayPreview: raw,
      template: {
        type: 'INDEFINITE_INTEGRAL',
        titleAr: 'تعديل التكامل غير المحدد',
        titleEn: 'Edit Indefinite Integral',
        slots: [
          { id: 'expr', labelAr: 'الدالة المراد مكاملتها', labelEn: 'Integrand', placeholder: 'x', value: expr }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // 7. Limit: \lim_{x \to val} expr
  const limRegex = /\\lim_\{\s*(?:x\s*\\to\s*)?([^{}]*)\}(?:\s*(.*?)(?=\s*\$|\n|$|\\lim|\\int|\\sum))?/g;
  while ((match = limRegex.exec(text)) !== null) {
    const raw = match[0];
    const toVal = match[1];
    const expr = (match[2] || 'f(x)').trim();
    candidates.push({
      id: `sym_lim_${match.index}`,
      type: 'LIMIT',
      titleAr: 'نهاية رياضية (lim)',
      titleEn: 'Limit (lim)',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'LIMIT',
        titleAr: 'تعديل النهاية',
        titleEn: 'Edit Limit',
        slots: [
          { id: 'to', labelAr: 'تقترب x من', labelEn: 'x approaches', placeholder: '0', value: toVal },
          { id: 'expr', labelAr: 'الدالة المراد دراستها', labelEn: 'Expression', placeholder: 'f(x)', value: expr }
        ],
        activeSlotIndex: 1
      }
    });
  }

  // 7b. Visual Limit: lim(x→val) expr
  const visualLimRegex = /lim\(\s*(?:x\s*→\s*)?([^()]+)\)\s*([^\n$]+?)(?=\s*$|\n|\s+lim\(|\s+∫|\s+∑|$)/g;
  while ((match = visualLimRegex.exec(text)) !== null) {
    const raw = match[0];
    const toVal = match[1].trim();
    const expr = (match[2] || 'f(x)').trim();
    candidates.push({
      id: `sym_vlim_${match.index}`,
      type: 'LIMIT',
      titleAr: 'نهاية رياضية (lim)',
      titleEn: 'Limit (lim)',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `\\lim_{x \\to ${toVal}} ${expr}`,
      displayPreview: raw,
      template: {
        type: 'LIMIT',
        titleAr: 'تعديل النهاية',
        titleEn: 'Edit Limit',
        slots: [
          { id: 'to', labelAr: 'تقترب x من', labelEn: 'x approaches', placeholder: '0', value: toVal },
          { id: 'expr', labelAr: 'الدالة المراد دراستها', labelEn: 'Expression', placeholder: 'f(x)', value: expr }
        ],
        activeSlotIndex: 1
      }
    });
  }

  // 8. Logarithm: \log_{base}(val)
  const logRegex = /\\log_\{([^{}]*)\}\(([^\)]*)\)/g;
  while ((match = logRegex.exec(text)) !== null) {
    const raw = match[0];
    const base = match[1];
    const val = match[2];
    candidates.push({
      id: `sym_log_${match.index}`,
      type: 'LOG',
      titleAr: 'لوغاريتم',
      titleEn: 'Logarithm',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'LOG',
        titleAr: 'تعديل اللوغاريتم',
        titleEn: 'Edit Logarithm',
        slots: [
          { id: 'base', labelAr: 'أساس اللوغاريتم (a)', labelEn: 'Base (a)', placeholder: '10', value: base },
          { id: 'val', labelAr: 'العدد (b)', labelEn: 'Value (b)', placeholder: 'x', value: val }
        ],
        activeSlotIndex: 1
      }
    });
  }

  // 8b. Visual Logarithm: log_base(val)
  const visualLogRegex = /\blog_([^\s(]+)\(([^()]+)\)/g;
  while ((match = visualLogRegex.exec(text)) !== null) {
    const raw = match[0];
    const base = match[1].trim();
    const val = match[2].trim();
    candidates.push({
      id: `sym_vlog_${match.index}`,
      type: 'LOG',
      titleAr: 'لوغاريتم',
      titleEn: 'Logarithm',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `\\log_{${base}}(${val})`,
      displayPreview: raw,
      template: {
        type: 'LOG',
        titleAr: 'تعديل اللوغاريتم',
        titleEn: 'Edit Logarithm',
        slots: [
          { id: 'base', labelAr: 'أساس اللوغاريتم (a)', labelEn: 'Base (a)', placeholder: '10', value: base },
          { id: 'val', labelAr: 'العدد (b)', labelEn: 'Value (b)', placeholder: 'x', value: val }
        ],
        activeSlotIndex: 1
      }
    });
  }

  // 9. Natural Log: \ln(val) or visual ln(val)
  const lnRegex = /(?:\\ln|\bln)\(([^\)]*)\)/g;
  while ((match = lnRegex.exec(text)) !== null) {
    const raw = match[0];
    const val = match[1];
    candidates.push({
      id: `sym_ln_${match.index}`,
      type: 'LN',
      titleAr: 'لوغاريتم طبيعي (ln)',
      titleEn: 'Natural Log (ln)',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw.startsWith('\\') ? raw : `\\ln(${val})`,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'LN',
        titleAr: 'تعديل اللوغاريتم (ln)',
        titleEn: 'Edit Natural Log',
        slots: [
          { id: 'val', labelAr: 'العدد (x)', labelEn: 'Value (x)', placeholder: 'x', value: val }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // 10. Power: base^{exp} or base^(exp) or base^digit (excluding if preceded by \int or \sum)
  const powRegex = /(?<!\\(?:int|sum)[^{}]*)(\b[a-zA-Z0-9\)]+)\^\{([^{}]*)\}|(?<!\\(?:int|sum)[^{}]*)(\b[a-zA-Z0-9\)]+)\^\(([^()]+)\)|(?<!\\(?:int|sum)[^{}]*)(\b[a-zA-Z0-9\)]+)\^([0-9a-zA-Z])/g;
  while ((match = powRegex.exec(text)) !== null) {
    const raw = match[0];
    const base = match[1] || match[3] || match[5];
    const exp = match[2] || match[4] || match[6];
    candidates.push({
      id: `sym_pow_${match.index}`,
      type: 'POWER',
      titleAr: 'أس وقوة',
      titleEn: 'Power',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'POWER',
        titleAr: 'تعديل الأس',
        titleEn: 'Edit Power Directly',
        slots: [
          { id: 'base', labelAr: 'الأساس', labelEn: 'Base', placeholder: 'x', value: base },
          { id: 'exp', labelAr: 'الأس', labelEn: 'Exponent', placeholder: '2', value: exp }
        ],
        activeSlotIndex: 1
      }
    });
  }

  // 10b. Visual Power: base[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ]+
  const visualPowRegex = /([a-zA-Z0-9\u0600-\u06FF\)]+)([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ]+)/g;
  while ((match = visualPowRegex.exec(text)) !== null) {
    const raw = match[0];
    const base = match[1];
    const exp = decodeSuperscriptString(match[2]);
    candidates.push({
      id: `sym_vpow_${match.index}`,
      type: 'POWER',
      titleAr: 'أس وقوة',
      titleEn: 'Power',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `${base}^{${exp}}`,
      displayPreview: raw,
      template: {
        type: 'POWER',
        titleAr: 'تعديل الأس',
        titleEn: 'Edit Power Directly',
        slots: [
          { id: 'base', labelAr: 'الأساس', labelEn: 'Base', placeholder: 'x', value: base },
          { id: 'exp', labelAr: 'الأس', labelEn: 'Exponent', placeholder: '2', value: exp }
        ],
        activeSlotIndex: 1
      }
    });
  }

  // 11. Subscript: base_{sub} or base_digit (excluding if preceded by \int, \sum, \lim, \log)
  const subRegex = /(?<!\\(?:int|sum|lim|log)[^{}]*)(?<!\blog)(\b[a-zA-Z0-9\)]+)_\{([^{}]*)\}|(?<!\\(?:int|sum|lim|log)[^{}]*)(?<!\blog)(\b[a-zA-Z0-9\)]+)_([0-9a-zA-Z])/g;
  while ((match = subRegex.exec(text)) !== null) {
    const raw = match[0];
    const base = match[1] || match[3];
    const sub = match[2] || match[4];
    candidates.push({
      id: `sym_sub_${match.index}`,
      type: 'SUBSCRIPT',
      titleAr: 'دليل سفلي',
      titleEn: 'Subscript',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'SUBSCRIPT',
        titleAr: 'تعديل الدليل السفلي',
        titleEn: 'Edit Subscript',
        slots: [
          { id: 'base', labelAr: 'الرمز الأساسي', labelEn: 'Base', placeholder: 'x', value: base },
          { id: 'sub', labelAr: 'الدليل السفلي', labelEn: 'Subscript', placeholder: '1', value: sub }
        ],
        activeSlotIndex: 1
      }
    });
  }

  // 11b. Visual Subscript: base[₀-₉ₐₑᵢₖₘₙₓ]+
  const visualSubRegex = /([a-zA-Z0-9\u0600-\u06FF]+)([₀₁₂₃₄₅₆₇₈₉ₐₑᵢₖₘₙₓ]+)/g;
  while ((match = visualSubRegex.exec(text)) !== null) {
    const raw = match[0];
    const base = match[1];
    const sub = decodeSubscriptString(match[2]);
    candidates.push({
      id: `sym_vsub_${match.index}`,
      type: 'SUBSCRIPT',
      titleAr: 'دليل سفلي',
      titleEn: 'Subscript',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: `${base}_{${sub}}`,
      displayPreview: raw,
      template: {
        type: 'SUBSCRIPT',
        titleAr: 'تعديل الدليل السفلي',
        titleEn: 'Edit Subscript',
        slots: [
          { id: 'base', labelAr: 'الرمز الأساسي', labelEn: 'Base', placeholder: 'x', value: base },
          { id: 'sub', labelAr: 'الدليل السفلي', labelEn: 'Subscript', placeholder: '1', value: sub }
        ],
        activeSlotIndex: 1
      }
    });
  }

  // 12. Absolute Value: |val|
  const absRegex = /\|([^|\n]+)\|/g;
  while ((match = absRegex.exec(text)) !== null) {
    const raw = match[0];
    const val = match[1];
    candidates.push({
      id: `sym_abs_${match.index}`,
      type: 'ABS',
      titleAr: 'مقياس / قيمة مطلقة',
      titleEn: 'Absolute Value',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'ABS',
        titleAr: 'تعديل القيمة المطلقة',
        titleEn: 'Edit Absolute Value',
        slots: [
          { id: 'val', labelAr: 'ما بداخل المقياس', labelEn: 'Inside Value', placeholder: 'x', value: val }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // 13. Parentheses: (val) (only if inside contains math characters)
  const parensRegex = /\(([^()\n]*[+\-*\/=\\^_{}≤≥≠±×÷√][^()\n]*)\)/g;
  while ((match = parensRegex.exec(text)) !== null) {
    const raw = match[0];
    const val = match[1];
    candidates.push({
      id: `sym_parens_${match.index}`,
      type: 'PARENS',
      titleAr: 'أقواس دائرية',
      titleEn: 'Parentheses',
      startIndex: match.index,
      endIndex: match.index + raw.length,
      rawLatex: raw,
      displayPreview: toVisualMath(raw),
      template: {
        type: 'PARENS',
        titleAr: 'تعديل الأقواس',
        titleEn: 'Edit Parentheses',
        slots: [
          { id: 'val', labelAr: 'ما بداخل القوسين', labelEn: 'Inside Parentheses', placeholder: 'x', value: val }
        ],
        activeSlotIndex: 0
      }
    });
  }

  // Deduplicate and filter out any candidates that overlap with an already-accepted higher-priority candidate
  const nonOverlapping: IParsedMathSymbol[] = [];
  for (const c of candidates) {
    const overlaps = nonOverlapping.some(
      (existing) => c.startIndex < existing.endIndex && c.endIndex > existing.startIndex
    );
    if (!overlaps) {
      nonOverlapping.push(c);
    }
  }

  // Sort by start position
  return nonOverlapping.sort((a, b) => a.startIndex - b.startIndex);
}

/**
 * Finds the parsed math symbol covering the given cursor position.
 * Returns null if cursor is not inside any parsed composite symbol.
 */
export function findSymbolAtCursor(symbols: IParsedMathSymbol[], cursorPos: number): IParsedMathSymbol | null {
  if (!symbols || symbols.length === 0) return null;
  return symbols.find((s) => cursorPos >= s.startIndex && cursorPos <= s.endIndex) || null;
}

/**
 * Parses a single LaTeX expression / math atom into a visual editing template
 * with user-friendly slot values free of raw LaTeX delimiters.
 */
export function parseLatexToVisualTemplate(latex: string): IVisualTemplate | null {
  const trimmed = (latex || '').trim();
  if (!trimmed) return null;
  const parsed = parseMathSymbolsFromText(trimmed);
  if (parsed.length === 0) return null;

  const tmpl = parsed[0].template;
  return {
    ...tmpl,
    slots: tmpl.slots.map((s) => ({
      ...s,
      value: toVisualMath(s.value)
    }))
  };
}
