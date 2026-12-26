import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { QuestionStemHighlighterComponent } from './question-stem-highlighter.component';

describe('QuestionStemHighlighterComponent', () => {
  let fixture: ComponentFixture<QuestionStemHighlighterComponent>;
  let component: QuestionStemHighlighterComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QuestionStemHighlighterComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(QuestionStemHighlighterComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render without throwing', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should render app-math-formula directly without word splitting when highlighter is inactive and no highlights exist', () => {
    fixture.componentRef.setInput('text', 'مجموع زوايا المثلث يساوي $180^\\circ$ دائماً');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="exam-stem-word"]').length).toBe(0);
    expect(el.querySelector('app-math-formula')).toBeTruthy();
    expect(el.textContent).toContain('180');
  });

  it('should preserve bidi-isolate and avoid unconditional padding when highlighter is enabled', () => {
    fixture.componentRef.setInput('text', 'قياس الزاوية $180^\\circ$');
    fixture.detectChanges();

    const toggleBtn = fixture.nativeElement.querySelector(
      '[data-testid="exam-highlighter-toggle-btn"]'
    ) as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();

    const words = fixture.nativeElement.querySelectorAll(
      '[data-testid="exam-stem-word"]'
    ) as NodeListOf<HTMLElement>;
    expect(words.length).toBeGreaterThan(0);
    expect(words[0].classList.contains('px-0.5')).toBeFalse();

    const mathEl = fixture.nativeElement.querySelector(
      '[data-testid="exam-stem-math"]'
    ) as HTMLElement;
    expect(mathEl).toBeTruthy();
    expect(mathEl.classList.contains('bidi-isolate')).toBeTrue();
    expect(mathEl.classList.contains('inline-block')).toBeTrue();
  });

  it('should keep pure-English single-line and multiline stems with U+061C/U+202E strictly LTR in both inactive and active highlighter modes inside a dir="rtl" shell', () => {
    const rtlWrapper = document.createElement('div');
    rtlWrapper.setAttribute('dir', 'rtl');
    rtlWrapper.style.width = '360px';
    document.body.appendChild(rtlWrapper);

    try {
      rtlWrapper.appendChild(fixture.nativeElement);

      const englishWithAlmAndRlo =
        'Find \u061Cthe value of $2x - 5 = 9$\n\u202ETherefore,\u202C $x = 7$.\u061C';
      fixture.componentRef.setInput('text', englishWithAlmAndRlo);
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const heading = el.querySelector('[data-testid="exam-question-text"]') as HTMLElement;
      expect(component.stemDir()).toBe('ltr');
      expect(heading.getAttribute('dir')).toBe('ltr');
      expect(getComputedStyle(heading).direction).toBe('ltr');

      const inactiveClone = heading.cloneNode(true) as HTMLElement;
      inactiveClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      expect(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C\uFEFF]/.test(inactiveClone.textContent || '')).toBeFalse();

      // Enable highlighter mode and verify tokenized words + math stay strictly LTR with zero bidi controls
      const toggleBtn = el.querySelector('[data-testid="exam-highlighter-toggle-btn"]') as HTMLButtonElement;
      toggleBtn.click();
      fixture.detectChanges();

      expect(component.stemDir()).toBe('ltr');
      expect(heading.getAttribute('dir')).toBe('ltr');
      const words = Array.from(el.querySelectorAll('[data-testid="exam-stem-word"]')) as HTMLElement[];
      const maths = Array.from(el.querySelectorAll('[data-testid="exam-stem-math"]')) as HTMLElement[];
      expect(words.length).toBeGreaterThanOrEqual(5);
      expect(maths.length).toBe(2);
      expect(words[0].textContent).toBe('Find');
      expect(words[0].getBoundingClientRect().left).toBeLessThan(maths[0].getBoundingClientRect().left);

      const activeClone = heading.cloneNode(true) as HTMLElement;
      activeClone.querySelectorAll('.katex-mathml').forEach((n) => n.remove());
      expect(/[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C\uFEFF]/.test(activeClone.textContent || '')).toBeFalse();
    } finally {
      rtlWrapper.remove();
    }
  });
});
