import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MathFormulaComponent } from './math-formula.component';
import { parseMathTokens, isPureLatex, getMathModeAtCursor, normalizeForKaTeX } from './math-formula.models';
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
  });
});
