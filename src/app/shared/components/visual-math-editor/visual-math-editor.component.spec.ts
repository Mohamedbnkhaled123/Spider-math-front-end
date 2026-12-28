import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VisualMathEditorComponent } from './visual-math-editor.component';
import { parseVisualEditorNodes } from './visual-math-editor.models';
import { buildSpiderMathClipboardHtml } from '../../utils/question-copy.util';

describe('VisualMathEditorComponent', () => {
  let component: VisualMathEditorComponent;
  let fixture: ComponentFixture<VisualMathEditorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VisualMathEditorComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(VisualMathEditorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the single-box visual math editor', () => {
    expect(component).toBeTruthy();
    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]');
    expect(surface).toBeTruthy();
  });

  it('should render KaTeX matrices inside one box with zero raw LaTeX delimiters or \\begin{bmatrix} text visible', () => {
    const rawMatrixProblem =
      'حُلّ كل من المعادلات التالية: \\( \\begin{bmatrix} 4x \\\\ 5 \\end{bmatrix} = \\begin{bmatrix} 15 + x \\\\ 2y - 1 \\end{bmatrix} \\)';
    fixture.componentRef.setInput('value', rawMatrixProblem);
    fixture.detectChanges();

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    expect(surface).toBeTruthy();
    expect(surface.textContent).toContain('حُلّ كل من المعادلات التالية:');
    expect(surface.textContent).not.toContain('bmatrix');
    expect(surface.textContent).not.toContain('\\begin');
    expect(surface.textContent).not.toContain('\\end');
    expect(surface.textContent).not.toContain('\\(');
    expect(surface.textContent).not.toContain('\\)');
    expect(surface.textContent).not.toContain('$');

    const atoms = surface.querySelectorAll('.vme-math-atom');
    expect(atoms.length).toBe(2);
    expect(surface.querySelectorAll('.katex').length).toBe(2);

    // Clicking an atom requests editing via visual math keyboard
    let editReq: any = null;
    component.atomEditRequested.subscribe((req) => (editReq = req));
    (atoms[0] as HTMLElement).click();
    fixture.detectChanges();

    expect(editReq).toBeTruthy();
    expect(editReq.latex).toContain('\\begin{bmatrix}');
  });

  it('should update atom KaTeX visually and emit updated LaTeX behind the scenes without exposing LaTeX text', () => {
    fixture.componentRef.setInput('value', 'أوجد قيمة \\frac{3}{5}');
    fixture.detectChanges();

    let emittedVal = '';
    component.valueChange.subscribe((v) => (emittedVal = v));

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    const atomEl = surface.querySelector('.vme-math-atom') as HTMLElement;
    expect(atomEl).toBeTruthy();

    const atomId = atomEl.getAttribute('data-atom-id')!;
    component.updateAtomLatex(atomId, '\\frac{7}{9}');
    fixture.detectChanges();

    expect(emittedVal).toContain('\\frac{7}{9}');
    expect(surface.textContent).not.toContain('\\frac');
    expect(surface.textContent).not.toContain('$');
    expect(surface.textContent).toContain('7');
    expect(surface.textContent).toContain('9');
  });

  it('should decompose compound equations into LTR math runs preserving left-hand and right-hand order', () => {
    const nodes = parseVisualEditorNodes(
      'احسب \\( \\begin{bmatrix} 4x \\\\ 5 \\end{bmatrix} = \\begin{bmatrix} 15 + x \\\\ 2y - 1 \\end{bmatrix} \\)'
    );
    expect(nodes.length).toBe(2);
    expect(nodes[0]).toEqual({ kind: 'TEXT', text: 'احسب ' });
    expect(nodes[1].kind).toBe('MATH_RUN');
  });

  it('should allow selecting text with math atoms without opening the math keyboard and copy clean LaTeX', () => {
    fixture.componentRef.setInput('value', 'أوجد قيمة \\frac{3}{5} + 2');
    fixture.detectChanges();

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    const atomEl = surface.querySelector('.vme-math-atom') as HTMLElement;
    expect(atomEl).toBeTruthy();

    let editRequestedCount = 0;
    component.atomEditRequested.subscribe(() => (editRequestedCount += 1));

    // Simulate drag-selecting across the entire surface (including the math atom)
    const range = document.createRange();
    range.selectNodeContents(surface);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);

    // Click fired at end of drag selection must NOT open the math keyboard
    atomEl.click();
    fixture.detectChanges();
    expect(editRequestedCount).toBe(0);

    // Copy event must place clean text + LaTeX (never garbled KaTeX HTML) onto clipboardData
    let copiedText = '';
    const copyEvent = new Event('copy', { bubbles: true, cancelable: true }) as any;
    copyEvent.clipboardData = {
      setData: (_type: string, data: string) => {
        copiedText = data;
      }
    };
    surface.dispatchEvent(copyEvent);

    expect(copyEvent.defaultPrevented).toBeTrue();
    expect(copiedText).toContain('أوجد قيمة');
    expect(copiedText).toContain('\\frac{3}{5}');

    sel.removeAllRanges();
  });

  it('should copy active math atom on Ctrl+C and restore pasted LaTeX/powers as visual atoms', () => {
    fixture.componentRef.setInput('value', 'أوجد \\frac{3}{5}');
    fixture.detectChanges();

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    const atomEl = surface.querySelector('.vme-math-atom') as HTMLElement;
    window.getSelection()?.removeAllRanges();

    // Clicking the atom sets it active
    atomEl.click();
    fixture.detectChanges();

    let copiedText = '';
    const copyEvent = new Event('copy', { bubbles: true, cancelable: true }) as any;
    copyEvent.clipboardData = {
      setData: (_type: string, data: string) => {
        copiedText = data;
      }
    };
    surface.dispatchEvent(copyEvent);
    expect(copiedText).toBe('\\frac{3}{5}');

    // Paste copied fraction and bare power expression into a fresh editor
    component.clear();
    fixture.detectChanges();

    let emitted = '';
    component.valueChange.subscribe((v) => (emitted = v));

    const pasteFraction = new Event('paste', { bubbles: true, cancelable: true }) as any;
    pasteFraction.clipboardData = { getData: () => copiedText };
    surface.dispatchEvent(pasteFraction);
    expect(surface.querySelectorAll('.vme-math-atom').length).toBe(1);
    expect(emitted).toContain('\\frac{3}{5}');

    component.clear();
    const pastePower = new Event('paste', { bubbles: true, cancelable: true }) as any;
    pastePower.clipboardData = { getData: () => 'x^{2}' };
    surface.dispatchEvent(pastePower);
    expect(surface.querySelectorAll('.vme-math-atom').length).toBe(1);
    expect(emitted).toContain('x^{2}');
  });

  it('should isolate KaTeX box-sizing and tight line-height inside visual math atoms', () => {
    fixture.componentRef.setInput('value', 'احسب $\\frac{3}{5}$');
    fixture.detectChanges();

    const katexEl = fixture.nativeElement.querySelector('.vme-math-atom .katex') as HTMLElement | null;
    expect(katexEl).toBeTruthy();

    const style = getComputedStyle(katexEl!);
    expect(style.boxSizing).toBe('content-box');
    const fontSize = parseFloat(style.fontSize);
    const lineHeight = parseFloat(style.lineHeight);
    if (!Number.isNaN(fontSize) && !Number.isNaN(lineHeight) && fontSize > 0) {
      expect(lineHeight / fontSize).toBeLessThanOrEqual(1.3);
    }
  });

  it('should restore visual math atoms from data-spider-math HTML paste and emit pasted output', () => {
    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    const rawLatex = 'أوجد قيمة $\\frac{3}{5}$\na: $\\frac{1}{2}$';
    const html = buildSpiderMathClipboardHtml('أوجد قيمة (3/5)\na: ½', rawLatex);

    let emittedVal = '';
    let pastedPayload = '';
    component.valueChange.subscribe((v) => (emittedVal = v));
    component.pasted.subscribe((p) => (pastedPayload = p));

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as unknown as ClipboardEvent;
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) => (type === 'text/html' ? html : 'أوجد قيمة (3/5)\na: ½')
      }
    });

    surface.dispatchEvent(pasteEvent);
    fixture.detectChanges();

    expect(surface.querySelectorAll('.vme-math-atom').length).toBe(2);
    expect(surface.querySelectorAll('br').length).toBe(1);
    expect(emittedVal).toContain('\\frac{3}{5}');
    expect(emittedVal).toContain('\\frac{1}{2}');
    expect(pastedPayload).toBe(emittedVal);
  });

  it('should restore clickable math atoms when pasting plain-text visual math (x², √16, ½, (3/5))', () => {
    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;

    let emitted = '';
    component.valueChange.subscribe((v) => (emitted = v));

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as unknown as ClipboardEvent;
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) =>
          type === 'text/plain' ? 'أوجد x² + √16 + ½ + (3/5)' : ''
      }
    });

    surface.dispatchEvent(pasteEvent);
    fixture.detectChanges();

    expect(surface.querySelectorAll('.vme-math-atom').length).toBe(4);
    expect(emitted).toContain('x^2');
    expect(emitted).toContain('\\sqrt{16}');
    expect(emitted).toContain('\\frac{1}{2}');
    expect(emitted).toContain('\\frac{3}{5}');
  });

  it('should flatten newlines on single-line paste and preserve currency \\$50', () => {
    fixture.componentRef.setInput('multiline', false);
    fixture.detectChanges();

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    let emitted = '';
    component.valueChange.subscribe((v) => (emitted = v));

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as unknown as ClipboardEvent;
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) => (type === 'text/plain' ? 'السعر \\$50\nإذا كان $x = 2$' : '')
      }
    });

    surface.dispatchEvent(pasteEvent);
    fixture.detectChanges();

    expect(surface.querySelectorAll('br').length).toBe(0);
    expect(emitted).toContain('$50');
    expect(emitted).toContain('x = 2');
  });

  it('should render new combinatorics, floor/ceil, geometry accents, one-sided limits, x-bar, and P(A|B) as clickable KaTeX atoms', () => {
    const raw =
      'أوجد ${}^{5}P_{2} + {}^{5}C_{2} + \\binom{6}{2} + \\lfloor x \\rfloor + \\lceil y \\rceil + \\vec{v} + \\overline{AB} + \\overrightarrow{CD} + \\widehat{ABC} + \\bar{x} + P(A \\mid B) + \\frac{d^{2}y}{dx^{2}}$ و $\\lim_{x \\to 2^{+}} f(x)$';
    fixture.componentRef.setInput('value', raw);
    fixture.detectChanges();

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    const atoms = surface.querySelectorAll('.vme-math-atom');
    expect(atoms.length).toBe(13);
    expect(surface.querySelectorAll('.katex').length).toBe(13);
    expect(surface.querySelectorAll('.katex-error').length).toBe(0);
    expect(surface.textContent).not.toContain('\\binom');
    expect(surface.textContent).not.toContain('\\overrightarrow');
    expect(surface.textContent).not.toContain('\\widehat');
    expect(surface.textContent).not.toContain('\\mid');
  });

  it('should place cursor inside parentheses for inverse trig cursorOffset and keep nested compound atoms intact', () => {
    fixture.componentRef.setInput('value', '');
    fixture.detectChanges();

    component.insertTextOrSymbol('sin⁻¹()', -1);
    component.insertTextOrSymbol('0.5');
    expect(component.getRawValue()).toBe('sin⁻¹(0.5)');

    const compound =
      'أوجد $\\log_{2}(f(x)) + \\lfloor \\frac{x}{2} \\rfloor + \\frac{\\binom{n}{r}}{2!} + P(A \\cap B \\mid C) + P(A|B)$';
    fixture.componentRef.setInput('value', compound);
    fixture.detectChanges();

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    expect(surface.querySelectorAll('.vme-math-atom').length).toBe(5);
    expect(surface.querySelectorAll('.katex-error').length).toBe(0);
  });

  it('should keep dir="rtl" for Arabic questions starting with $ABCD$ and isolate degrees, negatives, and angle variables', () => {
    const raw = '$ABCD$ مستطيل فيه $\\angle M = 30^\\circ$ وإذا كان الناتج $-5$ أوجد $\\angle K$';
    fixture.componentRef.setInput('value', raw);
    fixture.detectChanges();

    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    expect(surface.getAttribute('dir')).toBe('rtl');
    expect(surface.textContent).not.toContain('circ');
    expect(surface.querySelectorAll('.katex-error').length).toBe(0);

    const mathRuns = Array.from(surface.querySelectorAll('.vme-math-run')) as HTMLElement[];
    expect(mathRuns.length).toBeGreaterThanOrEqual(4);
    mathRuns.forEach((run) => {
      expect(run.getAttribute('dir')).toBe('ltr');
    });

    const serialized = component.getRawValue();
    expect(serialized).toContain('$ABCD$');
    expect(serialized).toContain('$∠ M = 30^\\circ$');
    expect(serialized).toContain('$-5$');
    expect(serialized).toContain('$∠ K$');
  });

  it('should wrap multi-term radical expressions (√50 + √18 - √8) in a SINGLE LTR vme-math-run so RTL never mirrors them', () => {
    const inputs = [
      'أبسط صورة للمقدار √50 + √18 - √8 هي:',
      'أبسط صورة للمقدار $\\sqrt{50}$ + $\\sqrt{18}$ - $\\sqrt{8}$ هي:',
      'أبسط صورة للمقدار \\sqrt{50} + \\sqrt{18} - \\sqrt{8} هي:'
    ];

    for (const raw of inputs) {
      fixture.componentRef.setInput('value', raw);
      fixture.detectChanges();

      const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
      expect(surface.getAttribute('dir')).toBe('rtl');

      const runs = surface.querySelectorAll('.vme-math-run');
      expect(runs.length).toBe(1);
      expect(runs[0].getAttribute('dir')).toBe('ltr');

      const atomsInRun = runs[0].querySelectorAll('.vme-math-atom');
      expect(atomsInRun.length).toBe(3);
      expect(atomsInRun[0].textContent).toContain('50');
      expect(atomsInRun[1].textContent).toContain('18');
      expect(atomsInRun[2].textContent).toContain('8');

      const serialized = component.getRawValue();
      expect(serialized).toContain('$\\sqrt{50} + \\sqrt{18} - \\sqrt{8}$');
    }
  });

  it('should unwrap English prose previously wrapped in $...$ and preserve LTR set notation braces on round-trip save', () => {
    fixture.componentRef.setInput(
      'value',
      '$Central angle of a sector with area \\frac{1}{2} of the circle is ....$'
    );
    fixture.detectChanges();
    const unwrapped = component.getRawValue();
    expect(unwrapped).toBe('Central angle of a sector with area \\frac{1}{2} of the circle is ....');
    expect(unwrapped.startsWith('$')).toBeFalse();

    fixture.componentRef.setInput('value', 'أوجد ناتج $\\{1, 2, 3\\} \\cup \\{4, 5\\}$');
    fixture.detectChanges();
    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    const runs = surface.querySelectorAll('.vme-math-run');
    expect(runs.length).toBe(1);
    expect(runs[0].getAttribute('dir')).toBe('ltr');
    const serializedSet = component.getRawValue();
    expect(serializedSet).toBe('أوجد ناتج $\\{1, 2, 3\\} ∪ \\{4, 5\\}$');
  });

  it('should never expose $, text{...}, or \\text{...} in the visual editor or re-introduce stray $ on edit/save', () => {
    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;
    const dirtyQuestions = [
      'إذا كان طول الضلع $5 \\text{ سم}$ أوجد المساحة $x^2 + 3',
      'أوجد قيمة \\$x^2 + 5\\$ عندما 5 text{ سم} و $\\text{حيث $x > 0$}$',
      '1. في المثلث $ABC القائم\n2. الوتر $AC = 10$ سم'
    ];

    for (const q of dirtyQuestions) {
      fixture.componentRef.setInput('value', q);
      fixture.detectChanges();

      const visibleText = surface.textContent || '';
      expect(visibleText).not.toContain('$');
      expect(visibleText).not.toContain('\\text');
      expect(visibleText).not.toContain('text{');

      // Round-trip save -> re-load into editor must also keep zero visible `$` or `text{`
      const saved = component.getRawValue();
      fixture.componentRef.setInput('value', '');
      fixture.detectChanges();
      fixture.componentRef.setInput('value', saved);
      fixture.detectChanges();

      const reloadedText = surface.textContent || '';
      expect(reloadedText).not.toContain('$');
      expect(reloadedText).not.toContain('\\text');
      expect(reloadedText).not.toContain('text{');
    }
  });

  it('should keep English inputs and plain-text pastes with U+061C/U+202E strictly LTR and strip bidi controls across DOM, atoms, and serialization', () => {
    const bidiRe = /[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C\uFEFF]/;
    const surface = fixture.nativeElement.querySelector('[data-testid="visual-math-editor"]') as HTMLElement;

    // 1. Bidi-control-only input stays dir="auto" (empty editor)
    fixture.componentRef.setInput('value', '\u061C\u202E');
    fixture.detectChanges();
    expect(component.resolvedDir()).toBe('auto');
    expect(surface.getAttribute('dir')).toBe('auto');

    // 2. English with U+061C + U+202E resolves strictly dir="ltr" with zero bidi chars
    fixture.componentRef.setInput('value', 'Find \u061Cthe value of $\\frac{x}{2} = 4$\u202E');
    fixture.detectChanges();
    expect(component.resolvedDir()).toBe('ltr');
    expect(surface.getAttribute('dir')).toBe('ltr');
    expect(bidiRe.test(surface.textContent || '')).toBeFalse();
    expect(bidiRe.test(component.getRawValue())).toBeFalse();

    // 3. Plain-text paste (no math tokens/symbols) containing RLO U+202E and ALM U+061C must NOT leave live bidi controls in DOM
    component.clear();
    fixture.detectChanges();

    let emitted = '';
    component.valueChange.subscribe((v) => (emitted = v));

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as unknown as ClipboardEvent;
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) =>
          type === 'text/plain'
            ? 'Step 2: \u202ESince one factor equals 0, the entire product equals 0.\u061C'
            : ''
      }
    });
    surface.dispatchEvent(pasteEvent);
    fixture.detectChanges();

    expect(component.resolvedDir()).toBe('ltr');
    expect(surface.getAttribute('dir')).toBe('ltr');
    expect(bidiRe.test(surface.textContent || '')).toBeFalse();
    expect(bidiRe.test(emitted)).toBeFalse();
    expect(surface.textContent).toBe(
      'Step 2: Since one factor equals 0, the entire product equals 0.'
    );

    // 4. insertTextOrSymbol, insertMathAtom, and updateAtomLatex must strip bidi controls too
    component.clear();
    fixture.detectChanges();
    component.insertTextOrSymbol('Result: \u061C\u202E');
    component.insertMathAtom('\u202Ex^2 + 1\u061C');
    fixture.detectChanges();

    const atomEl = surface.querySelector('.vme-math-atom') as HTMLElement;
    expect(atomEl).toBeTruthy();
    expect(bidiRe.test(surface.textContent || '')).toBeFalse();
    expect(bidiRe.test(component.getRawValue())).toBeFalse();

    const atomId = atomEl.getAttribute('data-atom-id')!;
    component.updateAtomLatex(atomId, '\u061C\\frac{3}{5}\u202E');
    fixture.detectChanges();

    expect(bidiRe.test(surface.textContent || '')).toBeFalse();
    expect(bidiRe.test(component.getRawValue())).toBeFalse();
    expect(component.getRawValue()).toContain('\\frac{3}{5}');
    expect(component.resolvedDir()).toBe('ltr');
  });

  it('should isolate unwrapped negative numbers (-28), sets, and ordered pairs inside LTR runs in Arabic text without exposing raw $', () => {
    const surface = fixture.nativeElement.querySelector(
      '[data-testid="visual-math-editor"]'
    ) as HTMLElement;

    // 1. Spaced negative number in Arabic prose ("العدد - 28")
    fixture.componentRef.setInput(
      'value',
      'مجموعات الأعداد التي ينتمي إليها العدد - 28 هي مجموعة الأعداد:'
    );
    fixture.detectChanges();

    expect(surface.getAttribute('dir')).toBe('rtl');
    const negRuns = Array.from(surface.querySelectorAll('.vme-math-run')) as HTMLElement[];
    expect(negRuns.length).toBe(1);
    expect(negRuns[0].getAttribute('dir')).toBe('ltr');
    expect(negRuns[0].textContent?.trim()).toBe('-28');
    expect(surface.textContent || '').not.toContain('$');
    expect(component.getRawValue()).toContain('$-28$');

    // 2. Unwrapped set of ordered pairs in Arabic question
    fixture.componentRef.setInput(
      'value',
      'أوجد مدى العلاقة {(-1, 5), (-1, 3), (-2, 3)} ، ثم حدد:'
    );
    fixture.detectChanges();

    const setRuns = Array.from(surface.querySelectorAll('.vme-math-run')) as HTMLElement[];
    expect(setRuns.length).toBe(1);
    expect(setRuns[0].getAttribute('dir')).toBe('ltr');
    expect(setRuns[0].textContent?.trim()).toBe('{(-1, 5), (-1, 3), (-2, 3)}');
    expect(surface.textContent || '').not.toContain('$');
    expect(component.getRawValue()).toBe(
      'أوجد مدى العلاقة $\\{(-1, 5), (-1, 3), (-2, 3)\\}$ ، ثم حدد:'
    );

    // 3. Positive ordered pair tuple "(2, 3)" inside Arabic text
    fixture.componentRef.setInput('value', 'النقطة (2, 3) تقع في الربع الأول');
    fixture.detectChanges();

    const pairRuns = Array.from(surface.querySelectorAll('.vme-math-run')) as HTMLElement[];
    expect(pairRuns.length).toBe(1);
    expect(pairRuns[0].getAttribute('dir')).toBe('ltr');
    expect(component.getRawValue()).toBe('النقطة $(2, 3)$ تقع في الربع الأول');

    // 4. Double-escaped set braces "$\\{3, 5\\\\}$ ، ليست دالة" must never expose stray "\" before "}"
    fixture.componentRef.setInput('value', '$\\{3, 5\\\\}$ ، ليست دالة');
    fixture.detectChanges();

    expect(surface.textContent || '').not.toContain('\\');
    expect(surface.textContent || '').toContain('{3, 5}');
    expect(component.getRawValue()).toBe('$\\{3, 5\\}$ ، ليست دالة');
  });
});
