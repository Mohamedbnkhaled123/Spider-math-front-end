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

/**
 * Converts a teacher-facing visual slot string back to valid LaTeX behind the scenes
 * while preserving any existing valid LaTeX commands (e.g. \pi, \sin(x)).
 */
export function visualSlotToLatex(rawSlot: string): string {
  const trimmed = (rawSlot || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿⁱ]+)/g, (_m, seq) => {
      const ascii = Array.from(seq as string)
        .map((ch) => REVERSE_SUPERSCRIPT_MAP[ch] ?? ch)
        .join('');
      return `^{${ascii}}`;
    })
    .replace(/([₀₁₂₃₄₅₆₇₈₉ₐₑᵢₖₘₙₓ]+)/g, (_m, seq) => {
      const ascii = Array.from(seq as string)
        .map((ch) => REVERSE_SUBSCRIPT_MAP[ch] ?? ch)
        .join('');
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
    case 'FRACTION':
      return `\\frac{${val(0, 'a')}}{${val(1, 'b')}}`;
    case 'SQRT':
      return `\\sqrt{${val(0, 'x')}}`;
    case 'NTH_ROOT':
      return `\\sqrt[${val(0, 'n')}]{${val(1, 'x')}}`;
    case 'POWER':
      return `${val(0, 'x')}^{${val(1, '2')}}`;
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
    case 'LIMIT':
      return `\\lim_{x \\to ${val(0, '0')}} ${val(1, 'f(x)')}`;
    case 'SUMMATION':
      return `\\sum_{${val(0, 'i=1')}}^{${val(1, 'n')}} ${val(2, 'i')}`;
    case 'LOG':
      return `\\log_{${val(0, '10')}}(${val(1, 'x')})`;
    case 'LN':
      return `\\ln(${val(0, 'x')})`;
    case 'ABS':
      return `|${val(0, 'x')}|`;
    case 'PARENS':
      return `(${val(0, 'x')})`;
  }
}
