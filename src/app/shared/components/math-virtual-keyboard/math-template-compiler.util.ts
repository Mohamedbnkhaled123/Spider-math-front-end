import { IVisualTemplate, VisualTemplateType } from './math-keyboard.types';
import { REVERSE_SUBSCRIPT_MAP, REVERSE_SUPERSCRIPT_MAP } from './math-visual-converter.util';

/**
 * Factory and compiler utilities for structured visual math templates.
 */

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
        titleAr: 'أس مخصص',
        titleEn: 'Custom Exponent',
        slots: [
          { id: 'base', labelAr: 'الأساس (اختياري)', labelEn: 'Base (optional)', placeholder: 'x', value: '' },
          { id: 'exp', labelAr: 'الأس (أي قيمة)', labelEn: 'Exponent (any)', placeholder: 'n', value: '' }
        ],
        activeSlotIndex: 0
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
          { id: 'expr', labelAr: 'الدالة المراد دراستها', labelEn: 'Expression', placeholder: 'f(x)', value: 'f(x)' }
        ],
        activeSlotIndex: 1
      };
    case 'LIMIT_RIGHT':
      return {
        type: 'LIMIT_RIGHT',
        titleAr: 'النهاية من اليمين',
        titleEn: 'Right-Hand Limit',
        slots: [
          { id: 'to', labelAr: 'تقترب x من اليمين (a⁺)', labelEn: 'x approaches (a+)', placeholder: 'a', value: '' },
          { id: 'expr', labelAr: 'الدالة f(x)', labelEn: 'Expression', placeholder: 'f(x)', value: 'f(x)' }
        ],
        activeSlotIndex: 0
      };
    case 'LIMIT_LEFT':
      return {
        type: 'LIMIT_LEFT',
        titleAr: 'النهاية من اليسار',
        titleEn: 'Left-Hand Limit',
        slots: [
          { id: 'to', labelAr: 'تقترب x من اليسار (a⁻)', labelEn: 'x approaches (a-)', placeholder: 'a', value: '' },
          { id: 'expr', labelAr: 'الدالة f(x)', labelEn: 'Expression', placeholder: 'f(x)', value: 'f(x)' }
        ],
        activeSlotIndex: 0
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
          { id: 'base', labelAr: 'أساس اللوغاريتم', labelEn: 'Base', placeholder: '10', value: '10' },
          { id: 'val', labelAr: 'العدد (x)', labelEn: 'Value (x)', placeholder: 'x', value: '' }
        ],
        activeSlotIndex: 1
      };
    case 'LOG_BASE':
      return {
        type: 'LOG_BASE',
        titleAr: 'لوغاريتم بأساس مخصص',
        titleEn: 'Custom-Base Logarithm',
        slots: [
          { id: 'base', labelAr: 'أساس اللوغاريتم (b)', labelEn: 'Base (b)', placeholder: 'b', value: '' },
          { id: 'val', labelAr: 'العدد (x)', labelEn: 'Value (x)', placeholder: 'x', value: '' }
        ],
        activeSlotIndex: 0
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
    case 'PERMUTATION':
      return {
        type: 'PERMUTATION',
        titleAr: 'التباديل',
        titleEn: 'Permutation',
        slots: [
          { id: 'n', labelAr: 'العدد الكلي (n)', labelEn: 'Total (n)', placeholder: 'n', value: '' },
          { id: 'r', labelAr: 'المأخوذ (r)', labelEn: 'Taken (r)', placeholder: 'r', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'COMBINATION':
      return {
        type: 'COMBINATION',
        titleAr: 'التوافيق',
        titleEn: 'Combination',
        slots: [
          { id: 'n', labelAr: 'العدد الكلي (n)', labelEn: 'Total (n)', placeholder: 'n', value: '' },
          { id: 'r', labelAr: 'المأخوذ (r)', labelEn: 'Taken (r)', placeholder: 'r', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'BINOMIAL':
      return {
        type: 'BINOMIAL',
        titleAr: 'توافيق (ذي الحدين)',
        titleEn: 'Binomial Coefficient',
        slots: [
          { id: 'n', labelAr: 'العلوي (n)', labelEn: 'Top (n)', placeholder: 'n', value: '' },
          { id: 'r', labelAr: 'السفلي (r)', labelEn: 'Bottom (r)', placeholder: 'r', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'FLOOR':
      return {
        type: 'FLOOR',
        titleAr: 'دالة الصحيح (الأرضية)',
        titleEn: 'Floor Function',
        slots: [
          { id: 'val', labelAr: 'ما بداخل ⌊ ⌋', labelEn: 'Inside Floor', placeholder: 'x', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'CEIL':
      return {
        type: 'CEIL',
        titleAr: 'دالة السقف',
        titleEn: 'Ceiling Function',
        slots: [
          { id: 'val', labelAr: 'ما بداخل ⌈ ⌉', labelEn: 'Inside Ceiling', placeholder: 'x', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'VECTOR':
      return {
        type: 'VECTOR',
        titleAr: 'المتجه',
        titleEn: 'Vector',
        slots: [
          { id: 'sym', labelAr: 'رمز المتجه', labelEn: 'Vector Symbol', placeholder: 'v', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'SEGMENT':
      return {
        type: 'SEGMENT',
        titleAr: 'قطعة مستقيمة',
        titleEn: 'Line Segment',
        slots: [
          { id: 'pts', labelAr: 'طرفا القطعة', labelEn: 'Endpoints', placeholder: 'AB', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'RAY':
      return {
        type: 'RAY',
        titleAr: 'شعاع',
        titleEn: 'Ray',
        slots: [
          { id: 'pts', labelAr: 'نقطتا الشعاع', labelEn: 'Ray Points', placeholder: 'AB', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'ANGLE_HAT':
      return {
        type: 'ANGLE_HAT',
        titleAr: 'زاوية فوق الحروف',
        titleEn: 'Angle Notation',
        slots: [
          { id: 'pts', labelAr: 'رؤوس الزاوية', labelEn: 'Vertices', placeholder: 'ABC', value: '' }
        ],
        activeSlotIndex: 0
      };
    case 'MEAN_BAR':
      return {
        type: 'MEAN_BAR',
        titleAr: 'الوسط الحسابي',
        titleEn: 'Sample Mean',
        slots: [
          { id: 'sym', labelAr: 'رمز المتغير', labelEn: 'Variable', placeholder: 'x', value: 'x' }
        ],
        activeSlotIndex: 0
      };
    case 'COND_PROB':
      return {
        type: 'COND_PROB',
        titleAr: 'الاحتمال الشرطي',
        titleEn: 'Conditional Probability',
        slots: [
          { id: 'event', labelAr: 'الحدث (A)', labelEn: 'Event (A)', placeholder: 'A', value: '' },
          { id: 'given', labelAr: 'الشرط (B)', labelEn: 'Given (B)', placeholder: 'B', value: '' }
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

/**
 * Converts a teacher-facing visual slot string back to valid LaTeX behind the scenes
 * while preserving any existing valid LaTeX commands (e.g. \pi, \sin(x)).
 */
export function visualSlotToLatex(rawSlot: string): string {
  const trimmed = (rawSlot || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/([a-zA-Z])\u0304/g, '\\bar{$1}')
    .replace(/([⁻⁺⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ]+)/g, (_m, seq) => {
      const ascii = Array.from(seq as string)
        .map((ch) => REVERSE_SUPERSCRIPT_MAP[ch] ?? ch)
        .join('');
      return `^{${ascii}}`;
    })
    .replace(/([₀₁₂₃₄₅₆₇₈₉ₐₑᵢₖₘₙᵣₓ]+)/g, (_m, seq) => {
      const ascii = Array.from(seq as string)
        .map((ch) => REVERSE_SUBSCRIPT_MAP[ch] ?? ch)
        .join('');
      return ascii.length === 1 ? `_${ascii}` : `_{${ascii}}`;
    })
    .replace(/(?<!\\)\b(sin|cos|tan|cot|sec|csc)(?=\^)/g, '\\$1')
    .replace(/ℝ/g, '\\mathbb{R} ')
    .replace(/ℤ/g, '\\mathbb{Z} ')
    .replace(/ℕ/g, '\\mathbb{N} ')
    .replace(/ℚ/g, '\\mathbb{Q} ')
    .replace(/ℂ/g, '\\mathbb{C} ')
    .replace(/½/g, '\\frac{1}{2}')
    .replace(/([0-9a-zA-Z]+)√\(([^()]+)\)/g, '\\sqrt[$1]{$2}')
    .replace(/([0-9a-zA-Z]+)√([0-9a-zA-Z]+(?:\^\{[^{}]*\})?)/g, '\\sqrt[$1]{$2}')
    .replace(/√\(([^()]+)\)/g, '\\sqrt{$1}')
    .replace(/√([0-9a-zA-Z]+(?:\^\{[^{}]*\})?)/g, '\\sqrt{$1}')
    .replace(/π/g, '\\pi ')
    .replace(/θ/g, '\\theta ')
    .replace(/φ/g, '\\varphi ')
    .replace(/μ/g, '\\mu ')
    .replace(/σ/g, '\\sigma ')
    .replace(/∞/g, '\\infty ')
    .replace(/≤/g, '\\le ')
    .replace(/≥/g, '\\ge ')
    .replace(/≠/g, '\\neq ')
    .replace(/∝/g, '\\propto ')
    .replace(/∅/g, '\\emptyset ')
    .replace(/⊄/g, '\\not\\subset ')
    .replace(/⊆/g, '\\subseteq ')
    .replace(/⇒/g, '\\Rightarrow ')
    .replace(/⇔/g, '\\Leftrightarrow ')
    .replace(/∀/g, '\\forall ')
    .replace(/∃/g, '\\exists ')
    .replace(/→/g, '\\to ')
    .replace(/⌊/g, '\\lfloor ')
    .replace(/⌋/g, '\\rfloor ')
    .replace(/⌈/g, '\\lceil ')
    .replace(/⌉/g, '\\rceil ')
    .replace(/±/g, '\\pm ')
    .replace(/×/g, '\\times ')
    .replace(/÷/g, '\\div ')
    .replace(/″/g, "''")
    .replace(/′/g, "'")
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
    case 'FRACTION':
      return `\\frac{${val(0, 'a')}}{${val(1, 'b')}}`;
    case 'SQRT':
      return `\\sqrt{${val(0, 'x')}}`;
    case 'NTH_ROOT':
      return `\\sqrt[${val(0, 'n')}]{${val(1, 'x')}}`;
    case 'POWER': {
      const rawBase = visualSlotToLatex(s[0]?.value ?? '');
      const rawExp = visualSlotToLatex(s[1]?.value ?? '');
      if (!rawBase && !rawExp) {
        return 'x^{n}';
      }
      if (!rawBase) {
        return `{}^{${rawExp}}`;
      }
      const safeBase = rawBase.includes('^') ? `{${rawBase}}` : rawBase;
      return `${safeBase}^{${rawExp || 'n'}}`;
    }
    case 'SUBSCRIPT':
      return `${val(0, 'x')}_{${val(1, '1')}}`;
    case 'MATRIX': {
      const rows = Math.max(1, template.matrixRows || 2);
      const cols = Math.max(1, template.matrixCols || 2);
      const style = template.matrixStyle || 'bmatrix';
      const rowStrings: string[] = [];
      for (let r = 0; r < rows; r++) {
        const colVals: string[] = [];
        for (let c = 0; c < cols; c++) {
          colVals.push(val(r * cols + c, '0'));
        }
        rowStrings.push(colVals.join(' & '));
      }
      return `\\begin{${style}} ${rowStrings.join(' \\\\ ')} \\end{${style}}`;
    }
    case 'INTEGRAL':
      return `\\int_{${val(0, '0')}}^{${val(1, '1')}} ${val(2, 'x')} \\, dx`;
    case 'INDEFINITE_INTEGRAL':
      return `\\int ${val(0, 'x')} \\, dx`;
    case 'LIMIT': {
      const expr = visualSlotToLatex(s[1]?.value ?? '');
      return expr ? `\\lim_{x \\to ${val(0, '0')}} ${expr}` : `\\lim_{x \\to ${val(0, '0')}}`;
    }
    case 'LIMIT_RIGHT': {
      const rawTarget = val(0, 'a').replace(/(?:\^\{\+\}|\^\+|⁺)\s*$/, '').trim() || 'a';
      const safeTarget = rawTarget.includes('^') ? `{${rawTarget}}` : rawTarget;
      const expr = visualSlotToLatex(s[1]?.value ?? '');
      return expr ? `\\lim_{x \\to ${safeTarget}^{+}} ${expr}` : `\\lim_{x \\to ${safeTarget}^{+}}`;
    }
    case 'LIMIT_LEFT': {
      const rawTarget = val(0, 'a').replace(/(?:\^\{-\}|\^-|⁻)\s*$/, '').trim() || 'a';
      const safeTarget = rawTarget.includes('^') ? `{${rawTarget}}` : rawTarget;
      const expr = visualSlotToLatex(s[1]?.value ?? '');
      return expr ? `\\lim_{x \\to ${safeTarget}^{-}} ${expr}` : `\\lim_{x \\to ${safeTarget}^{-}}`;
    }
    case 'SUMMATION':
      return `\\sum_{${val(0, 'i=1')}}^{${val(1, 'n')}} ${val(2, 'i')}`;
    case 'LOG':
      return `\\log_{${val(0, '10')}}(${val(1, 'x')})`;
    case 'LOG_BASE':
      return `\\log_{${val(0, 'b')}}(${val(1, 'x')})`;
    case 'LN':
      return `\\ln(${val(0, 'x')})`;
    case 'ABS':
      return `|${val(0, 'x')}|`;
    case 'PARENS':
      return `(${val(0, 'x')})`;
    case 'PERMUTATION':
      return `{}^{${val(0, 'n')}}P_{${val(1, 'r')}}`;
    case 'COMBINATION':
      return `{}^{${val(0, 'n')}}C_{${val(1, 'r')}}`;
    case 'BINOMIAL':
      return `\\binom{${val(0, 'n')}}{${val(1, 'r')}}`;
    case 'FLOOR':
      return `\\lfloor ${val(0, 'x')} \\rfloor`;
    case 'CEIL':
      return `\\lceil ${val(0, 'x')} \\rceil`;
    case 'VECTOR':
      return `\\vec{${val(0, 'v')}}`;
    case 'SEGMENT':
      return `\\overline{${val(0, 'AB')}}`;
    case 'RAY':
      return `\\overrightarrow{${val(0, 'AB')}}`;
    case 'ANGLE_HAT':
      return `\\widehat{${val(0, 'ABC')}}`;
    case 'MEAN_BAR':
      return `\\bar{${val(0, 'x')}}`;
    case 'COND_PROB':
      return `P(${val(0, 'A')} \\mid ${val(1, 'B')})`;
  }
}
