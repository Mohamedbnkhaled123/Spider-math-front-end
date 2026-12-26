import { Component, ChangeDetectionStrategy, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MathFormulaComponent } from './math-formula.component';
import { serializeSelectionRangeWithMathTokens } from '../../utils/question-copy.util';

interface IDakaahliaQuestionFixture {
  order: number;
  textAr: string;
  options: string[];
  correctOptionIndex: number;
  explanationAr: string;
}

const BIDI_CONTROL_RE = /[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C\uFEFF]/;

const DAKAAHLIA_26_QUESTIONS: readonly IDakaahliaQuestionFixture[] = [
  {
    order: 1,
    textAr: 'If the two roots of $3x^2 - 5x + (a - 4) = 0$ have opposite signs, then $a \\in$ ......',
    options: ['$(4, \\infty)$', '$[4, \\infty)$', '$(-\\infty, 4]$', '$(-\\infty, 4)$'],
    correctOptionIndex: 3,
    explanationAr:
      'Step 1: Two real roots have opposite signs if and only if their product is strictly negative: $\\frac{c}{a} < 0$ (which automatically guarantees $\\Delta > 0$).\n' +
      'Step 2: Substitute $a = 3$ a\u202End $c = a - 4$: $\\frac{a-4}{3} < 0 \\Rightarrow a - 4 < 0 \\Rightarrow a < 4$.\n' +
      'Step 3: \u202ETherefore,\u202C $a \\in (-\\infty, 4)$.'
  },
  {
    order: 2,
    textAr:
      'Find the value of: $(1 + i)(1 + i^2)(1 + i^3)(1 + i^4)\n\\dots (1 + i^{99})(1 + i^{100})$ =......',
    options: ['$1$', '$2$', '$0$', '$2^{100}$'],
    correctOptionIndex: 2,
    explanationAr:
      'Step 1: Evaluate the second factor: since $i^2 = -1$, we have $1 + i^2 = 1 - 1 = 0$.\n' +
      '\u202EStep 2: Since one factor in the product equals 0, the entire product equals 0.'
  },
  ...Array.from({ length: 24 }, (_, idx): IDakaahliaQuestionFixture => {
    const num = idx + 3;
    const isEven = num % 2 === 0;
    return {
      order: num,
      textAr: isEven
        ? `Question ${num}: Find $\\tan A + \\tan C$ when $A + C = 180^\\circ$ and $x = ${num}$.`
        : `Question ${num}: The periodic function $f(\\theta) = ${num}\\sin 4\\theta$ has period ......`,
      options: [`$\\frac{\\pi}{${num}}$`, `$\\frac{\\pi}{2}$`, `$0$`, `$${num}$`],
      correctOptionIndex: isEven ? 2 : 1,
      explanationAr:
        `Step 1: Apply the identity for problem ${num} with $k = ${num}$.\n` +
        `\u202EStep 2: Simplify using standard algebra and verify the final answer is $${isEven ? '0' : '\\frac{\\pi}{2}'}$.\u200F`
    };
  })
];

@Component({
  selector: 'app-dakaahlia-rtl-host-test',
  standalone: true,
  imports: [MathFormulaComponent],
  template: `
    <div dir="rtl" class="dakaahlia-mobile-shell" style="width: 360px; font-size: 12px; font-family: sans-serif;">
      @for (q of questions(); track q.order) {
        <article class="dakaahlia-q-card" [attr.data-q-order]="q.order">
          <div class="dakaahlia-q-stem">
            <app-math-formula [text]="q.textAr" [block]="true" />
          </div>
          <div class="dakaahlia-q-options">
            @for (opt of q.options; track $index) {
              <div class="dakaahlia-q-opt">
                <app-math-formula [text]="opt" />
              </div>
            }
          </div>
          <div class="dakaahlia-q-solution">
            <app-math-formula [text]="q.explanationAr" [block]="true" />
          </div>
        </article>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
class DakaahliaRtlHostTestComponent {
  readonly questions = signal<readonly IDakaahliaQuestionFixture[]>(DAKAAHLIA_26_QUESTIONS);
}

describe('Dakaahlia.a 26-Question Real Chrome DOM Rendering Simulation', () => {
  let fixture: ComponentFixture<DakaahliaRtlHostTestComponent>;
  let hostEl: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DakaahliaRtlHostTestComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(DakaahliaRtlHostTestComponent);
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);
    fixture.detectChanges();
  });

  afterEach(() => {
    hostEl.remove();
  });

  it('should render all 26 English questions and step-by-step solutions cleanly LTR inside a 360px RTL Arabic shell with zero RLO, zero raw $, and zero KaTeX errors', () => {
    const cards = Array.from(hostEl.querySelectorAll('.dakaahlia-q-card')) as HTMLElement[];
    expect(cards.length).toBe(26);

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const qNum = i + 1;

      expect(card.querySelectorAll('.katex-error').length).toBe(0);

      const visibleClone = card.cloneNode(true) as HTMLElement;
      visibleClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      const visibleText = visibleClone.textContent || '';

      expect(BIDI_CONTROL_RE.test(visibleText))
        .withContext(`Q${qNum} must contain zero Unicode bidi control characters`)
        .toBeFalse();
      expect(visibleText)
        .withContext(`Q${qNum} must never leak raw $`)
        .not.toContain('$');
      expect(visibleText)
        .withContext(`Q${qNum} must never leak raw \\text`)
        .not.toContain('\\text');

      // Stem and every step-by-step solution line must be strictly LTR & left-aligned inside the dir="rtl" shell
      const stemLines = Array.from(
        card.querySelectorAll('.dakaahlia-q-stem .math-formula-line')
      ) as HTMLElement[];
      expect(stemLines.length).toBeGreaterThan(0);
      for (const line of stemLines) {
        expect(line.getAttribute('dir')).toBe('ltr');
        const cs = getComputedStyle(line);
        expect(cs.direction).toBe('ltr');
        expect(cs.textAlign).toBe('left');
      }

      const solLines = Array.from(
        card.querySelectorAll('.dakaahlia-q-solution .math-formula-line')
      ) as HTMLElement[];
      expect(solLines.length).toBeGreaterThanOrEqual(2);
      for (const line of solLines) {
        expect(line.getAttribute('dir')).toBe('ltr');
        const cs = getComputedStyle(line);
        expect(cs.direction).toBe('ltr');
        expect(cs.textAlign).toBe('left');
      }
    }

    // Geometry check on Q1 Step 2 and Step 3: text starts on the left and flows strictly left-to-right
    const q1SolLines = Array.from(
      cards[0].querySelectorAll('.dakaahlia-q-solution .math-formula-line')
    ) as HTMLElement[];
    expect(q1SolLines.length).toBe(3);
    const step2Tokens = Array.from(q1SolLines[1].children) as HTMLElement[];
    expect(step2Tokens.length).toBeGreaterThanOrEqual(3);
    // "Step 2: Substitute " (index 0) must sit to the LEFT of "$a = 3$" (index 1)
    expect(step2Tokens[0].getBoundingClientRect().left).toBeLessThan(
      step2Tokens[1].getBoundingClientRect().left
    );

    // Q2 multiline formula rendered as ONE KaTeX expression and Step 2 un-reversed
    const q2StemKatex = cards[1].querySelectorAll('.dakaahlia-q-stem .katex');
    expect(q2StemKatex.length).toBe(1);
    const q2SolLines = Array.from(
      cards[1].querySelectorAll('.dakaahlia-q-solution .math-formula-line')
    ) as HTMLElement[];
    expect(q2SolLines[1].textContent).toBe(
      'Step 2: Since one factor in the product equals 0, the entire product equals 0.'
    );
  });

  it('should preserve line breaks and math tokens cleanly when copying across multiline .math-formula-line blocks', () => {
    const q1SolutionEl = hostEl.querySelector(
      '.dakaahlia-q-card[data-q-order="1"] .dakaahlia-q-solution'
    ) as HTMLElement;
    expect(q1SolutionEl).toBeTruthy();

    const range = document.createRange();
    range.selectNodeContents(q1SolutionEl);
    const serialized = serializeSelectionRangeWithMathTokens(range);

    expect(serialized).toBeTruthy();
    expect(serialized?.hasMathTokens).toBeTrue();
    expect(BIDI_CONTROL_RE.test(serialized?.rawText || '')).toBeFalse();
    expect(serialized?.rawText).toContain('Step 1:');
    expect(serialized?.rawText).toContain('\nStep 2:');
    expect(serialized?.rawText).toContain('\nStep 3:');
    expect(serialized?.rawText).toContain('$\\frac{c}{a} < 0$');
  });

  it('should keep English questions and multiline pure-math solutions containing ALM (U+061C) strictly LTR inside the 360px RTL shell', () => {
    fixture.componentInstance.questions.set([
      {
        order: 99,
        textAr: 'Find \u061Cthe roots of $x^2 - 4 = 0$\u061C',
        options: ['\u061C$x = \\pm 2$', '\u061C$x = 4$', '\u061C$x = 0$', '\u061C$x = 1$'],
        correctOptionIndex: 0,
        explanationAr:
          'Step 1: \u061CFactor the difference of squares:\n' +
          '$(x - 2)(x + 2) = 0$\n' +
          '1) $x = 2$\n' +
          'Step 2: \u202ETherefore,\u202C $x = \\pm 2$.\u061C'
      }
    ]);
    fixture.detectChanges();

    const card = hostEl.querySelector('.dakaahlia-q-card[data-q-order="99"]') as HTMLElement;
    expect(card).toBeTruthy();
    expect(card.querySelectorAll('.katex-error').length).toBe(0);

    const visibleClone = card.cloneNode(true) as HTMLElement;
    visibleClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
    expect(BIDI_CONTROL_RE.test(visibleClone.textContent || '')).toBeFalse();

    const stemLines = Array.from(card.querySelectorAll('.dakaahlia-q-stem .math-formula-line')) as HTMLElement[];
    expect(stemLines.length).toBe(1);
    expect(stemLines[0].getAttribute('dir')).toBe('ltr');
    expect(getComputedStyle(stemLines[0]).direction).toBe('ltr');
    expect(getComputedStyle(stemLines[0]).textAlign).toBe('left');

    const solLines = Array.from(card.querySelectorAll('.dakaahlia-q-solution .math-formula-line')) as HTMLElement[];
    expect(solLines.length).toBe(4);
    for (const line of solLines) {
      expect(line.getAttribute('dir')).toBe('ltr');
      const cs = getComputedStyle(line);
      expect(cs.direction).toBe('ltr');
      expect(cs.textAlign).toBe('left');
    }

    // Pure-math line 2 sits on the left half of the 360px RTL mobile shell
    const pureMathLineRect = solLines[1].getBoundingClientRect();
    const pureMathToken = solLines[1].querySelector('.math-katex-token') as HTMLElement;
    expect(pureMathToken.getBoundingClientRect().left).toBeLessThan(
      pureMathLineRect.left + pureMathLineRect.width / 2
    );
  });
});
