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
});
