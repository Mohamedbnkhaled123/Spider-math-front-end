import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MathFormulaComponent } from './math-formula.component';
import { parseMathTokens, isPureLatex, getMathModeAtCursor, normalizeForKaTeX, resolveMathTextDirection } from './math-formula.models';
import { sanitizeLatexTextWrappers } from './math-formula-sanitizer.util';
import { extractSpiderMathPayloadFromHtml } from '../../utils/question-copy.util';

describe('MathFormulaComponent', () => {
  let component: MathFormulaComponent;
  let fixture: ComponentFixture<MathFormulaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MathFormulaComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(MathFormulaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  describe('parseMathTokens & models', () => {
    it('should handle empty or null string', () => {
      expect(parseMathTokens('')).toEqual([]);
      expect(parseMathTokens(null)).toEqual([]);
      expect(parseMathTokens(undefined)).toEqual([]);
    });

    it('should parse plain text without dollar signs', () => {
      const tokens = parseMathTokens('سؤال عادي بدون أي معادلات');
      expect(tokens.length).toBe(1);
      expect(tokens[0].type).toBe('TEXT');
      expect(tokens[0].raw).toBe('سؤال عادي بدون أي معادلات');
    });

    it('should parse inline math delimited by $', () => {
      const tokens = parseMathTokens('أوجد قيمة $x^2 + y^2 = r^2$');
      expect(tokens.length).toBe(2);
      expect(tokens[0].type).toBe('TEXT');
      expect(tokens[0].raw).toBe('أوجد قيمة ');
      expect(tokens[1].type).toBe('INLINE_MATH');
      expect(tokens[1].raw).toBe('x^2 + y^2 = r^2');
    });

    it('should parse block math delimited by $$', () => {
      const tokens = parseMathTokens('$$\\int_{0}^{1} x dx$$');
      expect(tokens.length).toBe(1);
      expect(tokens[0].type).toBe('BLOCK_MATH');
      expect(tokens[0].raw).toBe('\\int_{0}^{1} x dx');
    });

    it('should parse mixed Arabic text, inline math and block math', () => {
      const input = 'إذا كان $f(x) = x^2$ فإن $$f(2) = 4$$ نتيجة صحيحة';
      const tokens = parseMathTokens(input);
      expect(tokens.length).toBe(5);
      expect(tokens[0].type).toBe('TEXT');
      expect(tokens[1].type).toBe('INLINE_MATH');
      expect(tokens[1].raw).toBe('f(x) = x^2');
      expect(tokens[2].type).toBe('TEXT');
      expect(tokens[3].type).toBe('BLOCK_MATH');
      expect(tokens[3].raw).toBe('f(2) = 4');
      expect(tokens[4].type).toBe('TEXT');
    });

    it('should parse pure LaTeX without $ as INLINE_MATH', () => {
      expect(isPureLatex('\\frac{1}{2}')).toBeTrue();
      expect(isPureLatex('x')).toBeTrue();
      expect(isPureLatex('±')).toBeTrue();
      const tokens = parseMathTokens('\\frac{1}{2}');
      expect(tokens.length).toBe(1);
      expect(tokens[0].type).toBe('INLINE_MATH');
      expect(tokens[0].raw).toBe('\\frac{1}{2}');
    });

    it('should parse unwrapped LaTeX expressions in Arabic sentences without dollar signs', () => {
      const tokens = parseMathTokens('أوجد قيمة \\frac{1}{2} عندما x^2 = 4');
      expect(tokens.length).toBeGreaterThanOrEqual(3);
      const fracToken = tokens.find(t => t.raw === '\\frac{1}{2}');
      expect(fracToken).toBeTruthy();
      expect(fracToken?.type).toBe('INLINE_MATH');
    });

    it('should handle escaped dollars without breaking into false math tokens', () => {
      const input = 'السعر \\$50 فقط واشتراك المنصة \\$100';
      const tokens = parseMathTokens(input);
      expect(tokens.length).toBe(1);
      expect(tokens[0].type).toBe('TEXT');
      expect(tokens[0].raw).toBe('السعر $50 فقط واشتراك المنصة $100');
    });

    it('should accurately detect math mode at cursor with getMathModeAtCursor', () => {
      expect(getMathModeAtCursor('', 0)).toBe('NONE');
      expect(getMathModeAtCursor('أوجد $x', 7)).toBe('INLINE');
      expect(getMathModeAtCursor('أوجد $x$', 8)).toBe('NONE');
      expect(getMathModeAtCursor('$$  $$', 2)).toBe('BLOCK');
      expect(getMathModeAtCursor('$$\\int_{0}^{1} x$$ والآن $y', 27)).toBe('INLINE');
      expect(getMathModeAtCursor('السعر \\$50 ثم $x', 16)).toBe('INLINE');
    });
  });

  describe('Component Rendering', () => {
    it('should render plain text correctly', () => {
      fixture.componentRef.setInput('text', 'نص مسألة بسيط');
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const plainText = el.querySelector('.math-plain-text');
      expect(plainText).toBeTruthy();
      expect(plainText?.textContent?.trim()).toBe('نص مسألة بسيط');
    });

    it('should render KaTeX inline math with LTR bidirectional isolation', () => {
      fixture.componentRef.setInput('text', 'إذا كان $x = 5$');
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const katexToken = el.querySelector('.math-katex-token');
      expect(katexToken).toBeTruthy();

      const katexHtml = el.querySelector('.katex');
      expect(katexHtml).toBeTruthy();

      const mathWrap = el.querySelector('.math-katex-wrap');
      expect(mathWrap?.getAttribute('dir')).toBe('ltr');
    });

    it('should render block math with block styling', () => {
      fixture.componentRef.setInput('text', '$$\\sum_{i=1}^{n} i$$');
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const blockToken = el.querySelector('.math-katex-token--block');
      expect(blockToken).toBeTruthy();
    });

    it('should upgrade inline LaTeX array tables to horizontally scrollable block mode', () => {
      const tableText =
        'The table shows frequencies: $\\begin{array}{|c|c|c|}\\hline \\text{less than 30} & \\text{less than 35} & \\text{less than 40} \\\\\\hline 0 & 22 & 56 \\\\\\hline\\end{array}$';
      fixture.componentRef.setInput('text', tableText);
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const blockToken = el.querySelector('.math-katex-token--block') as HTMLElement | null;
      expect(blockToken).toBeTruthy();
      expect(getComputedStyle(blockToken!).overflowX).toBe('auto');
      expect(blockToken?.getAttribute('data-math-type')).toBe('INLINE_MATH');
    });

    it('should normalize visual math notations for KaTeX correctly', () => {
      expect(normalizeForKaTeX('(3/5)')).toBe('\\frac{3}{5}');
      expect(normalizeForKaTeX('½')).toBe('\\frac{1}{2}');
      expect(normalizeForKaTeX('3√8')).toBe('\\sqrt[3]{8}');
      expect(normalizeForKaTeX('√16')).toBe('\\sqrt{16}');
      expect(normalizeForKaTeX('x²')).toBe('x^2');
      expect(normalizeForKaTeX('△ABC')).toBe('\\triangle ABC');
      expect(normalizeForKaTeX('AB ⊥ CD')).toBe('AB \\perp CD');
      expect(normalizeForKaTeX('AB ∥ CD')).toBe('AB \\parallel CD');
    });

    it('should render visual math without raw LaTeX syntax or broken PUA boxes', () => {
      fixture.componentRef.setInput('text', '1س ≤ ≠ ≠');
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const html = el.innerHTML;
      expect(html).not.toContain('\uE020');
      expect(html).not.toContain('\\le');
      expect(html).not.toContain('\\neq');

      const katexHtml = el.querySelector('.katex');
      expect(katexHtml).toBeTruthy();
    });

    it('should parse and render unwrapped visual fractions inside Arabic sentences', () => {
      const tokens = parseMathTokens('أوجد قيمة (3/5) في أبسط صورة');
      expect(tokens.length).toBe(3);
      expect(tokens[1].type).toBe('INLINE_MATH');
      expect(tokens[1].raw).toBe('(3/5)');

      fixture.componentRef.setInput('text', 'أوجد قيمة (3/5) في أبسط صورة');
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const katexHtml = el.querySelector('.katex');
      expect(katexHtml).toBeTruthy();
    });

    it('should expose data-raw-math and data-math-type and copy cleanly without MathML duplication', () => {
      fixture.componentRef.setInput('text', 'أوجد قيمة $\\frac{3}{5} + x^{2}$');
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const hostEl = el.querySelector('.math-formula-host') as HTMLElement;
      const tokenEl = el.querySelector('.math-katex-token') as HTMLElement;
      expect(tokenEl.getAttribute('data-raw-math')).toBe('\\frac{3}{5} + x^{2}');
      expect(tokenEl.getAttribute('data-math-type')).toBe('INLINE_MATH');

      const mathmlEl = el.querySelector('.katex-mathml') as HTMLElement | null;
      if (mathmlEl) {
        const computed = getComputedStyle(mathmlEl);
        const userSelect = computed.userSelect || (computed as unknown as Record<string, string>)['webkitUserSelect'];
        expect(userSelect).toBe('none');
      }

      const range = document.createRange();
      range.selectNodeContents(hostEl);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);

      const clipboardStore: Record<string, string> = {};
      const copyEvent = new Event('copy', { bubbles: true, cancelable: true }) as unknown as ClipboardEvent & {
        clipboardData: { setData: (t: string, v: string) => void };
      };
      Object.defineProperty(copyEvent, 'clipboardData', {
        value: {
          setData: (type: string, value: string) => {
            clipboardStore[type] = value;
          }
        }
      });

      hostEl.dispatchEvent(copyEvent);
      expect(copyEvent.defaultPrevented).toBeTrue();
      expect(clipboardStore['text/plain']).toBe('أوجد قيمة (3/5) + x²');
      expect(clipboardStore['text/plain']).not.toContain('\\frac');
      expect(extractSpiderMathPayloadFromHtml(clipboardStore['text/html'])).toBe(
        'أوجد قيمة $\\frac{3}{5} + x^{2}$'
      );

      sel.removeAllRanges();
    });

    it('should not prevent default copy for pure plain text without math tokens', () => {
      fixture.componentRef.setInput('text', 'نص عادي بدون معادلات');
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const hostEl = el.querySelector('.math-formula-host') as HTMLElement;
      const plainEl = el.querySelector('.math-plain-text') as HTMLElement;

      const range = document.createRange();
      range.selectNodeContents(plainEl);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);

      const copyEvent = new Event('copy', { bubbles: true, cancelable: true });
      hostEl.dispatchEvent(copyEvent);
      expect(copyEvent.defaultPrevented).toBeFalse();

      sel.removeAllRanges();
    });

    it('should normalize and render all newly added math symbols without KaTeX errors or leaked commands', () => {
      expect(isPureLatex('∅')).toBeTrue();
      expect(isPureLatex('⊄')).toBeTrue();
      expect(isPureLatex('ℝ')).toBeTrue();
      expect(isPureLatex('x\u0304')).toBeTrue();
      expect(isPureLatex('′')).toBeTrue();
      expect(isPureLatex('″')).toBeTrue();
      expect(isPureLatex('<')).toBeTrue();
      expect(isPureLatex('>')).toBeTrue();
      expect(isPureLatex("f''(x)")).toBeTrue();
      expect(isPureLatex("f'(x)")).toBeTrue();

      expect(normalizeForKaTeX('∅')).toBe('\\emptyset');
      expect(normalizeForKaTeX('⊄')).toBe('\\not\\subset');
      expect(normalizeForKaTeX('ℝ')).toBe('\\mathbb{R}');
      expect(normalizeForKaTeX('P(A|B)')).toBe('P(A \\mid B)');
      expect(normalizeForKaTeX('⌊x⌋')).toBe('\\lfloor x \\rfloor');
      expect(normalizeForKaTeX('⌈x⌉')).toBe('\\lceil x \\rceil');
      expect(normalizeForKaTeX('45°30′15″')).toBe("45°30'15''");
      expect(normalizeForKaTeX('sin⁻¹(x)')).toBe('\\sin^{-1}(x)');
      expect(normalizeForKaTeX('x\u0304')).toBe('\\bar{x}');
      expect(normalizeForKaTeX('d²y/dx²')).toBe('\\frac{d^{2}y}{dx^{2}}');
      expect(normalizeForKaTeX('ⁿPᵣ')).toBe('{}^nP_r');
      expect(normalizeForKaTeX('a⁺')).toBe('a^+');
      expect(normalizeForKaTeX('a⁻')).toBe('a^-');

      const mixedSentence =
        'إذا كان x < 5 و A ⊄ B و ∅ ⊆ ℝ فإن \\binom{5}{2} و {}^{5}P_{2} و \\log_{2}(8) و \\lfloor x \\rfloor و \\overrightarrow{AB} و \\widehat{ABC} و \\lim_{x \\to 2^{+}} f(x) و P(A \\mid B) و x\u0304 و sin⁻¹(0.5)';
      fixture.componentRef.setInput('text', mixedSentence);
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(12);
      expect(el.querySelectorAll('.katex-error').length).toBe(0);
      expect(el.innerHTML).not.toContain('\uE020');

      // Inspect visible rendered text (excluding hidden MathML <annotation> tags)
      const visibleClone = el.cloneNode(true) as HTMLElement;
      visibleClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      const visibleText = visibleClone.textContent || '';
      expect(visibleText).toContain('⊄');
      expect(visibleText).not.toContain('≠⊂');
      expect(visibleText).not.toContain('\\binom');
      expect(visibleText).not.toContain('\\overrightarrow');
      expect(visibleText).not.toContain('\\widehat');
      expect(visibleText).not.toContain('\\lfloor');
      expect(visibleText).not.toContain('\\mid');

      // Cohesive LTR tokenization prevents Arabic RTL reordering of sin⁻¹(0.5) = 30°, f''(x), and 45°30′15″
      const cohesiveTokens = parseMathTokens("إذا كان sin⁻¹(0.5) = 30° و f''(x) و الزاوية 45°30′15″");
      expect(cohesiveTokens.some((t) => t.type === 'INLINE_MATH' && t.raw === 'sin⁻¹(0.5) = 30°')).toBeTrue();
      expect(cohesiveTokens.some((t) => t.type === 'INLINE_MATH' && t.raw === "f''(x)")).toBeTrue();
      expect(cohesiveTokens.some((t) => t.type === 'INLINE_MATH' && t.raw === '45°30′15″')).toBeTrue();
    });

    it('should resolve dir="rtl" for Arabic questions starting with Latin/LaTeX math and dir="ltr" for English', () => {
      const arabicLeadingMath = '$ABCD$ مستطيل فيه $\\angle M = 30^\\circ$ أوجد $\\angle K$';
      const englishMath = 'Find $x$ if $2x - 5 = 9$';

      expect(resolveMathTextDirection(arabicLeadingMath, 'auto')).toBe('rtl');
      expect(resolveMathTextDirection(englishMath, 'auto')).toBe('ltr');
      expect(resolveMathTextDirection(arabicLeadingMath, 'ltr')).toBe('ltr');
      expect(resolveMathTextDirection(englishMath, 'rtl')).toBe('rtl');

      fixture.componentRef.setInput('text', arabicLeadingMath);
      fixture.detectChanges();
      const hostEl = fixture.nativeElement.querySelector('.math-formula-host') as HTMLElement;
      expect(hostEl.getAttribute('dir')).toBe('rtl');
      fixture.nativeElement.querySelectorAll('.math-katex-wrap').forEach((wrap: Element) => {
        expect(wrap.getAttribute('dir')).toBe('ltr');
      });

      fixture.componentRef.setInput('text', englishMath);
      fixture.detectChanges();
      expect(hostEl.getAttribute('dir')).toBe('ltr');
    });

    it('should parse and render unwrapped LaTeX set braces without leaking backslashes', () => {
      const optionText = '\\{5, -2, -1\\} ، ليست دالة';
      const tokens = parseMathTokens(optionText);
      expect(tokens[0]).toEqual({ type: 'INLINE_MATH', raw: '\\{5, -2, -1\\}' });
      expect(tokens[1]).toEqual({ type: 'TEXT', raw: ' ، ليست دالة' });

      const strayTokens = parseMathTokens('مجموعة غير مغلقة \\{5, 3');
      expect(strayTokens[0].raw).not.toContain('\\');
      expect(strayTokens[0].raw).toContain('{5, 3');

      fixture.componentRef.setInput('text', optionText);
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const wrap = el.querySelector('.math-katex-wrap');
      expect(wrap?.getAttribute('dir')).toBe('ltr');
      expect(el.querySelectorAll('.katex').length).toBe(1);
      expect(el.querySelectorAll('.katex-error').length).toBe(0);

      const visibleClone = el.cloneNode(true) as HTMLElement;
      visibleClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      const visibleText = visibleClone.textContent || '';
      expect(visibleText).not.toContain('\\');
      expect(visibleText).toContain('{');
      expect(visibleText).toContain('}');
      expect(visibleText).toContain('ليست دالة');
    });

    it('should eliminate literal \\n inside math formulas and repeated $dots\\dots\\$ blank spam without harming \\neq', () => {
      const brokenModelAnswer = 'صورة معادلة الخط المستقيم هي $y = mx + c.\\n$ الميل $m = 3$ وحيث $x \\neq 0$';
      fixture.componentRef.setInput('text', brokenModelAnswer);
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelectorAll('.katex-error').length).toBe(0);
      const clone1 = el.cloneNode(true) as HTMLElement;
      clone1.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      expect(clone1.textContent || '').not.toContain('\\n');
      expect(clone1.textContent || '').toContain('≠');

      const brokenDotsQuestion =
        'معادلة المستقيم الذي ميله $3$ ويقطع من محور الصادات جزءاً سالباً طوله $4$ هي $dots\\dots\\dots\\dots\\$';
      fixture.componentRef.setInput('text', brokenDotsQuestion);
      fixture.detectChanges();

      expect(el.querySelectorAll('.katex-error').length).toBe(0);
      const clone2 = el.cloneNode(true) as HTMLElement;
      clone2.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      const text2 = clone2.textContent || '';
      expect(text2).not.toContain('$');
      expect(text2).not.toContain('dots');
      expect(text2).not.toContain('\\');
      expect(text2).toContain('......');
    });

    it('should coalesce split multi-term Arabic radical expressions into ONE LTR math block to prevent RTL mirroring', () => {
      const variants = [
        'أبسط صورة للمقدار √50 + √18 - √8 هي:',
        'أبسط صورة للمقدار $\\sqrt{50}$ + $\\sqrt{18}$ - $\\sqrt{8}$ هي:',
        'أبسط صورة للمقدار \\sqrt{50} + \\sqrt{18} - \\sqrt{8} هي:'
      ];

      for (const variant of variants) {
        const tokens = parseMathTokens(variant);
        const mathTokens = tokens.filter((t) => t.type === 'INLINE_MATH');
        expect(mathTokens.length).toBe(1);
        expect(mathTokens[0].raw).toMatch(/(?:√|\\sqrt\{?)50\}?\s*\+\s*(?:√|\\sqrt\{?)18\}?\s*-\s*(?:√|\\sqrt\{?)8\}?/);

        fixture.componentRef.setInput('text', variant);
        fixture.detectChanges();
        const el: HTMLElement = fixture.nativeElement;
        const wraps = el.querySelectorAll('.math-katex-wrap');
        expect(wraps.length).toBe(1);
        expect(wraps[0].getAttribute('dir')).toBe('ltr');
      }
    });

    it('should keep English prose spaces intact when unwrapped LaTeX is embedded instead of turning the whole sentence into italic KaTeX', () => {
      const sentence = 'Central angle of a sector with area \\frac{1}{2} of the circle is ....';
      expect(isPureLatex(sentence)).toBeFalse();
      expect(isPureLatex('\\frac{1}{2} of the circle is shaded')).toBeFalse();
      expect(isPureLatex('Find the value of x if x^2 = 9')).toBeFalse();

      // Genuine pure math expressions must still be classified as pure LaTeX
      expect(isPureLatex('\\frac{1}{2}')).toBeTrue();
      expect(isPureLatex('x^2 + 5x - 6 = 0')).toBeTrue();
      expect(isPureLatex('sin^2(x) + cos^2(x) = 1')).toBeTrue();
      expect(isPureLatex('△ABC ≅ △DEF')).toBeTrue();
      expect(isPureLatex('AB ⊥ CD')).toBeTrue();

      const tokens = parseMathTokens(sentence);
      expect(tokens.length).toBe(3);
      expect(tokens[0]).toEqual({ type: 'TEXT', raw: 'Central angle of a sector with area ' });
      expect(tokens[1]).toEqual({ type: 'INLINE_MATH', raw: '\\frac{1}{2}' });
      expect(tokens[2]).toEqual({ type: 'TEXT', raw: ' of the circle is ....' });

      fixture.componentRef.setInput('text', sentence);
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelectorAll('.katex').length).toBe(1);
      const plainTexts = Array.from(el.querySelectorAll('.math-plain-text')).map((n) => n.textContent);
      expect(plainTexts).toEqual(['Central angle of a sector with area ', ' of the circle is ....']);
    });

    it('should preserve literal set curly braces inside math mode without harming structural LaTeX braces', () => {
      expect(normalizeForKaTeX('A = {1, 2, 3}')).toBe('A = \\{1, 2, 3\\}');
      expect(normalizeForKaTeX('x \\in {1, 2}')).toBe('x \\in \\{1, 2\\}');
      expect(normalizeForKaTeX('\\mathbb{R} \\setminus {0}')).toBe('\\mathbb{R} \\setminus \\{0\\}');
      expect(normalizeForKaTeX('{\\frac{1}{2}, -3}')).toBe('\\{\\frac{1}{2}, -3\\}');
      expect(normalizeForKaTeX('{}^{5}P_{2}')).toBe('{}^{5}P_{2}');

      fixture.componentRef.setInput('text', 'إذا كانت مجموعة الحل = $A = {1, 2, 3}$');
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelectorAll('.katex-error').length).toBe(0);
      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      const visibleText = clone.textContent || '';
      expect(visibleText).toContain('{');
      expect(visibleText).toContain('}');
      expect(visibleText).toContain('1,2,3');
    });

    it('should unwrap already-saved $...$ English prose sentences and short starter words while keeping structural LaTeX braces intact', () => {
      // Previously saved DB question wrapped in $...$ must unwrap into normal spaced prose + inline KaTeX
      const wrappedSentence = '$Central angle of a sector with area \\frac{1}{2} of the circle is ....$';
      const tokens = parseMathTokens(wrappedSentence);
      expect(tokens.length).toBe(3);
      expect(tokens[0]).toEqual({ type: 'TEXT', raw: 'Central angle of a sector with area ' });
      expect(tokens[1]).toEqual({ type: 'INLINE_MATH', raw: '\\frac{1}{2}' });
      expect(tokens[2]).toEqual({ type: 'TEXT', raw: ' of the circle is ....' });

      // Short English starter words must not be misclassified as pure KaTeX
      expect(isPureLatex('If x = 2')).toBeFalse();
      expect(isPureLatex('Let x = 5')).toBeFalse();
      expect(isPureLatex('For x > 0')).toBeFalse();
      expect(isPureLatex('In △ABC, m(∠A) = 90°')).toBeFalse();

      // Genuine LaTeX environments and \text{...} inside $...$ remain math mode
      expect(parseMathTokens('$\\text{Central angle} = 90^\\circ$')[0].type).toBe('INLINE_MATH');
      expect(parseMathTokens('$\\begin{array}{lrcc} 1 & 2 & 3 & 4 \\end{array}$')[0].type).toBe('INLINE_MATH');

      // Structural script bases and extended KaTeX commands must never get escaped as set braces
      expect(normalizeForKaTeX('{x + 1}^{2}')).toBe('{x + 1}^{2}');
      expect(normalizeForKaTeX('{\\frac{1}{2}}^{3}')).toBe('{\\frac{1}{2}}^{3}');
      expect(normalizeForKaTeX('{2}^{n}')).toBe('{2}^{n}');
      expect(normalizeForKaTeX('{1, 2}^{2}')).toBe('\\{1, 2\\}^{2}');
      expect(normalizeForKaTeX('a \\equiv b \\pmod{5}')).toBe('a \\equiv b \\pmod{5}');
      expect(normalizeForKaTeX('\\mbox{cm}')).toBe('\\mbox{cm}');
      expect(normalizeForKaTeX('\\boldsymbol{x}')).toBe('\\boldsymbol{x}');
      expect(normalizeForKaTeX('\\fbox{42}')).toBe('\\fbox{42}');
      expect(normalizeForKaTeX('\\raisebox{2pt}{x}')).toBe('\\raisebox{2pt}{x}');
      expect(normalizeForKaTeX('\\begin{array}[t]{|c|c|} 1 & 2 \\end{array}')).toBe('\\begin{array}[t]{|c|c|} 1 & 2 \\end{array}');
      expect(normalizeForKaTeX('\\begin{alignedat}{2} x &= 1 \\end{alignedat}')).toBe('\\begin{alignedat}{2} x &= 1 \\end{alignedat}');
    });

    it('should never leak raw $, \\text{...}, text{...}, or broken braces on malformed AI questions', () => {
      const malformedSamples = [
        'طول الضلع $5 \\text{ سم}$ والارتفاع $8 \\text{ م}$',
        'أوجد قيمة $x + 5 = 10 إذا علمت أن $y = 3$',
        'طول القوس = 5 text{ سم} والزاوية = \\$30^\\circ\\$',
        'المجال $\\text{حيث $x > 0$}$ والمدى $\u0009ext{حقيقي}$',
        '1. في المثلث $ABC القائم\n2. الوتر $AC = 10$ سم',
        'قيمة $x + 5\\$ وامتداد \\text{سم'
      ];

      for (const sample of malformedSamples) {
        fixture.componentRef.setInput('text', sample);
        fixture.detectChanges();

        const el: HTMLElement = fixture.nativeElement;
        const visibleClone = el.cloneNode(true) as HTMLElement;
        visibleClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
        const visibleText = visibleClone.textContent || '';

        expect(visibleText).not.toContain('$');
        expect(visibleText).not.toContain('\\text');
        expect(visibleText).not.toContain('text{');
        expect(visibleText).not.toContain('ext{');
      }
    });

    it('should strip Unicode bidi override chars (RLO U+202E) and isolate LTR multiline English steps inside a dir="rtl" ancestor', () => {
      const rtlWrapper = document.createElement('div');
      rtlWrapper.setAttribute('dir', 'rtl');
      rtlWrapper.style.width = '360px';
      rtlWrapper.style.fontFamily = 'sans-serif';
      rtlWrapper.style.fontSize = '12px';
      document.body.appendChild(rtlWrapper);

      try {
        rtlWrapper.appendChild(fixture.nativeElement);

        // Exact Screenshot 1 Q1 solution with mid-word RLO (`a\u202End`) and RLO/PDF around `Therefore,`
        const q1Solution =
          'Step 1: Two real roots have opposite signs if and only if their product is strictly negative: $\\frac{c}{a} < 0$.\n' +
          'Step 2: Substitute $a = 3$ a\u202End $c = a - 4$: $\\frac{a-4}{3} < 0 \\Rightarrow a - 4 < 0 \\Rightarrow a < 4$.\n' +
          'Step 3: \u202ETherefore,\u202C $a \\in (-\\infty, 4)$.';

        fixture.componentRef.setInput('text', q1Solution);
        fixture.componentRef.setInput('block', true);
        fixture.detectChanges();

        const el: HTMLElement = fixture.nativeElement;
        const lines = Array.from(el.querySelectorAll('.math-formula-line')) as HTMLElement[];
        expect(lines.length).toBe(3);

        for (const line of lines) {
          expect(line.getAttribute('dir')).toBe('ltr');
          const style = getComputedStyle(line);
          expect(style.direction).toBe('ltr');
          expect(style.textAlign).toBe('left');
        }

        const visibleClone = el.cloneNode(true) as HTMLElement;
        visibleClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
        const visibleText = visibleClone.textContent || '';
        expect(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C\uFEFF]/.test(visibleText)).toBeFalse();
        expect(visibleText).toContain('Step 2: Substitute ');
        expect(visibleText).toContain(' and ');
        expect(visibleText).toContain('Step 3: Therefore, ');

        // Pixel geometry proof on Step 3: "Step 3: Therefore, " sits strictly LEFT of the KaTeX formula
        const step3Plain = lines[2].querySelector('.math-plain-text') as HTMLElement;
        const step3Math = lines[2].querySelector('.math-katex-token') as HTMLElement;
        expect(step3Plain).toBeTruthy();
        expect(step3Math).toBeTruthy();
        expect(step3Plain.getBoundingClientRect().left).toBeLessThan(
          step3Math.getBoundingClientRect().left
        );
      } finally {
        rtlWrapper.remove();
      }
    });

    it('should heal Screenshot 2 RLO Step 2 and Screenshot 1 Q2 multiline inline $...$ formula with zero raw $', () => {
      const q2Stem =
        'Find the value of: $(1 + i)(1 + i^2)(1 + i^3)(1 + i^4)\n\\dots (1 + i^{99})(1 + i^{100})$ =......';
      fixture.componentRef.setInput('text', q2Stem);
      fixture.componentRef.setInput('block', true);
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelectorAll('.katex').length).toBe(1);
      expect(el.querySelectorAll('.katex-error').length).toBe(0);
      const stemClone = el.cloneNode(true) as HTMLElement;
      stemClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      expect(stemClone.textContent || '').not.toContain('$');

      const q2Solution =
        'Step 1: Evaluate the second factor: since $i^2 = -1$, we have $1 + i^2 = 1 - 1 = 0$.\n' +
        '\u202EStep 2: Since one factor in the product equals 0, the entire product equals 0.';
      fixture.componentRef.setInput('text', q2Solution);
      fixture.detectChanges();

      const solLines = Array.from(el.querySelectorAll('.math-formula-line')) as HTMLElement[];
      expect(solLines.length).toBe(2);
      expect(solLines[1].getAttribute('dir')).toBe('ltr');
      expect(solLines[1].textContent || '').toBe(
        'Step 2: Since one factor in the product equals 0, the entire product equals 0.'
      );
      expect(solLines[1].textContent || '').not.toContain('\u202E');
    });

    it('should assign per-line RTL/LTR direction on mixed Arabic and English multiline solutions', () => {
      const mixedSolution =
        'الحل النموذجي:\n' +
        'Step 1: Substitute $a = 3$ and $c = a - 4$.\n' +
        'وبالتالي قيمة $a < 4$.';

      fixture.componentRef.setInput('text', mixedSolution);
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const lines = Array.from(el.querySelectorAll('.math-formula-line')) as HTMLElement[];
      expect(lines.length).toBe(3);
      expect(lines[0].getAttribute('dir')).toBe('rtl');
      expect(lines[1].getAttribute('dir')).toBe('ltr');
      expect(lines[2].getAttribute('dir')).toBe('rtl');
    });

    it('should preserve surrounding $...$ when repeated \\dots precedes closing $, refuse to steal next-line opening $, and align pure-math lines with Arabic RTL paragraph', () => {
      // 1. Repeated \dots before closing $ must NOT consume the surrounding formula's closing $
      const q2DotsInsideMath =
        'Find the value of: $(1 + i)(1 + i^2)(1 + i^3) \\dots (1 + i^{100}) = \\dots \\dots$';
      const tokens1 = parseMathTokens(q2DotsInsideMath);
      expect(tokens1.filter((t) => t.type === 'INLINE_MATH').length).toBe(1);
      expect(tokens1.find((t) => t.type === 'INLINE_MATH')?.raw).toContain('(1 + i)(1 + i^2)');

      // Adjacent formula after = \dots \dots$ must remain completely intact
      const twoFormulas = parseMathTokens('Find $x + 1 = \\dots \\dots$ and $y = 2$');
      expect(twoFormulas.filter((t) => t.type === 'INLINE_MATH').length).toBe(2);
      expect(twoFormulas[twoFormulas.length - 1]).toEqual({ type: 'INLINE_MATH', raw: 'y = 2' });

      // 2. Unclosed $ on line 1 must NOT steal opening $ from valid $b = 4$ on line 2
      const unclosedBeforePair = parseMathTokens('$a = 3\n$b = 4$');
      expect(unclosedBeforePair.some((t) => t.type === 'TEXT' && t.raw.includes('\n'))).toBeTrue();
      expect(unclosedBeforePair.some((t) => t.type === 'INLINE_MATH' && t.raw === 'b = 4')).toBeTrue();

      // 3. Pure-math line inside an Arabic multiline solution inherits RTL paragraph alignment while KaTeX stays LTR
      const arabicWithPureMathLine = 'الخطوة الأولى:\n$x^2 - 4 = 0$\nإذن $x = 2$.';
      fixture.componentRef.setInput('text', arabicWithPureMathLine);
      fixture.componentRef.setInput('block', true);
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      expect(el.classList.contains('math-formula-block-host')).toBeTrue();
      expect(getComputedStyle(el).display).toBe('block');

      const lines = Array.from(el.querySelectorAll('.math-formula-line')) as HTMLElement[];
      expect(lines.length).toBe(3);
      expect(lines[0].getAttribute('dir')).toBe('rtl');
      expect(lines[1].getAttribute('dir')).toBe('rtl');
      expect(lines[2].getAttribute('dir')).toBe('rtl');
      expect(lines[1].querySelector('.math-katex-wrap')?.getAttribute('dir')).toBe('ltr');
    });

    it('should keep pure-English single-line and multiline-with-pure-math rendering strictly LTR when invisible ALM (U+061C) or bidi controls are present', () => {
      const singleLineEnglishWithAlm = 'Find \u061Cthe value of $2x - 5 = 9$\u061C';
      const multilineEnglishWithAlmAndPureMath =
        'Step 1: \u061CSolve the quadratic equation:\n' +
        '$x^2 - 4 = 0$\n' +
        'Step 2: \u202ETherefore,\u202C $x = \\pm 2$.\u061C';

      // Unit-level checks on resolveMathTextDirection & isPureLatex
      expect(resolveMathTextDirection(singleLineEnglishWithAlm, 'auto')).toBe('ltr');
      expect(resolveMathTextDirection(multilineEnglishWithAlmAndPureMath, 'auto')).toBe('ltr');
      expect(resolveMathTextDirection('\u061C', 'auto')).toBe('ltr');
      expect(resolveMathTextDirection('\u061C\u202E\u200F\uFEFF', 'auto')).toBe('ltr');
      expect(resolveMathTextDirection(null, 'auto')).toBe('ltr');
      expect(resolveMathTextDirection(undefined, 'auto')).toBe('ltr');
      expect(resolveMathTextDirection('\u061Cأوجد قيمة $x$', 'auto')).toBe('rtl');
      expect(resolveMathTextDirection('$ABCD$ مستطيل\u061C', 'auto')).toBe('rtl');
      expect(resolveMathTextDirection(singleLineEnglishWithAlm, 'rtl')).toBe('rtl');
      expect(resolveMathTextDirection('\u061Cأوجد قيمة $x$', 'ltr')).toBe('ltr');
      expect(isPureLatex('x^2 + 1\u061C')).toBeTrue();
      expect(isPureLatex('\u061C\\frac{1}{2}')).toBeTrue();

      const rtlWrapper = document.createElement('div');
      rtlWrapper.setAttribute('dir', 'rtl');
      rtlWrapper.style.width = '360px';
      rtlWrapper.style.fontFamily = 'sans-serif';
      rtlWrapper.style.fontSize = '12px';
      document.body.appendChild(rtlWrapper);

      try {
        rtlWrapper.appendChild(fixture.nativeElement);
        const el: HTMLElement = fixture.nativeElement;

        // 1. Single-line inline English with U+061C inside a dir="rtl" ancestor
        fixture.componentRef.setInput('block', false);
        fixture.componentRef.setInput('text', singleLineEnglishWithAlm);
        fixture.detectChanges();

        expect(component.resolvedDir()).toBe('ltr');
        const hostEl = el.querySelector('.math-formula-host') as HTMLElement;
        expect(hostEl.getAttribute('dir')).toBe('ltr');
        expect(getComputedStyle(hostEl).direction).toBe('ltr');
        expect(el.querySelectorAll('.katex-error').length).toBe(0);

        const singleClone = el.cloneNode(true) as HTMLElement;
        singleClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
        expect(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C\uFEFF]/.test(singleClone.textContent || '')).toBeFalse();

        const singlePlain = el.querySelector('.math-plain-text') as HTMLElement;
        const singleMath = el.querySelector('.math-katex-token') as HTMLElement;
        expect(singlePlain.getBoundingClientRect().left).toBeLessThan(
          singleMath.getBoundingClientRect().left
        );

        // 2. Single-line block English with U+061C inside a dir="rtl" ancestor
        fixture.componentRef.setInput('block', true);
        fixture.detectChanges();

        expect(component.resolvedDir()).toBe('ltr');
        expect(hostEl.getAttribute('dir')).toBe('ltr');
        const singleBlockLines = Array.from(el.querySelectorAll('.math-formula-line')) as HTMLElement[];
        expect(singleBlockLines.length).toBe(1);
        expect(singleBlockLines[0].getAttribute('dir')).toBe('ltr');
        expect(getComputedStyle(singleBlockLines[0]).direction).toBe('ltr');
        expect(getComputedStyle(singleBlockLines[0]).textAlign).toBe('left');

        // 3. Multiline English with U+061C + pure-math line (fallbackDir regression)
        fixture.componentRef.setInput('text', multilineEnglishWithAlmAndPureMath);
        fixture.componentRef.setInput('block', true);
        fixture.detectChanges();

        expect(component.resolvedDir()).toBe('ltr');
        expect(hostEl.getAttribute('dir')).toBe('ltr');
        expect(el.querySelectorAll('.katex-error').length).toBe(0);

        const multiLines = Array.from(el.querySelectorAll('.math-formula-line')) as HTMLElement[];
        expect(multiLines.length).toBe(3);
        for (const line of multiLines) {
          expect(line.getAttribute('dir')).toBe('ltr');
          const cs = getComputedStyle(line);
          expect(cs.direction).toBe('ltr');
          expect(cs.textAlign).toBe('left');
        }

        // Pure-math middle line must sit on the LEFT half of the 360px RTL container, not right-aligned
        const pureMathLineRect = multiLines[1].getBoundingClientRect();
        const pureMathToken = multiLines[1].querySelector('.math-katex-token') as HTMLElement;
        expect(pureMathToken).toBeTruthy();
        expect(pureMathToken.getBoundingClientRect().left).toBeLessThan(
          pureMathLineRect.left + pureMathLineRect.width / 2
        );

        const multiClone = el.cloneNode(true) as HTMLElement;
        multiClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
        expect(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C\uFEFF]/.test(multiClone.textContent || '')).toBeFalse();
      } finally {
        rtlWrapper.remove();
      }
    });

    it('should exhaustively strip all 13 Unicode bidi controls across helpers and preserve LTR for plain English, display $$...$$, numbered, and blank lines with U+061C', () => {
      const allBidiControls = [
        '\u202A', '\u202B', '\u202C', '\u202D', '\u202E',
        '\u2066', '\u2067', '\u2068', '\u2069',
        '\u200E', '\u200F', '\u061C', '\uFEFF'
      ];

      for (const ch of allBidiControls) {
        expect(resolveMathTextDirection(`Find ${ch}the value`, 'auto')).toBe('ltr');
        expect(resolveMathTextDirection(ch, 'auto')).toBe('ltr');
        expect(isPureLatex(`${ch}x^2 + 1${ch}`)).toBeTrue();
        expect(normalizeForKaTeX(`${ch}x^2 + 1${ch}`)).toBe('x^2 + 1');
        expect(sanitizeLatexTextWrappers(`$5 \\text{${ch}cm}$`)).toBe('$5 \\text{cm}$');
      }

      const rtlWrapper = document.createElement('div');
      rtlWrapper.setAttribute('dir', 'rtl');
      rtlWrapper.style.width = '360px';
      rtlWrapper.style.fontFamily = 'sans-serif';
      rtlWrapper.style.fontSize = '12px';
      document.body.appendChild(rtlWrapper);

      try {
        rtlWrapper.appendChild(fixture.nativeElement);
        const el: HTMLElement = fixture.nativeElement;

        // 1. Single-line pure plain English (no math tokens) with U+061C
        fixture.componentRef.setInput('block', false);
        fixture.componentRef.setInput('text', 'Therefore, the answer is 0.\u061C');
        fixture.detectChanges();

        expect(component.resolvedDir()).toBe('ltr');
        const hostEl = el.querySelector('.math-formula-host') as HTMLElement;
        expect(hostEl.getAttribute('dir')).toBe('ltr');
        expect(getComputedStyle(hostEl).direction).toBe('ltr');
        expect(hostEl.textContent).toBe('Therefore, the answer is 0.');

        // 2. Multiline English with U+061C + display $$...$$ + numbered punctuation line + empty blank line
        const complexMultiline =
          'Solve \u061Cthe equation:\n' +
          '$$x^2 - 4 = 0$$\n' +
          '\n' +
          '1) $x = 2$\n' +
          '2) $x = -2$';
        fixture.componentRef.setInput('block', true);
        fixture.componentRef.setInput('text', complexMultiline);
        fixture.detectChanges();

        expect(component.resolvedDir()).toBe('ltr');
        expect(el.querySelectorAll('.katex-error').length).toBe(0);

        const lines = Array.from(el.querySelectorAll('.math-formula-line')) as HTMLElement[];
        expect(lines.length).toBe(5);
        for (const line of lines) {
          expect(line.getAttribute('dir')).toBe('ltr');
          const cs = getComputedStyle(line);
          expect(cs.direction).toBe('ltr');
          expect(cs.textAlign).toBe('left');
        }
        expect(lines[1].querySelector('.math-katex-token--block')).toBeTruthy();
        expect(lines[2].classList.contains('math-formula-line--empty')).toBeTrue();

        // Numbered line "1) $x = 2$" must flow LTR on the left half (1) strictly left of $x = 2$)
        const line3Plain = lines[3].querySelector('.math-plain-text') as HTMLElement;
        const line3Math = lines[3].querySelector('.math-katex-token') as HTMLElement;
        const line3Rect = lines[3].getBoundingClientRect();
        expect(line3Plain.getBoundingClientRect().left).toBeLessThan(
          line3Math.getBoundingClientRect().left
        );
        expect(line3Math.getBoundingClientRect().left).toBeLessThan(
          line3Rect.left + line3Rect.width / 2
        );

        // 3. Genuine Arabic multiline with U+061C + pure-math line must STILL resolve RTL
        fixture.componentRef.setInput('text', 'الخطوة الأولى:\u061C\n$x^2 - 4 = 0$\nإذن $x = 2$.');
        fixture.detectChanges();

        expect(component.resolvedDir()).toBe('rtl');
        const arLines = Array.from(el.querySelectorAll('.math-formula-line')) as HTMLElement[];
        expect(arLines.length).toBe(3);
        expect(arLines.every((l) => l.getAttribute('dir') === 'rtl')).toBeTrue();
        expect(arLines[1].querySelector('.math-katex-wrap')?.getAttribute('dir')).toBe('ltr');
      } finally {
        rtlWrapper.remove();
      }
    });

    it('should LTR-isolate unwrapped negative numbers (-28), sets of ordered pairs, and polynomials inside Arabic RTL questions', () => {
      const el: HTMLElement = fixture.nativeElement;

      // 1. Spaced and attached negative numbers in Arabic prose ("العدد - 28" / "العدد -28")
      fixture.componentRef.setInput(
        'text',
        'مجموعات الأعداد التي ينتمي إليها العدد - 28 هي مجموعة الأعداد:'
      );
      fixture.detectChanges();

      expect(component.resolvedDir()).toBe('rtl');
      expect(el.querySelectorAll('.katex-error').length).toBe(0);
      const negWrap = el.querySelector('.math-katex-wrap') as HTMLElement;
      expect(negWrap).toBeTruthy();
      expect(negWrap.getAttribute('dir')).toBe('ltr');
      const negClone = negWrap.cloneNode(true) as HTMLElement;
      negClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      expect((negClone.textContent || '').replace(/\u2212/g, '-').trim()).toBe('-28');

      // 2. Unwrapped set of ordered pairs inside Arabic question (1-07 relation/function)
      fixture.componentRef.setInput(
        'text',
        'أوجد مدى العلاقة {(-1, 5), (-1, 3), (-2, 3)} ، ثم حدد ما إذا كانت هذه العلاقة دالة أم لا:'
      );
      fixture.detectChanges();

      expect(el.querySelectorAll('.katex-error').length).toBe(0);
      const setWraps = Array.from(el.querySelectorAll('.math-katex-wrap')) as HTMLElement[];
      expect(setWraps.length).toBe(1);
      expect(setWraps[0].getAttribute('dir')).toBe('ltr');
      const setClone = setWraps[0].cloneNode(true) as HTMLElement;
      setClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      const renderedSet = (setClone.textContent || '').replace(/\u2212/g, '-').replace(/\s+/g, '');
      expect(renderedSet).toBe('{(-1,5),(-1,3),(-2,3)}');

      // 3. Unwrapped multi-term polynomial inside Arabic question ("2x^2 - 5x^3 + 7x^4 - 9")
      fixture.componentRef.setInput('text', 'ما درجة كثيرة الحدود 2x^2 - 5x^3 + 7x^4 - 9؟');
      fixture.detectChanges();

      expect(el.querySelectorAll('.katex-error').length).toBe(0);
      const polyWraps = Array.from(el.querySelectorAll('.math-katex-wrap')) as HTMLElement[];
      expect(polyWraps.length).toBe(1);
      expect(polyWraps[0].getAttribute('dir')).toBe('ltr');

      // 4. Double-escaped set brace "$\\{3, 5\\\\}$ ، ليست دالة" must render clean "{3, 5}" with zero katex-error or "\"
      fixture.componentRef.setInput('text', '$\\{3, 5\\\\}$ ، ليست دالة');
      fixture.detectChanges();

      expect(el.querySelectorAll('.katex-error').length).toBe(0);
      const dblClone = el.cloneNode(true) as HTMLElement;
      dblClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      expect(dblClone.textContent || '').not.toContain('\\');
      expect((dblClone.textContent || '').replace(/\s+/g, '')).toContain('{3,5}');
    });
  });
});
