import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MathVirtualKeyboardComponent } from './math-virtual-keyboard.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import {
  MATH_KEYBOARD_KEYS,
  IVisualMathEditorTarget,
  parseMathSymbolsFromText,
  parseLatexToVisualTemplate,
  findSymbolAtCursor,
  toVisualMath
} from './math-virtual-keyboard.models';

describe('MathVirtualKeyboardComponent', () => {
  let component: MathVirtualKeyboardComponent;
  let fixture: ComponentFixture<MathVirtualKeyboardComponent>;
  let inputEl: HTMLInputElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MathVirtualKeyboardComponent],
      providers: [
        {
          provide: LangService,
          useValue: {
            isArabic: () => true,
            currentLang: () => 'ar'
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(MathVirtualKeyboardComponent);
    component = fixture.componentInstance;

    inputEl = document.createElement('input');
    inputEl.type = 'text';
    document.body.appendChild(inputEl);

    fixture.detectChanges();
  });

  afterEach(() => {
    if (inputEl.parentElement) {
      inputEl.parentElement.removeChild(inputEl);
    }
  });

  it('should create the component', () => {
    expect(component).toBeTruthy();
  });

  it('should switch categories between tabs', () => {
    expect(component.activeCategory()).toBe('BASIC');
    component.selectCategory('ALGEBRA');
    expect(component.activeCategory()).toBe('ALGEBRA');
    expect(component.visibleKeys().length).toBeGreaterThan(0);

    component.selectCategory('GEOMETRY');
    expect(component.activeCategory()).toBe('GEOMETRY');

    component.selectCategory('CALCULUS');
    expect(component.activeCategory()).toBe('CALCULUS');
  });

  it('should render numeric keys (0-9) and allow inserting digits into target input', () => {
    expect(component.numericKeys().length).toBe(15);
    expect(component.numericKeys().some(k => k.value === '7')).toBeTrue();
    expect(component.numericKeys().some(k => k.value === '0')).toBeTrue();

    inputEl.value = 'x = ';
    inputEl.selectionStart = 4;
    inputEl.selectionEnd = 4;

    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.insertNumeric('5');
    component.insertNumeric('0');
    expect(inputEl.value).toBe('x = 50');
    expect(component.previewFormula()).toBe('x = 50');
  });

  it('should NOT insert raw dollar signs ($) into target input when inserting symbols', () => {
    inputEl.value = 'أوجد ';
    inputEl.selectionStart = 5;
    inputEl.selectionEnd = 5;

    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.insertSymbol('\\pi');

    expect(inputEl.value).toBe('أوجد \\pi');
    expect(inputEl.value).not.toContain('$');
    expect(component.previewFormula()).toBe('أوجد \\pi');
  });

  it('should open direct visual template on screen when tapping composite key like fraction', () => {
    inputEl.value = 'أوجد ';
    inputEl.selectionStart = 5;
    inputEl.selectionEnd = 5;

    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.insertSymbol('\\frac{a}{b}');

    // Visual template opens directly for teacher to edit on screen
    expect(component.activeVisualTemplate()).toBeTruthy();
    expect(component.activeVisualTemplate()?.type).toBe('FRACTION');
    expect(component.activeVisualTemplate()?.slots.length).toBe(2);
    expect(inputEl.value).not.toContain('$');
  });

  it('should allow editing visual template slots directly on screen and apply without dollar signs', () => {
    inputEl.value = 'أوجد ';
    inputEl.selectionStart = 5;
    inputEl.selectionEnd = 5;

    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.openVisualTemplate('FRACTION');
    component.insertNumeric('3'); // Types into numerator (slot 0)
    expect(component.activeVisualTemplate()?.slots[0].value).toBe('3');

    component.nextSlot(); // Move to denominator (slot 1)
    expect(component.activeVisualTemplate()?.activeSlotIndex).toBe(1);

    component.insertNumeric('5'); // Types into denominator
    expect(component.activeVisualTemplate()?.slots[1].value).toBe('5');
    expect(component.templateKaTeXPreview()).toBe('\\frac{3}{5}');

    component.applyVisualTemplate();
    expect(component.activeVisualTemplate()).toBeNull();
    expect(inputEl.value).toBe('أوجد \\frac{3}{5}');
    expect(inputEl.value).not.toContain('$');
  });

  it('should NOT add extra $ when inserting symbol into existing math string', () => {
    inputEl.value = 'أوجد \\frac{a}{b} ';
    inputEl.selectionStart = inputEl.value.length;
    inputEl.selectionEnd = inputEl.value.length;

    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.insertSymbol('+');

    expect(inputEl.value).toBe('أوجد \\frac{a}{b} +');
    expect(inputEl.value).not.toContain('$');
  });

  it('should NOT add extra $ when inserting symbol inside block math mode $$...$$', () => {
    inputEl.value = '$$  $$';
    inputEl.selectionStart = 2;
    inputEl.selectionEnd = 2;

    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.insertSymbol('\\int');

    expect(inputEl.value).not.toContain('$$$');
    expect(inputEl.value).toBe('$$\\int  $$');
  });

  it('should clear inputmode from previous element when targetInput changes to a new element', () => {
    const secondInput = document.createElement('input');
    document.body.appendChild(secondInput);

    try {
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      expect(inputEl.getAttribute('inputmode')).toBe('none');
      expect(inputEl.hasAttribute('readonly')).toBeFalse();

      // Switch target to second input
      fixture.componentRef.setInput('targetInput', secondInput);
      fixture.detectChanges();

      // First input MUST have inputmode removed!
      expect(inputEl.hasAttribute('inputmode')).toBeFalse();
      expect(inputEl.hasAttribute('readonly')).toBeFalse();
      expect(secondInput.getAttribute('inputmode')).toBe('none');
      expect(secondInput.hasAttribute('readonly')).toBeFalse();
    } finally {
      if (secondInput.parentElement) {
        secondInput.parentElement.removeChild(secondInput);
      }
    }
  });

  it('should synchronize previewFormula when target input event fires in prose mode', () => {
    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.toggleNativeKeyboard();
    expect(component.isNativeMobileKeyboardActive()).toBeTrue();

    // User types into inputEl using native mobile keyboard
    inputEl.value = 'مسألة جديدة';
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(component.previewFormula()).toBe('مسألة جديدة');
  });

  it('should re-apply inputmode suppression when clicking virtual keys while native keyboard was active', () => {
    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.toggleNativeKeyboard();
    expect(inputEl.hasAttribute('inputmode')).toBeFalse();
    expect(inputEl.hasAttribute('readonly')).toBeFalse();
    expect(component.isNativeMobileKeyboardActive()).toBeTrue();

    // User taps a virtual key
    component.handleSpace();
    expect(inputEl.getAttribute('inputmode')).toBe('none');
    expect(inputEl.hasAttribute('readonly')).toBeFalse();
    expect(component.isNativeMobileKeyboardActive()).toBeFalse();
  });

  it('should handle backspace properly on single character and range', () => {
    inputEl.value = 'abc';
    inputEl.selectionStart = 3;
    inputEl.selectionEnd = 3;

    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.handleBackspace();
    expect(inputEl.value).toBe('ab');

    // Test selection range deletion
    inputEl.value = 'hello world';
    inputEl.selectionStart = 5;
    inputEl.selectionEnd = 11;
    component.handleBackspace();
    expect(inputEl.value).toBe('hello');
  });

  it('should handle space key insertion', () => {
    inputEl.value = 'مرحبا';
    inputEl.selectionStart = 5;
    inputEl.selectionEnd = 5;

    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.handleSpace();
    expect(inputEl.value).toBe('مرحبا ');
  });

  it('should clear input on handleClear', () => {
    inputEl.value = 'نص للتجربة';
    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    component.handleClear();
    expect(inputEl.value).toBe('');
    expect(component.previewFormula()).toBe('');
  });

  it('should toggle native phone keyboard unlocking inputmode attribute', () => {
    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    // On open, input gets inputmode="none"
    expect(inputEl.getAttribute('inputmode')).toBe('none');
    expect(inputEl.hasAttribute('readonly')).toBeFalse();
    expect(component.isNativeMobileKeyboardActive()).toBeFalse();

    // Toggle to native keyboard
    component.toggleNativeKeyboard();
    expect(inputEl.hasAttribute('inputmode')).toBeFalse();
    expect(inputEl.hasAttribute('readonly')).toBeFalse();
    expect(component.isNativeMobileKeyboardActive()).toBeTrue();

    // Toggle back to virtual keyboard
    component.toggleNativeKeyboard();
    expect(inputEl.getAttribute('inputmode')).toBe('none');
    expect(inputEl.hasAttribute('readonly')).toBeFalse();
    expect(component.isNativeMobileKeyboardActive()).toBeFalse();
  });

  it('should clean up inputmode on close', () => {
    fixture.componentRef.setInput('targetInput', inputEl);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    expect(inputEl.getAttribute('inputmode')).toBe('none');
    expect(inputEl.hasAttribute('readonly')).toBeFalse();

    component.close();
    expect(component.isOpen()).toBeFalse();
    expect(inputEl.hasAttribute('inputmode')).toBeFalse();
    expect(inputEl.hasAttribute('readonly')).toBeFalse();
  });

  describe('Direct Visual Math Templates (Zero Dollar Signs & WYSIWYG Editing)', () => {
    it('should edit square root directly and insert clean LaTeX without dollars', () => {
      inputEl.value = 'الناتج = ';
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.openVisualTemplate('SQRT');
      expect(component.activeVisualTemplate()?.type).toBe('SQRT');

      component.insertNumeric('6');
      component.insertNumeric('4');
      expect(component.templateKaTeXPreview()).toBe('\\sqrt{64}');

      component.applyVisualTemplate();
      expect(component.activeVisualTemplate()).toBeNull();
      expect(inputEl.value).toBe('الناتج = \\sqrt{64}');
      expect(inputEl.value).not.toContain('$');
    });

    it('should edit power/exponent directly and insert clean LaTeX without dollars', () => {
      inputEl.value = '';
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.openVisualTemplate('POWER');
      expect(component.activeVisualTemplate()?.type).toBe('POWER');

      component.selectSlot(0); // Base slot
      component.handleClear();
      component.insertSymbol('y');

      component.selectSlot(1); // Exponent slot
      component.handleClear();
      component.insertNumeric('3');

      expect(component.templateKaTeXPreview()).toBe('y^{3}');

      component.applyVisualTemplate();
      expect(inputEl.value).toBe('y^{3}');
      expect(inputEl.value).not.toContain('$');
    });

    it('should edit definite integral directly and insert clean LaTeX without dollars', () => {
      inputEl.value = '';
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.openVisualTemplate('INTEGRAL');
      expect(component.activeVisualTemplate()?.type).toBe('INTEGRAL');

      component.selectSlot(0); // Lower limit
      component.handleClear();
      component.insertNumeric('0');

      component.selectSlot(1); // Upper limit
      component.handleClear();
      component.insertSymbol('\\pi');

      component.selectSlot(2); // Integrand
      component.handleClear();
      component.insertSymbol('\\sin(x)');

      expect(component.templateKaTeXPreview()).toBe('\\int_{0}^{\\pi} \\sin(x) \\, dx');

      component.applyVisualTemplate();
      expect(inputEl.value).toBe('\\int_{0}^{\\pi} \\sin(x) \\, dx');
      expect(inputEl.value).not.toContain('$');
    });

    it('should cancel visual template without changing target input', () => {
      inputEl.value = 'قيمة أولية';
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.openVisualTemplate('FRACTION');
      component.insertNumeric('99');
      component.cancelVisualTemplate();

      expect(component.activeVisualTemplate()).toBeNull();
      expect(inputEl.value).toBe('قيمة أولية');
    });

    it('should handle backspace and space inside visual template slots', () => {
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.openVisualTemplate('FRACTION');
      component.insertNumeric('1');
      component.insertNumeric('2');
      component.insertNumeric('3');
      expect(component.activeVisualTemplate()?.slots[0].value).toBe('123');

      component.handleBackspace();
      expect(component.activeVisualTemplate()?.slots[0].value).toBe('12');

      component.handleSpace();
      expect(component.activeVisualTemplate()?.slots[0].value).toBe('12 ');
    });

    it('should accurately parse existing math symbols from text with parseMathSymbolsFromText', () => {
      const text = 'أوجد قيمة \\frac{3}{5} + \\sqrt{16} عندما x^2 = 4';
      const symbols = parseMathSymbolsFromText(text);

      expect(symbols.length).toBe(3);
      expect(symbols[0].type).toBe('FRACTION');
      expect(symbols[0].rawLatex).toBe('\\frac{3}{5}');
      expect(symbols[0].template.slots[0].value).toBe('3');
      expect(symbols[0].template.slots[1].value).toBe('5');

      expect(symbols[1].type).toBe('SQRT');
      expect(symbols[1].rawLatex).toBe('\\sqrt{16}');
      expect(symbols[1].template.slots[0].value).toBe('16');

      expect(symbols[2].type).toBe('POWER');
      expect(symbols[2].rawLatex).toBe('x^2');
      expect(symbols[2].template.slots[0].value).toBe('x');
      expect(symbols[2].template.slots[1].value).toBe('2');
    });

    it('should find symbol at cursor accurately with findSymbolAtCursor', () => {
      const text = 'احسب \\frac{3}{5} ثم قارن';
      const symbols = parseMathSymbolsFromText(text);

      expect(symbols.length).toBe(1);
      const frac = symbols[0];

      // Cursor before fraction
      expect(findSymbolAtCursor(symbols, 2)).toBeNull();

      // Cursor at fraction start, inside, and end
      expect(findSymbolAtCursor(symbols, frac.startIndex)).toEqual(frac);
      expect(findSymbolAtCursor(symbols, frac.startIndex + 3)).toEqual(frac);
      expect(findSymbolAtCursor(symbols, frac.endIndex)).toEqual(frac);

      // Cursor after fraction
      expect(findSymbolAtCursor(symbols, frac.endIndex + 2)).toBeNull();
    });

    it('should allow directly editing an existing math symbol in-place without seeing LaTeX or dollar signs', () => {
      inputEl.value = 'أوجد قيمة \\frac{3}{5} في أبسط صورة';
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const symbols = component.parsedMathSymbols();
      expect(symbols.length).toBe(1);
      const existingFrac = symbols[0];

      // Teacher taps the existing fraction to edit it directly
      component.editExistingSymbol(existingFrac);
      expect(component.activeVisualTemplate()).toBeTruthy();
      expect(component.activeVisualTemplate()?.type).toBe('FRACTION');
      expect(component.activeVisualTemplate()?.slots[0].value).toBe('3');
      expect(component.activeVisualTemplate()?.slots[1].value).toBe('5');

      // Teacher changes numerator to 7 using on-screen numeric keypad
      component.selectSlot(0);
      component.handleClear();
      component.insertNumeric('7');
      expect(component.templateKaTeXPreview()).toBe('\\frac{7}{5}');

      // Teacher taps update
      component.applyVisualTemplate();
      expect(component.activeVisualTemplate()).toBeNull();
      expect(inputEl.value).toBe('أوجد قيمة \\frac{7}{5} في أبسط صورة');
      expect(inputEl.value).not.toContain('$');
    });

    it('should allow deleting an existing math symbol directly from the question text', () => {
      inputEl.value = 'احسب المقدار \\sqrt{25} الآن';
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const symbols = component.parsedMathSymbols();
      expect(symbols.length).toBe(1);

      component.editExistingSymbol(symbols[0]);
      expect(component.activeVisualTemplate()).toBeTruthy();

      // Teacher taps "حذف الرمز"
      component.deleteEditingSymbol();
      expect(component.activeVisualTemplate()).toBeNull();
      expect(inputEl.value).toBe('احسب المقدار  الآن');
      expect(inputEl.value).not.toContain('\\sqrt');
      expect(inputEl.value).not.toContain('$');
    });

    it('should insert calculus derivative d/dx directly without opening fraction template', () => {
      inputEl.value = 'المشتقة: ';
      inputEl.selectionStart = inputEl.value.length;
      inputEl.selectionEnd = inputEl.value.length;

      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      // Tapping derivative key \frac{d}{dx}
      component.insertSymbol('\\frac{d}{dx}');

      // Must NOT open template, must insert \frac{d}{dx} directly
      expect(component.activeVisualTemplate()).toBeNull();
      expect(inputEl.value).toBe('المشتقة: \\frac{d}{dx}');
      expect(inputEl.value).not.toContain('$');
    });

    it('should render interactive symbol chips and cursor-detected strip in the UI', () => {
      inputEl.value = 'قارن بين \\frac{1}{2} و \\frac{3}{4}';
      inputEl.selectionStart = 11; // Inside \frac{1}{2}
      inputEl.selectionEnd = 11;

      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      expect(component.parsedMathSymbols().length).toBe(2);

      const hostEl: HTMLElement = fixture.nativeElement;
      expect(hostEl.textContent).toContain('الرموز:');

      // Symbol chips should be rendered
      const chips = hostEl.querySelectorAll('.visual-template-card, button');
      expect(chips.length).toBeGreaterThan(0);
    });

    it('should convert LaTeX commands to clean visual symbols via toVisualMath without raw syntax', () => {
      expect(toVisualMath('\\le')).toBe('≤');
      expect(toVisualMath('\\neq')).toBe('≠');
      expect(toVisualMath('\\ge')).toBe('≥');
      expect(toVisualMath('\\pm')).toBe('±');
      expect(toVisualMath('\\frac{1}{2}')).toBe('½');
      expect(toVisualMath('\\frac{3}{5}')).toBe('(3/5)');
      expect(toVisualMath('\\sqrt{16}')).toBe('√16');
      expect(toVisualMath('\\sqrt{x+1}')).toBe('√(x+1)');
      expect(toVisualMath('\\sqrt[3]{8}')).toBe('3√8');
      expect(toVisualMath('x^2')).toBe('x²');
      expect(toVisualMath('x^4 + y^{-1} + a_{1}')).toBe('x⁴ + y⁻¹ + a₁');
      expect(toVisualMath('1س\\le\\neq\\neq')).toBe('1س≤≠≠');
      expect(toVisualMath('\\lim_{x \\to 0} f(x)')).toBe('lim(x→0) f(x)');
      expect(toVisualMath('\\int_{0}^{1} x \\, dx')).toBe('∫(0 to 1) x dx');
      expect(toVisualMath('\\sum_{i=1}^{n} i')).toBe('∑(i=1 to n) i');
      expect(toVisualMath('\\log_{10}(x)')).toBe('log_10(x)');
      expect(toVisualMath('\\frac{\\sqrt{x^{2}+1}}{2} + \\text{سم}')).toBe('(√(x²+1)/2) + سم');
    });

    it('should parse visual mathematical symbols from text with parseMathSymbolsFromText', () => {
      const text = 'احسب (3/5) + √16 + 3√8 عندما x² = 4';
      const symbols = parseMathSymbolsFromText(text);

      expect(symbols.length).toBe(4);
      expect(symbols[0].type).toBe('FRACTION');
      expect(symbols[0].template.slots[0].value).toBe('3');
      expect(symbols[0].template.slots[1].value).toBe('5');

      expect(symbols[1].type).toBe('SQRT');
      expect(symbols[1].template.slots[0].value).toBe('16');

      expect(symbols[2].type).toBe('NTH_ROOT');
      expect(symbols[2].template.slots[0].value).toBe('3');
      expect(symbols[2].template.slots[1].value).toBe('8');

      expect(symbols[3].type).toBe('POWER');
      expect(symbols[3].template.slots[0].value).toBe('x');
      expect(symbols[3].template.slots[1].value).toBe('2');
    });

    it('should parse extended visual calculus, compound roots/fractions, and superscripts/subscripts for direct editing', () => {
      const text = 'احسب (x+1/2) + √(x+1) + lim(x→0) sin(x) + ∫(0 to 1) x dx + x⁴ + a₁';
      const symbols = parseMathSymbolsFromText(text);

      expect(symbols.some(s => s.type === 'FRACTION' && s.template.slots[0].value === 'x+1' && s.template.slots[1].value === '2')).toBeTrue();
      expect(symbols.some(s => s.type === 'SQRT' && s.template.slots[0].value === 'x+1')).toBeTrue();
      expect(symbols.some(s => s.type === 'LIMIT' && s.template.slots[0].value === '0')).toBeTrue();
      expect(symbols.some(s => s.type === 'INTEGRAL' && s.template.slots[0].value === '0' && s.template.slots[1].value === '1')).toBeTrue();
      expect(symbols.some(s => s.type === 'POWER' && s.template.slots[0].value === 'x' && s.template.slots[1].value === '4')).toBeTrue();
      expect(symbols.some(s => s.type === 'SUBSCRIPT' && s.template.slots[0].value === 'a' && s.template.slots[1].value === '1')).toBeTrue();
    });

    it('should render compact Google-style keyboard layout with numeric-grid and close button X', () => {
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const keyboardAside = hostEl.querySelector('aside.google-math-keyboard');
      expect(keyboardAside).toBeTruthy();

      // Verify prominent close button X exists
      const closeBtn = hostEl.querySelector('button[aria-label="Close keyboard"]');
      expect(closeBtn).toBeTruthy();

      // Verify numeric grid with 15 columns container exists
      const numericGrid = hostEl.querySelector('.numeric-grid');
      expect(numericGrid).toBeTruthy();

      // Verify no preview bar exists inside the keyboard component (R1)
      const previewBar = hostEl.querySelector('.preview-bar, .keyboard-preview');
      expect(previewBar).toBeNull();
    });

    it('should clamp vertical keyboard dragging to stay strictly below the sticky navbar', () => {
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const hostEl: HTMLElement = fixture.nativeElement;
      const keyboardAside: HTMLElement | null = hostEl.querySelector('aside.google-math-keyboard');
      expect(keyboardAside?.classList.contains('z-layer-keyboard')).toBeTrue();

      // Trigger drag start
      const dragHandle = hostEl.querySelector('.cursor-grab') as HTMLElement;
      expect(dragHandle).toBeTruthy();

      const pointerDown = new PointerEvent('pointerdown', { clientX: 200, clientY: 300, pointerId: 1, bubbles: true });
      dragHandle.dispatchEvent(pointerDown);

      // Attempt dragging upward into the sticky header region (clientY = 0)
      const pointerMove = new PointerEvent('pointermove', { clientX: 200, clientY: 0, pointerId: 1 });
      window.dispatchEvent(pointerMove);

      // Clamped Y must stay safely below navbar (>= 72px)
      const pos = component.dragPosition();
      expect(pos).not.toBeNull();
      expect(pos!.y).toBeGreaterThanOrEqual(72);

      const pointerUp = new PointerEvent('pointerup', { pointerId: 1 });
      window.dispatchEvent(pointerUp);
      expect(component.isDragging()).toBeFalse();
    });

    it('should contain zero Unicode emojis in rendered template', () => {
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;
      expect(emojiRegex.test(fixture.nativeElement.innerHTML)).toBeFalse();
    });

    it('should parse and edit matrices visually via MATRIX template without showing \\begin{bmatrix}', () => {
      const symbols = parseMathSymbolsFromText('حل \\begin{bmatrix} 4x \\\\ 5 \\end{bmatrix}');
      expect(symbols.length).toBe(1);
      expect(symbols[0].type).toBe('MATRIX');
      expect(symbols[0].template.matrixRows).toBe(2);
      expect(symbols[0].template.matrixCols).toBe(1);
      expect(symbols[0].template.slots[0].value).toBe('4x');
      expect(symbols[0].template.slots[1].value).toBe('5');

      component.openVisualTemplate('MATRIX');
      component.resizeMatrix(0, -1); // 2x1 column vector
      component.selectSlot(0);
      component.updateSlotValue(0, '7x');
      component.selectSlot(1);
      component.updateSlotValue(1, '9');
      expect(component.templateKaTeXPreview()).toBe('\\begin{bmatrix} 7x \\\\ 9 \\end{bmatrix}');
    });

    it('should expose all newly added BASIC, ALGEBRA, GEOMETRY, and CALCULUS/STATS symbols with crisp LTR KaTeX keycaps and zero emojis', () => {
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);

      const expectedByCategory: Record<'BASIC' | 'ALGEBRA' | 'GEOMETRY' | 'CALCULUS', string[]> = {
        BASIC: ['<', '>', '∅', 'ℝ', 'ℤ', 'ℕ', 'ℚ', 'ℂ', '⊆', '⊄', '⇒', '⇔', '∀', '∃'],
        ALGEBRA: ['!', 'ⁿPᵣ', 'ⁿCᵣ', 'binom', 'log_b(x)', '⌊x⌋', '⌈x⌉'],
        GEOMETRY: ['v⃗', 'AB̄', 'AB⃗', 'ÂBC', 'sin⁻¹', 'cos⁻¹', 'tan⁻¹', 'φ', 'μ', 'σ', '∝', '′', '″'],
        CALCULUS: ["f''(x)", 'd²y/dx²', 'x→a⁺', 'x→a⁻', 'x̄', 'P(A|B)']
      };

      const emojiRegex = /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/u;

      for (const cat of ['BASIC', 'ALGEBRA', 'GEOMETRY', 'CALCULUS'] as const) {
        component.selectCategory(cat);
        fixture.detectChanges();

        const catKeys = MATH_KEYBOARD_KEYS.filter((k) => k.category === cat);
        const labels = catKeys.map((k) => k.label);
        for (const expectedLabel of expectedByCategory[cat]) {
          expect(labels).withContext(`Missing "${expectedLabel}" in ${cat}`).toContain(expectedLabel);
        }

        const hostEl: HTMLElement = fixture.nativeElement;
        expect(emojiRegex.test(hostEl.innerHTML)).withContext(`Emoji found in ${cat}`).toBeFalse();
        expect(hostEl.querySelectorAll('.katex-error').length).withContext(`KaTeX error in ${cat}`).toBe(0);
        expect(hostEl.innerHTML).not.toContain('\uE020');
        expect(hostEl.textContent).not.toContain('≠⊂');
        if (cat === 'BASIC') {
          expect(hostEl.textContent).toContain('⊄');
        }

        const symbolButtons = Array.from(hostEl.querySelectorAll('.g-key-math'));
        expect(symbolButtons.length).withContext(`Expected KaTeX-rendered keycaps in ${cat}`).toBeGreaterThan(0);

        const wideKeysCount = catKeys.filter((k) => k.wide).length;
        if (wideKeysCount > 0) {
          expect(hostEl.querySelectorAll('button.g-key.col-span-2').length).toBe(wideKeysCount);
        }
      }
    });

    it('should compile all new visual templates cleanly with custom values and empty-slot fallbacks', () => {
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      // Permutation & Combination
      component.openVisualTemplate('PERMUTATION');
      expect(component.templateKaTeXPreview()).toBe('{}^{n}P_{r}');
      component.updateSlotValue(0, '5');
      component.updateSlotValue(1, '2');
      expect(component.templateKaTeXPreview()).toBe('{}^{5}P_{2}');

      component.openVisualTemplate('COMBINATION');
      component.updateSlotValue(0, '8');
      component.updateSlotValue(1, '3');
      expect(component.templateKaTeXPreview()).toBe('{}^{8}C_{3}');

      // Binomial with stacked visual layout
      component.openVisualTemplate('BINOMIAL');
      fixture.detectChanges();
      expect(component.templateKaTeXPreview()).toBe('\\binom{n}{r}');
      component.updateSlotValue(0, '6');
      component.updateSlotValue(1, '2');
      expect(component.templateKaTeXPreview()).toBe('\\binom{6}{2}');

      // Default base-10 log keeps value slot focused first
      component.openVisualTemplate('LOG');
      expect(component.activeVisualTemplate()?.activeSlotIndex).toBe(1);
      expect(component.templateKaTeXPreview()).toBe('\\log_{10}(x)');
      component.insertNumeric('100');
      expect(component.templateKaTeXPreview()).toBe('\\log_{10}(100)');

      // Custom-base log_b(x) focuses base slot first
      component.openVisualTemplate('LOG_BASE');
      expect(component.activeVisualTemplate()?.activeSlotIndex).toBe(0);
      expect(component.templateKaTeXPreview()).toBe('\\log_{b}(x)');
      component.updateSlotValue(0, '2');
      component.updateSlotValue(1, '8');
      expect(component.templateKaTeXPreview()).toBe('\\log_{2}(8)');

      // Floor & Ceiling
      component.openVisualTemplate('FLOOR');
      component.updateSlotValue(0, 'x+1');
      expect(component.templateKaTeXPreview()).toBe('\\lfloor x+1 \\rfloor');

      component.openVisualTemplate('CEIL');
      component.updateSlotValue(0, '2.3');
      expect(component.templateKaTeXPreview()).toBe('\\lceil 2.3 \\rceil');

      // Geometry accents over letters
      component.openVisualTemplate('VECTOR');
      component.updateSlotValue(0, 'F');
      expect(component.templateKaTeXPreview()).toBe('\\vec{F}');

      component.openVisualTemplate('SEGMENT');
      component.updateSlotValue(0, 'CD');
      expect(component.templateKaTeXPreview()).toBe('\\overline{CD}');

      component.openVisualTemplate('RAY');
      component.updateSlotValue(0, 'XY');
      expect(component.templateKaTeXPreview()).toBe('\\overrightarrow{XY}');

      component.openVisualTemplate('ANGLE_HAT');
      component.updateSlotValue(0, 'DEF');
      expect(component.templateKaTeXPreview()).toBe('\\widehat{DEF}');

      // One-sided limits (including negative target and duplicate-sign guard)
      component.openVisualTemplate('LIMIT_RIGHT');
      expect(component.templateKaTeXPreview()).toBe('\\lim_{x \\to a^{+}} f(x)');
      component.updateSlotValue(0, '2⁺');
      component.updateSlotValue(1, '1/x');
      expect(component.templateKaTeXPreview()).toBe('\\lim_{x \\to 2^{+}} 1/x');

      component.openVisualTemplate('LIMIT_LEFT');
      component.updateSlotValue(0, '-3');
      component.updateSlotValue(1, 'g(x)');
      expect(component.templateKaTeXPreview()).toBe('\\lim_{x \\to -3^{-}} g(x)');

      // Exponent target in one-sided limit braces base to avoid KaTeX double-superscript error
      component.openVisualTemplate('LIMIT_RIGHT');
      component.updateSlotValue(0, 'a²');
      expect(component.templateKaTeXPreview()).toBe('\\lim_{x \\to {a^{2}}^{+}} f(x)');
      component.updateSlotValue(1, '');
      expect(component.templateKaTeXPreview()).toBe('\\lim_{x \\to {a^{2}}^{+}}');

      // Sample mean & Conditional probability
      component.openVisualTemplate('MEAN_BAR');
      expect(component.templateKaTeXPreview()).toBe('\\bar{x}');
      component.updateSlotValue(0, 'y');
      expect(component.templateKaTeXPreview()).toBe('\\bar{y}');

      component.openVisualTemplate('COND_PROB');
      expect(component.templateKaTeXPreview()).toBe('P(A \\mid B)');
      component.updateSlotValue(0, 'B');
      component.updateSlotValue(1, 'A');
      expect(component.templateKaTeXPreview()).toBe('P(B \\mid A)');
    });

    it('should insert x-bar and d2y/dx2 directly as math atoms on VisualMathEditor and directly on plain inputs', () => {
      const insertedAtoms: string[] = [];
      const insertedTexts: string[] = [];
      const mockEditor: IVisualMathEditorTarget = {
        isConnected: true,
        focus: () => {},
        getRawValue: () => insertedAtoms.join(' '),
        insertTextOrSymbol: (c) => insertedTexts.push(c),
        insertMathAtom: (l) => insertedAtoms.push(l),
        updateAtomLatex: () => {},
        deleteAtom: () => {},
        backspace: () => {},
        clear: () => {},
        setInputMode: () => {}
      };

      fixture.componentRef.setInput('targetInput', mockEditor);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      component.insertSymbol('\\bar{x}');
      component.insertSymbol('\\frac{d^{2}y}{dx^{2}}');
      expect(component.activeVisualTemplate()).toBeNull();
      expect(insertedAtoms).toEqual(['\\bar{x}', '\\frac{d^{2}y}{dx^{2}}']);
      expect(insertedTexts.length).toBe(0);

      // Plain input: inverse trig places cursor inside parentheses
      inputEl.value = '';
      inputEl.selectionStart = 0;
      inputEl.selectionEnd = 0;
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.detectChanges();

      component.insertSymbol('sin⁻¹()', -1);
      expect(inputEl.value).toBe('sin⁻¹()');
      expect(inputEl.selectionStart).toBe('sin⁻¹('.length);
    });

    it('should parse and convert all new LaTeX and visual symbols for round-trip editing and external copy', () => {
      expect(parseLatexToVisualTemplate('{}^{5}P_{2}')?.type).toBe('PERMUTATION');
      expect(parseLatexToVisualTemplate('{}^{5}C_{2}')?.type).toBe('COMBINATION');
      expect(parseLatexToVisualTemplate('\\binom{6}{2}')?.type).toBe('BINOMIAL');
      expect(parseLatexToVisualTemplate('\\lfloor x+1 \\rfloor')?.type).toBe('FLOOR');
      expect(parseLatexToVisualTemplate('\\lceil x \\rceil')?.type).toBe('CEIL');
      expect(parseLatexToVisualTemplate('\\vec{v}')?.type).toBe('VECTOR');
      expect(parseLatexToVisualTemplate('\\overline{AB}')?.type).toBe('SEGMENT');
      expect(parseLatexToVisualTemplate('\\overrightarrow{AB}')?.type).toBe('RAY');
      expect(parseLatexToVisualTemplate('\\widehat{ABC}')?.type).toBe('ANGLE_HAT');
      expect(parseLatexToVisualTemplate('\\bar{x}')?.type).toBe('MEAN_BAR');
      expect(parseLatexToVisualTemplate('P(A \\mid B)')?.type).toBe('COND_PROB');

      const rightLim = parseLatexToVisualTemplate('\\lim_{x \\to 2^{+}} f(x)');
      expect(rightLim?.type).toBe('LIMIT_RIGHT');
      expect(rightLim?.slots[0].value).toBe('2');

      const leftLim = parseLatexToVisualTemplate('\\lim_{x \\to -1^{-}} g(x)');
      expect(leftLim?.type).toBe('LIMIT_LEFT');
      expect(leftLim?.slots[0].value).toBe('-1');

      // Bare one-sided limit atom preserves empty expr slot without injecting duplicate f(x)
      const bareRightLim = parseLatexToVisualTemplate('\\lim_{x \\to 2^{+}}');
      expect(bareRightLim?.type).toBe('LIMIT_RIGHT');
      expect(bareRightLim?.slots[0].value).toBe('2');
      expect(bareRightLim?.slots[1].value).toBe('');

      // Nested / compound expressions preserve their OUTER enclosing template
      expect(parseLatexToVisualTemplate('\\lfloor \\frac{x}{2} \\rfloor')?.type).toBe('FLOOR');
      expect(parseLatexToVisualTemplate('\\lceil \\sqrt{x} \\rceil')?.type).toBe('CEIL');
      expect(parseLatexToVisualTemplate('\\lim_{x \\to 2^{+}} \\frac{1}{x-2}')?.type).toBe('LIMIT_RIGHT');
      expect(parseLatexToVisualTemplate('\\lim_{x \\to \\pi/2^{-}} \\tan(x)')?.type).toBe('LIMIT_LEFT');
      expect(parseLatexToVisualTemplate('\\log_{2}(\\frac{x}{3})')?.type).toBe('LOG');
      expect(parseLatexToVisualTemplate('\\log_{2}(f(x))')?.slots[1].value).toBe('f(x)');
      expect(parseLatexToVisualTemplate('P(A \\cap B \\mid C)')?.type).toBe('COND_PROB');
      expect(parseLatexToVisualTemplate('P((A \\cup B) \\mid C)')?.type).toBe('COND_PROB');
      expect(parseLatexToVisualTemplate('\\frac{\\binom{n}{r}}{2!}')?.type).toBe('FRACTION');

      // Visual Unicode parsing
      const visualSyms = parseMathSymbolsFromText('احسب ⁵P₂ + ⁶C₃ + ⌊x⌋ + ⌈y⌉ + P(A|B)');
      expect(visualSyms.map((s) => s.type)).toEqual([
        'PERMUTATION',
        'COMBINATION',
        'FLOOR',
        'CEIL',
        'COND_PROB'
      ]);

      // toVisualMath conversions
      expect(toVisualMath('\\not\\subset')).toBe('⊄');
      expect(toVisualMath('\\binom{5}{2}')).toBe('C(5,2)');
      expect(toVisualMath('{}^{5}P_{2}')).toBe('⁵P₂');
      expect(toVisualMath('{}^{n}C_{r}')).toBe('ⁿCᵣ');
      expect(toVisualMath('\\lfloor x \\rfloor')).toBe('⌊x⌋');
      expect(toVisualMath('\\lceil x \\rceil')).toBe('⌈x⌉');
      expect(toVisualMath('\\frac{d^{2}y}{dx^{2}}')).toBe('d²y/dx²');
      expect(toVisualMath('\\lim_{x \\to a^{+}} f(x)')).toBe('lim(x→a⁺) f(x)');
      expect(toVisualMath('\\lim_{x \\to a^{-}} f(x)')).toBe('lim(x→a⁻) f(x)');
      expect(toVisualMath('\\bar{x}')).toBe('x\u0304');
      expect(toVisualMath('P(A \\mid B)')).toBe('P(A|B)');
      expect(toVisualMath('\\widehat{ABC}')).toBe('∠ABC');
    });

    it('should provide empty-box custom exponent keys (□^□ and ^□) across BASIC, ALGEBRA, and quick bar for any exponent', () => {
      fixture.componentRef.setInput('targetInput', inputEl);
      fixture.componentRef.setInput('isOpen', true);
      fixture.detectChanges();

      // 1. Visible immediately in BASIC tab & quick bar with zero KaTeX errors
      const hostEl: HTMLElement = fixture.nativeElement;
      const basicCustomPower = MATH_KEYBOARD_KEYS.find(
        (k) => k.category === 'BASIC' && k.label === '□^□' && k.templateType === 'POWER'
      );
      const algebraCustomPower = MATH_KEYBOARD_KEYS.find(
        (k) => k.category === 'ALGEBRA' && k.label === '□^□' && k.templateType === 'POWER'
      );
      const algebraBareExp = MATH_KEYBOARD_KEYS.find(
        (k) => k.category === 'ALGEBRA' && k.label === '^□' && k.templateType === 'POWER'
      );
      expect(basicCustomPower).toBeTruthy();
      expect(algebraCustomPower).toBeTruthy();
      expect(algebraBareExp).toBeTruthy();
      expect(algebraBareExp?.initialSlotIndex).toBe(1);

      const quickBtn = hostEl.querySelector('[data-testid="math-kbd-quick-custom-power-btn"]') as HTMLButtonElement | null;
      expect(quickBtn).toBeTruthy();
      quickBtn!.click();
      fixture.detectChanges();

      // 2. Opens POWER template with empty base & exponent slots and calculator-style visual boxes
      expect(component.activeVisualTemplate()?.type).toBe('POWER');
      expect(component.activeVisualTemplate()?.slots[0].value).toBe('');
      expect(component.activeVisualTemplate()?.slots[1].value).toBe('');
      expect(component.activeVisualTemplate()?.activeSlotIndex).toBe(0);
      expect(hostEl.querySelector('[data-testid="power-base-input"]')).toBeTruthy();
      expect(hostEl.querySelector('[data-testid="power-exp-input"]')).toBeTruthy();
      expect(hostEl.querySelectorAll('.katex-error').length).toBe(0);

      // 3. Typing any base + custom multi-char / negative / algebraic exponent
      component.insertNumeric('2');
      component.nextSlot();
      component.insertSymbol('2x+1');
      expect(component.templateKaTeXPreview()).toBe('2^{2x+1}');
      component.applyVisualTemplate();
      expect(inputEl.value).toBe('2^{2x+1}');

      // 4. Tapping ^□ focuses exponent slot directly so teacher can attach any exponent to already-typed text
      inputEl.value = '(x+1)';
      inputEl.selectionStart = inputEl.value.length;
      inputEl.selectionEnd = inputEl.value.length;
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      component.selectCategory('ALGEBRA');
      fixture.detectChanges();
      expect(hostEl.querySelectorAll('.katex-error').length).toBe(0);

      component.insertSymbol('{}^{n}', 0, 'POWER', undefined, 1);
      expect(component.activeVisualTemplate()?.type).toBe('POWER');
      expect(component.activeVisualTemplate()?.activeSlotIndex).toBe(1);
      component.insertSymbol('-4');
      expect(component.templateKaTeXPreview()).toBe('{}^{-4}');
      component.applyVisualTemplate();
      expect(inputEl.value).toBe('(x+1){}^{-4}');

      // 5. Double-superscript safety on nested power base (a² raised to 3)
      component.openVisualTemplate('POWER');
      component.updateSlotValue(0, 'a²');
      component.updateSlotValue(1, '3');
      expect(component.templateKaTeXPreview()).toBe('{a^{2}}^{3}');

      // 6. Round-trip parsing of standalone custom exponent without colliding with nPr / nCr
      const parsedExp = parseLatexToVisualTemplate('{}^{2x+1}');
      expect(parsedExp?.type).toBe('POWER');
      expect(parsedExp?.slots[0].value).toBe('');
      expect(parsedExp?.slots[1].value).toBe('2x+1');
      expect(parseLatexToVisualTemplate('{}^{5}P_{2}')?.type).toBe('PERMUTATION');
      expect(parseLatexToVisualTemplate('{}^{5}C_{2}')?.type).toBe('COMBINATION');
    });
  });
});
