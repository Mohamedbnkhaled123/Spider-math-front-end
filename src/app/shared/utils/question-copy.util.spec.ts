import {
  buildSpiderMathClipboardHtml,
  extractSpiderMathPayloadFromHtml,
  formatMathTextForExternalCopy,
  formatQuestionAndOptionsForExternalCopy,
  formatQuestionAndOptionsRawPayload,
  serializeSelectionRangeWithMathTokens,
  SPIDER_MATH_CLIPBOARD_ATTR
} from './question-copy.util';

describe('question-copy.util', () => {
  describe('formatMathTextForExternalCopy', () => {
    it('should convert inline and block math tokens to clean visual math without delimiters', () => {
      const input = 'أوجد قيمة $\\frac{3}{5} + x^{2} + \\sqrt{16} + \\frac{1}{2}$';
      const formatted = formatMathTextForExternalCopy(input);
      expect(formatted).toBe('أوجد قيمة (3/5) + x² + √16 + ½');
      expect(formatted).not.toContain('$');
      expect(formatted).not.toContain('\\frac');
    });

    it('should preserve TEXT tokens verbatim so escaped currency \\$50 is never stripped', () => {
      const input = 'السعر \\$50 فقط عند $x^{2} = 4$ والربح \\$100';
      const formatted = formatMathTextForExternalCopy(input);
      expect(formatted).toBe('السعر $50 فقط عند x² = 4 والربح $100');
    });

    it('should format multi-token BLOCK_MATH cleanly on its own line', () => {
      expect(formatMathTextForExternalCopy('احسب $$x^2$$ ثم')).toBe('احسب\nx²\nثم');
      expect(formatMathTextForExternalCopy('احسب\n$$x^2$$\nثم')).toBe('احسب\nx²\nثم');
      expect(formatMathTextForExternalCopy('$$\\frac{1}{2}$$')).toBe('½');
    });
  });

  describe('formatQuestionAndOptionsForExternalCopy', () => {
    it('should include question text and a:/b:/c:/d: options while excluding correct answer and metadata', () => {
      const question = {
        textAr: 'أوجد قيمة $\\frac{3}{5} + \\frac{1}{2}$',
        type: 'MCQ',
        options: ['a: $\\frac{11}{10}$', '$\\frac{4}{7}$', '$1$', '$2$'],
        correctOptionIndex: 0,
        explanationAr: 'الشرح السري',
        youtubeSolutionUrl: 'https://youtube.com/watch?v=123'
      };

      const plain = formatQuestionAndOptionsForExternalCopy(question);
      expect(plain).toBe('أوجد قيمة (3/5) + ½\na: (11/10)\nb: (4/7)\nc: 1\nd: 2');
      expect(plain).not.toContain('الشرح السري');
      expect(plain).not.toContain('youtube.com');
      expect(plain).not.toContain('Correct');
      expect(plain).not.toContain('الإجابة الصحيحة');

      const raw = formatQuestionAndOptionsRawPayload(question);
      expect(raw).toBe('أوجد قيمة $\\frac{3}{5} + \\frac{1}{2}$\na: $\\frac{11}{10}$\nb: $\\frac{4}{7}$\nc: $1$\nd: $2$');
      expect(raw).not.toContain('الشرح السري');
    });

    it('should exclude acceptedAnswers for INPUT_TEXT questions', () => {
      const plain = formatQuestionAndOptionsForExternalCopy({
        textAr: 'ما قيمة $\\sqrt{16}$؟',
        type: 'INPUT_TEXT',
        options: [],
        // @ts-expect-error extra fields ignored
        acceptedAnswers: ['4', 'اربعة']
      });
      expect(plain).toBe('ما قيمة √16؟');
      expect(plain).not.toContain('4');
    });
  });

  describe('buildSpiderMathClipboardHtml & extractSpiderMathPayloadFromHtml', () => {
    it('should round-trip raw LaTeX payload via data-spider-math attribute', () => {
      const plain = 'أوجد (3/5)\na: ½';
      const raw = 'أوجد $\\frac{3}{5}$\na: $\\frac{1}{2}$';
      const html = buildSpiderMathClipboardHtml(plain, raw);

      expect(html).toContain(SPIDER_MATH_CLIPBOARD_ATTR);
      expect(html).toContain('<br>');
      expect(extractSpiderMathPayloadFromHtml(html)).toBe(raw);
    });

    it('should return null when data-spider-math attribute is absent or malformed', () => {
      expect(extractSpiderMathPayloadFromHtml(null)).toBeNull();
      expect(extractSpiderMathPayloadFromHtml('')).toBeNull();
      expect(extractSpiderMathPayloadFromHtml('<div>hello</div>')).toBeNull();
      expect(extractSpiderMathPayloadFromHtml('\\frac{3}{5}')).toBeNull();
      expect(extractSpiderMathPayloadFromHtml('<div data-spider-math="%E0%A4%A">bad</div>')).toBeNull();
    });
  });

  describe('serializeSelectionRangeWithMathTokens', () => {
    let host: HTMLDivElement;

    beforeEach(() => {
      host = document.createElement('div');
      document.body.appendChild(host);
    });

    afterEach(() => {
      host.remove();
    });

    it('should return null for collapsed range and hasMathTokens: false for non-math selection', () => {
      host.innerHTML = '<span class="math-plain-text">نص عادي فقط</span>';
      const textNode = host.querySelector('.math-plain-text')!.firstChild!;

      const collapsed = document.createRange();
      collapsed.setStart(textNode, 0);
      collapsed.collapse(true);
      expect(serializeSelectionRangeWithMathTokens(collapsed)).toBeNull();

      const nonMathRange = document.createRange();
      nonMathRange.selectNodeContents(textNode);
      const nonMathResult = serializeSelectionRangeWithMathTokens(nonMathRange);
      expect(nonMathResult).toBeTruthy();
      expect(nonMathResult!.hasMathTokens).toBeFalse();
      expect(nonMathResult!.plainText).toBe('نص عادي فقط');
    });

    it('should expand partial selection inside .katex-html without MathML duplication', () => {
      host.innerHTML = `
        <span class="math-formula-host">
          <span class="math-plain-text">السعر $50 وقيمة </span>
          <span class="math-katex-token" data-raw-math="\\frac{3}{5}" data-math-type="INLINE_MATH">
            <span class="katex">
              <span class="katex-mathml"><math><annotation>\\frac{3}{5}</annotation></math></span>
              <span class="katex-html"><span>3</span><span>5</span></span>
            </span>
          </span>
        </span>
      `;

      const plainNode = host.querySelector('.math-plain-text')!.firstChild!;
      const innerKatexSpan = host.querySelector('.katex-html span')!.firstChild!;
      const range = document.createRange();
      range.setStart(plainNode, 0);
      range.setEnd(innerKatexSpan, 1);

      const res = serializeSelectionRangeWithMathTokens(range);
      expect(res).toBeTruthy();
      expect(res!.hasMathTokens).toBeTrue();
      expect(res!.plainText).toBe('السعر $50 وقيمة (3/5)');
      expect(res!.rawText).toBe('السعر \\$50 وقيمة $\\frac{3}{5}$');
      expect(res!.plainText).not.toContain('35\\frac');
    });

    it('should serialize cross-element card selections cleanly', () => {
      host.innerHTML = `
        <div class="card">
          <div class="text-xs">
            <span class="math-formula-host">
              <span class="math-plain-text">احسب </span>
              <span class="math-katex-token" data-raw-math="x^2" data-math-type="INLINE_MATH">
                <span class="katex-html">x2</span>
              </span>
            </span>
          </div>
          <div class="grid">
            <div class="p-2.5 flex items-center gap-2">
              <span>a:</span>
              <span class="math-formula-host">
                <span class="math-katex-token" data-raw-math="\\frac{1}{2}" data-math-type="INLINE_MATH">
                  <span class="katex-html">1/2</span>
                </span>
              </span>
            </div>
          </div>
        </div>
      `;

      const range = document.createRange();
      range.selectNodeContents(host.querySelector('.card')!);
      const res = serializeSelectionRangeWithMathTokens(range);

      expect(res).toBeTruthy();
      expect(res!.hasMathTokens).toBeTrue();
      expect(res!.plainText).toBe('احسب x²\na: ½');
      expect(res!.rawText).toBe('احسب $x^2$\na: $\\frac{1}{2}$');
    });

    it('should strip Unicode bidi control characters (RLO U+202E) in formatQuestionAndOptionsRawPayload', () => {
      const rawPayload = formatQuestionAndOptionsRawPayload({
        type: 'MCQ',
        textAr: 'Step 1: \u202EFind $x$\u202C',
        options: ['\u202E$1$', '\u200F$2$']
      });
      expect(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C\uFEFF]/.test(rawPayload)).toBeFalse();
      expect(rawPayload).toContain('Step 1: Find $x$');
      expect(rawPayload).toContain('$1$');
      expect(rawPayload).toContain('$2$');
    });
  });
});
