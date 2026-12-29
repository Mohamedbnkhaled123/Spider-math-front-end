import {
  IParsedMathSymbol,
  IVisualSlot,
  IVisualTemplate,
  MatrixBracketStyle,
  VisualTemplateType
} from './math-keyboard.types';
import {
  decodeSubscriptString,
  decodeSuperscriptString,
  toVisualMath
} from './math-visual-converter.util';
import { createVisualTemplate } from './math-template-compiler.util';

const SYMBOL_LABELS: Record<VisualTemplateType, { readonly ar: string; readonly en: string }> = {
  MATRIX: { ar: 'مصفوفة', en: 'Matrix' },
  FRACTION: { ar: 'كسر اعتيادي', en: 'Fraction' },
  NTH_ROOT: { ar: 'جذر نوني', en: 'N-th Root' },
  SQRT: { ar: 'جذر تربيعي', en: 'Square Root' },
  SUMMATION: { ar: 'رمز التجميع (سيجما)', en: 'Summation' },
  INTEGRAL: { ar: 'تكامل محدد', en: 'Definite Integral' },
  INDEFINITE_INTEGRAL: { ar: 'تكامل غير محدد', en: 'Indefinite Integral' },
  LIMIT: { ar: 'نهاية رياضية (lim)', en: 'Limit (lim)' },
  LIMIT_RIGHT: { ar: 'نهاية من اليمين', en: 'Right-Hand Limit' },
  LIMIT_LEFT: { ar: 'نهاية من اليسار', en: 'Left-Hand Limit' },
  LOG: { ar: 'لوغاريتم', en: 'Logarithm' },
  LOG_BASE: { ar: 'لوغاريتم بأساس مخصص', en: 'Custom-Base Logarithm' },
  LN: { ar: 'لوغاريتم طبيعي (ln)', en: 'Natural Log (ln)' },
  POWER: { ar: 'أس وقوة', en: 'Power' },
  SUBSCRIPT: { ar: 'دليل سفلي', en: 'Subscript' },
  ABS: { ar: 'مقياس / قيمة مطلقة', en: 'Absolute Value' },
  PARENS: { ar: 'أقواس دائرية', en: 'Parentheses' },
  PERMUTATION: { ar: 'التباديل', en: 'Permutation' },
  COMBINATION: { ar: 'التوافيق', en: 'Combination' },
  BINOMIAL: { ar: 'معامل ذي الحدين', en: 'Binomial Coefficient' },
  FLOOR: { ar: 'دالة الصحيح (الأرضية)', en: 'Floor Function' },
  CEIL: { ar: 'دالة السقف', en: 'Ceiling Function' },
  VECTOR: { ar: 'متجه', en: 'Vector' },
  SEGMENT: { ar: 'قطعة مستقيمة', en: 'Line Segment' },
  RAY: { ar: 'شعاع', en: 'Ray' },
  ANGLE_HAT: { ar: 'زاوية فوق الحروف', en: 'Angle Notation' },
  MEAN_BAR: { ar: 'الوسط الحسابي', en: 'Sample Mean' },
  COND_PROB: { ar: 'الاحتمال الشرطي', en: 'Conditional Probability' }
};

function hydrateTemplate(
  type: VisualTemplateType,
  slotValues: string[],
  titleEnOverride?: string
): IVisualTemplate {
  const base = createVisualTemplate(type);
  return {
    ...base,
    ...(titleEnOverride ? { titleEn: titleEnOverride } : {}),
    slots: base.slots.map((slot, idx) => ({ ...slot, value: slotValues[idx] ?? slot.value }))
  };
}

function pushParsedSymbol(
  list: IParsedMathSymbol[],
  idPrefix: string,
  type: VisualTemplateType,
  startIndex: number,
  length: number,
  rawLatex: string,
  displayPreview: string,
  slotValues: string[],
  titleEnOverride?: string
): void {
  const labels = SYMBOL_LABELS[type];
  list.push({
    id: `${idPrefix}_${startIndex}`,
    type,
    titleAr: labels.ar,
    titleEn: labels.en,
    startIndex,
    endIndex: startIndex + length,
    rawLatex,
    displayPreview,
    template: hydrateTemplate(type, slotValues, titleEnOverride)
  });
}

/**
 * Parses all composite mathematical symbols present in text (fractions, roots, powers, integrals, etc.)
 * so the teacher can edit them directly on screen through the visual math keyboard.
 */
export function parseMathSymbolsFromText(text: string): IParsedMathSymbol[] {
  if (!text) return [];

  const candidates: IParsedMathSymbol[] = [];
  let match: RegExpExecArray | null;

  // 0. Matrices
  const matrixRegex = /\\begin\{(bmatrix|pmatrix|vmatrix|Bmatrix|matrix)\}([\s\S]*?)\\end\{\1\}/g;
  while ((match = matrixRegex.exec(text)) !== null) {
    const raw = match[0];
    const style = (match[1] === 'matrix' ? 'bmatrix' : match[1]) as MatrixBracketStyle;
    const parsedRows = match[2]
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

  // 1. LaTeX Fractions, Binomials, Visual Fractions & Unicode ½
  const nestedBrace = '(?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*';
  const binomRegex = new RegExp(`\\\\(?:binom|tbinom|dbinom)\\{(${nestedBrace})\\}\\{(${nestedBrace})\\}`, 'g');
  while ((match = binomRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_binom', 'BINOMIAL', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1], match[2]]);
  }

  const permCombLatexRegex = new RegExp(
    `(?:(?:\\{\\})|(?<=^|[\\s(]))\\^(?:\\{(${nestedBrace})\\}|([0-9a-zA-Z]))([PC])_(?:\\{(${nestedBrace})\\}|([0-9a-zA-Z]))`,
    'g'
  );
  while ((match = permCombLatexRegex.exec(text)) !== null) {
    const nVal = (match[1] ?? match[2] ?? '').trim();
    const kind = match[3] === 'P' ? 'PERMUTATION' : 'COMBINATION';
    const rVal = (match[4] ?? match[5] ?? '').trim();
    pushParsedSymbol(candidates, kind === 'PERMUTATION' ? 'sym_perm' : 'sym_comb', kind, match.index, match[0].length, match[0], toVisualMath(match[0]), [nVal, rVal]);
  }

  const permCombVisualRegex = /(?<![a-zA-Z0-9\u0600-\u06FF])([⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+)([PC])([₀₁₂₃₄₅₆₇₈₉ᵣₙ]+)/g;
  while ((match = permCombVisualRegex.exec(text)) !== null) {
    const nVal = decodeSuperscriptString(match[1]);
    const kind = match[2] === 'P' ? 'PERMUTATION' : 'COMBINATION';
    const rVal = decodeSubscriptString(match[3]);
    const rawLatex = `{}^{${nVal}}${match[2]}_{${rVal}}`;
    pushParsedSymbol(candidates, kind === 'PERMUTATION' ? 'sym_vperm' : 'sym_vcomb', kind, match.index, match[0].length, rawLatex, match[0], [nVal, rVal]);
  }

  const fracRegex = new RegExp(`\\\\(?:frac|dfrac|tfrac)\\{(${nestedBrace})\\}\\{(${nestedBrace})\\}`, 'g');
  while ((match = fracRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_frac', 'FRACTION', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1], match[2]]);
  }

  const visualFracRegex = /\(([^()/]+)\/([^()/]+)\)/g;
  while ((match = visualFracRegex.exec(text)) !== null) {
    const num = match[1].trim();
    const den = match[2].trim();
    if ((num === 'd' && den === 'dx') || (num === 'dy' && den === 'dx') || (num === '∂' && den === '∂x')) {
      continue;
    }
    pushParsedSymbol(candidates, 'sym_vfrac', 'FRACTION', match.index, match[0].length, `\\frac{${num}}{${den}}`, match[0], [num, den]);
  }

  const unicodeHalfRegex = /½/g;
  while ((match = unicodeHalfRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_vhalf', 'FRACTION', match.index, 1, '\\frac{1}{2}', '½', ['1', '2']);
  }

  // 2. Nth Root (LaTeX & visual)
  const nthRootRegex = /\\sqrt\[([^\]]*)\]\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
  while ((match = nthRootRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_nth', 'NTH_ROOT', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1], match[2]]);
  }

  const visualNthRootRegex = /([0-9a-zA-Z\u0600-\u06FF]+)√(?:\(([^()]+)\)|([0-9a-zA-Z\u0600-\u06FF⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+))/g;
  while ((match = visualNthRootRegex.exec(text)) !== null) {
    const rad = (match[2] ?? match[3] ?? '').trim();
    pushParsedSymbol(candidates, 'sym_vnth', 'NTH_ROOT', match.index, match[0].length, `\\sqrt[${match[1]}]{${rad}}`, match[0], [match[1], rad]);
  }

  // 3. Square Root (LaTeX & visual)
  const sqrtRegex = /(?<!\\sqrt\[[^\]]*\])\\sqrt\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
  while ((match = sqrtRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_sqrt', 'SQRT', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1]]);
  }

  const visualSqrtRegex = /(?<![0-9a-zA-Z\u0600-\u06FF])√(?:\(([^()]+)\)|([a-zA-Z0-9\u0600-\u06FF⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ]+))/g;
  while ((match = visualSqrtRegex.exec(text)) !== null) {
    const rad = (match[1] ?? match[2] ?? '').trim();
    pushParsedSymbol(candidates, 'sym_vsqrt', 'SQRT', match.index, match[0].length, `\\sqrt{${rad}}`, match[0], [rad]);
  }

  // 4. Summation (LaTeX & visual)
  const sumRegex = /\\sum_\{([^{}]*)\}\^\{([^{}]*)\}(?:\s*([^\s$+\-=]+|\S+))?/g;
  while ((match = sumRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_sum', 'SUMMATION', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1], match[2], match[3] || 'i']);
  }

  const visualSumRegex = /∑\(([^()]*?)\s+to\s+([^()]*?)\)\s*([^\s$+\-=]+|\S+)/g;
  while ((match = visualSumRegex.exec(text)) !== null) {
    const lower = match[1].trim();
    const upper = match[2].trim();
    const expr = match[3].trim();
    pushParsedSymbol(candidates, 'sym_vsum', 'SUMMATION', match.index, match[0].length, `\\sum_{${lower}}^{${upper}} ${expr}`, match[0], [lower, upper, expr]);
  }

  // 5. Definite Integral (LaTeX & visual)
  const defIntRegex = /\\int_\{([^{}]*)\}\^\{([^{}]*)\}(?:\s*(.*?)(?:\\,\s*dx|\s+dx|(?=\\int|\\sum|\$|\n|$)))?/g;
  while ((match = defIntRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_defint', 'INTEGRAL', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1], match[2], (match[3] || 'x').trim()]);
  }

  const visualDefIntRegex = /∫\(([^()]*?)\s+to\s+([^()]*?)\)\s*(.*?)\s+dx/g;
  while ((match = visualDefIntRegex.exec(text)) !== null) {
    const a = match[1].trim();
    const b = match[2].trim();
    const expr = (match[3] || 'x').trim();
    pushParsedSymbol(candidates, 'sym_vdefint', 'INTEGRAL', match.index, match[0].length, `\\int_{${a}}^{${b}} ${expr} \\, dx`, match[0], [a, b, expr]);
  }

  // 6. Indefinite Integral (LaTeX & visual)
  const indefIntRegex = /(?<!\\int_[^{}]*\^[^{}]*)\\int(?!_[^{}]*\^[^{}]*)(?:\s*(.*?)(?:\\,\s*dx|\s+dx|(?=\\int|\\sum|\$|\n|$)))/g;
  while ((match = indefIntRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_indefint', 'INDEFINITE_INTEGRAL', match.index, match[0].length, match[0], toVisualMath(match[0]), [(match[1] || 'x').trim()]);
  }

  const visualIndefIntRegex = /∫(?!\([^()]*?\s+to\s+[^()]*?\))\s*([^\n]+?)\s+dx/g;
  while ((match = visualIndefIntRegex.exec(text)) !== null) {
    const expr = (match[1] || 'x').trim();
    pushParsedSymbol(candidates, 'sym_vindefint', 'INDEFINITE_INTEGRAL', match.index, match[0].length, `\\int ${expr} \\, dx`, match[0], [expr]);
  }

  // 7. Limit (LaTeX & visual, including right-hand and left-hand one-sided limits)
  const limRegex = new RegExp(
    `\\\\lim_\\{\\s*(?:x\\s*\\\\to\\s*)?(${nestedBrace})\\}(?:\\s*(.*?)(?=\\s*\\$|\\n|$|\\\\lim|\\\\int|\\\\sum))?`,
    'g'
  );
  while ((match = limRegex.exec(text)) !== null) {
    const rawTarget = (match[1] || '').trim();
    const expr = (match[2] || '').trim();
    const unwrapGroupedTarget = (t: string): string =>
      t.startsWith('{') && t.endsWith('}') ? t.slice(1, -1).trim() : t;
    if (/(?:\^\{\+\}|\^\+|⁺)$/.test(rawTarget)) {
      const target = unwrapGroupedTarget(rawTarget.replace(/(?:\^\{\+\}|\^\+|⁺)$/, '').trim());
      pushParsedSymbol(candidates, 'sym_lim_r', 'LIMIT_RIGHT', match.index, match[0].length, match[0], toVisualMath(match[0]), [target, expr]);
    } else if (/(?:\^\{-\}|\^-|⁻)$/.test(rawTarget)) {
      const target = unwrapGroupedTarget(rawTarget.replace(/(?:\^\{-\}|\^-|⁻)$/, '').trim());
      pushParsedSymbol(candidates, 'sym_lim_l', 'LIMIT_LEFT', match.index, match[0].length, match[0], toVisualMath(match[0]), [target, expr]);
    } else {
      pushParsedSymbol(candidates, 'sym_lim', 'LIMIT', match.index, match[0].length, match[0], toVisualMath(match[0]), [rawTarget, expr]);
    }
  }

  const visualLimRegex = /lim\(\s*(?:x\s*→\s*)?([^()]+)\)\s*([^\n$]+?)(?=\s*$|\n|\s+lim\(|\s+∫|\s+∑|$)/g;
  while ((match = visualLimRegex.exec(text)) !== null) {
    const toVal = match[1].trim();
    const expr = (match[2] || 'f(x)').trim();
    if (toVal.endsWith('⁺')) {
      const baseTarget = toVal.slice(0, -1).trim();
      pushParsedSymbol(candidates, 'sym_vlim_r', 'LIMIT_RIGHT', match.index, match[0].length, `\\lim_{x \\to ${baseTarget}^{+}} ${expr}`, match[0], [baseTarget, expr]);
    } else if (toVal.endsWith('⁻')) {
      const baseTarget = toVal.slice(0, -1).trim();
      pushParsedSymbol(candidates, 'sym_vlim_l', 'LIMIT_LEFT', match.index, match[0].length, `\\lim_{x \\to ${baseTarget}^{-}} ${expr}`, match[0], [baseTarget, expr]);
    } else {
      pushParsedSymbol(candidates, 'sym_vlim', 'LIMIT', match.index, match[0].length, `\\lim_{x \\to ${toVal}} ${expr}`, match[0], [toVal, expr]);
    }
  }

  // 7b. Floor & Ceiling (LaTeX & visual)
  const floorLatexRegex = /(?:\\left\s*)?\\lfloor\s*(.*?)\s*(?:\\right\s*)?\\rfloor/g;
  while ((match = floorLatexRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_floor', 'FLOOR', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1].trim()]);
  }

  const visualFloorRegex = /⌊([^⌋\n]+)⌋/g;
  while ((match = visualFloorRegex.exec(text)) !== null) {
    const inner = match[1].trim();
    pushParsedSymbol(candidates, 'sym_vfloor', 'FLOOR', match.index, match[0].length, `\\lfloor ${inner} \\rfloor`, match[0], [inner]);
  }

  const ceilLatexRegex = /(?:\\left\s*)?\\lceil\s*(.*?)\s*(?:\\right\s*)?\\rceil/g;
  while ((match = ceilLatexRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_ceil', 'CEIL', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1].trim()]);
  }

  const visualCeilRegex = /⌈([^⌉\n]+)⌉/g;
  while ((match = visualCeilRegex.exec(text)) !== null) {
    const inner = match[1].trim();
    pushParsedSymbol(candidates, 'sym_vceil', 'CEIL', match.index, match[0].length, `\\lceil ${inner} \\rceil`, match[0], [inner]);
  }

  // 7c. Geometry Over-Letter Accents & Statistics Mean Bar
  const accentSpecs: Array<{ prefix: string; cmd: string; type: VisualTemplateType }> = [
    { prefix: 'sym_vec', cmd: 'vec', type: 'VECTOR' },
    { prefix: 'sym_seg', cmd: 'overline', type: 'SEGMENT' },
    { prefix: 'sym_ray', cmd: 'overrightarrow', type: 'RAY' },
    { prefix: 'sym_hat', cmd: 'widehat', type: 'ANGLE_HAT' },
    { prefix: 'sym_bar', cmd: 'bar', type: 'MEAN_BAR' }
  ];
  for (const spec of accentSpecs) {
    const accentRegex = new RegExp(`\\\\${spec.cmd}\\{(${nestedBrace})\\}`, 'g');
    while ((match = accentRegex.exec(text)) !== null) {
      pushParsedSymbol(candidates, spec.prefix, spec.type, match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1].trim()]);
    }
  }

  // 7d. Conditional Probability P(A|B) / P(A \mid B)
  const condProbRegex = /P\(((?:[^()|]|\([^()]*\))+?)\s*(?:\\mid|\|)\s*((?:[^()|]|\([^()]*\))+?)\)/g;
  while ((match = condProbRegex.exec(text)) !== null) {
    const a = match[1].trim();
    const b = match[2].trim();
    pushParsedSymbol(candidates, 'sym_cprob', 'COND_PROB', match.index, match[0].length, `P(${a} \\mid ${b})`, `P(${a}|${b})`, [a, b]);
  }

  // 8. Logarithm (LaTeX & visual)
  const logRegex = /\\log_\{([^{}]*)\}\(((?:[^()]|\([^()]*\))*)\)/g;
  while ((match = logRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_log', 'LOG', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1], match[2]]);
  }

  const visualLogRegex = /\blog_([^\s(]+)\(((?:[^()]|\([^()]*\))+)\)/g;
  while ((match = visualLogRegex.exec(text)) !== null) {
    const base = match[1].trim();
    const val = match[2].trim();
    pushParsedSymbol(candidates, 'sym_vlog', 'LOG', match.index, match[0].length, `\\log_{${base}}(${val})`, match[0], [base, val]);
  }

  // 9. Natural Log
  const lnRegex = /(?:\\ln|\bln)\(((?:[^()]|\([^()]*\))*)\)/g;
  while ((match = lnRegex.exec(text)) !== null) {
    const rawLatex = match[0].startsWith('\\') ? match[0] : `\\ln(${match[1]})`;
    pushParsedSymbol(candidates, 'sym_ln', 'LN', match.index, match[0].length, rawLatex, toVisualMath(match[0]), [match[1]]);
  }

  // 10. Power (LaTeX, standalone custom exponent {}^{...}, & visual)
  const standaloneExpRegex = /(?<!\\(?:int|sum)[^{}]*)\{\}\^\{([^{}]*)\}(?![PC]_)/g;
  while ((match = standaloneExpRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_exp', 'POWER', match.index, match[0].length, match[0], toVisualMath(match[0]), ['', match[1]], 'Edit Power Directly');
  }

  const powRegex = /(?<!\\(?:int|sum)[^{}]*)(\b[a-zA-Z0-9\)]+)\^\{([^{}]*)\}|(?<!\\(?:int|sum)[^{}]*)(\b[a-zA-Z0-9\)]+)\^\(([^()]+)\)|(?<!\\(?:int|sum)[^{}]*)(\b[a-zA-Z0-9\)]+)\^([0-9a-zA-Z])/g;
  while ((match = powRegex.exec(text)) !== null) {
    const base = match[1] || match[3] || match[5];
    const exp = match[2] || match[4] || match[6];
    pushParsedSymbol(candidates, 'sym_pow', 'POWER', match.index, match[0].length, match[0], toVisualMath(match[0]), [base, exp], 'Edit Power Directly');
  }

  const visualPowRegex = /([a-zA-Z0-9\u0600-\u06FF\)]+)([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ]+)/g;
  while ((match = visualPowRegex.exec(text)) !== null) {
    const exp = decodeSuperscriptString(match[2]);
    pushParsedSymbol(candidates, 'sym_vpow', 'POWER', match.index, match[0].length, `${match[1]}^{${exp}}`, match[0], [match[1], exp], 'Edit Power Directly');
  }

  // 11. Subscript (LaTeX & visual)
  const subRegex = /(?<!\\(?:int|sum|lim|log)[^{}]*)(?<!\blog)(\b[a-zA-Z0-9\)]+)_\{([^{}]*)\}|(?<!\\(?:int|sum|lim|log)[^{}]*)(?<!\blog)(\b[a-zA-Z0-9\)]+)_([0-9a-zA-Z])/g;
  while ((match = subRegex.exec(text)) !== null) {
    const base = match[1] || match[3];
    const sub = match[2] || match[4];
    pushParsedSymbol(candidates, 'sym_sub', 'SUBSCRIPT', match.index, match[0].length, match[0], toVisualMath(match[0]), [base, sub]);
  }

  const visualSubRegex = /([a-zA-Z0-9\u0600-\u06FF]+)([₀₁₂₃₄₅₆₇₈₉ₐₑᵢₖₘₙᵣₓ]+)/g;
  while ((match = visualSubRegex.exec(text)) !== null) {
    const sub = decodeSubscriptString(match[2]);
    pushParsedSymbol(candidates, 'sym_vsub', 'SUBSCRIPT', match.index, match[0].length, `${match[1]}_{${sub}}`, match[0], [match[1], sub]);
  }

  // 12. Absolute Value
  const absRegex = /\|([^|\n]+)\|/g;
  while ((match = absRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_abs', 'ABS', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1]]);
  }

  // 13. Parentheses containing math operators
  const parensRegex = /\(([^()\n]*[+\-*\/=\\^_{}≤≥≠±×÷√][^()\n]*)\)/g;
  while ((match = parensRegex.exec(text)) !== null) {
    pushParsedSymbol(candidates, 'sym_parens', 'PARENS', match.index, match[0].length, match[0], toVisualMath(match[0]), [match[1]]);
  }

  // Prefer wider enclosing structured symbols over inner nested fragments (e.g. \lfloor \frac{x}{2} \rfloor -> FLOOR),
  // while keeping generic PARENS lowest priority so parenthesized text never swallows structured symbols.
  const indexedCandidates = candidates.map((item, order) => ({ item, order }));
  indexedCandidates.sort((a, b) => {
    const aIsParens = a.item.type === 'PARENS' ? 1 : 0;
    const bIsParens = b.item.type === 'PARENS' ? 1 : 0;
    if (aIsParens !== bIsParens) return aIsParens - bIsParens;
    const lenDiff =
      (b.item.endIndex - b.item.startIndex) - (a.item.endIndex - a.item.startIndex);
    if (lenDiff !== 0) return lenDiff;
    return a.order - b.order;
  });

  const nonOverlapping: IParsedMathSymbol[] = [];
  for (const { item: c } of indexedCandidates) {
    const overlaps = nonOverlapping.some(
      (existing) => c.startIndex < existing.endIndex && c.endIndex > existing.startIndex
    );
    if (!overlaps) nonOverlapping.push(c);
  }

  return nonOverlapping.sort((a, b) => a.startIndex - b.startIndex);
}

export function findSymbolAtCursor(
  symbols: IParsedMathSymbol[],
  cursorPos: number
): IParsedMathSymbol | null {
  if (!symbols || symbols.length === 0) return null;
  return symbols.find((s) => cursorPos >= s.startIndex && cursorPos <= s.endIndex) || null;
}

export function parseLatexToVisualTemplate(latex: string): IVisualTemplate | null {
  const trimmed = (latex || '').trim();
  if (!trimmed) return null;
  const parsed = parseMathSymbolsFromText(trimmed);
  if (parsed.length === 0) return null;

  const tmpl = parsed[0].template;
  return {
    ...tmpl,
    slots: tmpl.slots.map((s) => ({ ...s, value: toVisualMath(s.value) }))
  };
}
