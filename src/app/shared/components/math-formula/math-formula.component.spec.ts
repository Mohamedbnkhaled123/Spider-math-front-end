import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MathFormulaComponent } from './math-formula.component';
import { parseMathTokens, isPureLatex, getMathModeAtCursor, normalizeForKaTeX, resolveMathTextDirection } from './math-formula.models';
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
  });
});
