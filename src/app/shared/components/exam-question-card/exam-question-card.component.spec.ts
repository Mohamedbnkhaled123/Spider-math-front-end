import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ExamQuestionCardComponent } from './exam-question-card.component';

describe('ExamQuestionCardComponent', () => {
  let fixture: ComponentFixture<ExamQuestionCardComponent>;
  let component: ExamQuestionCardComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExamQuestionCardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ExamQuestionCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('questionId', 'q_1');
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should render MCQ option images and zoom without selecting the option', () => {
    const selected: number[] = [];
    component.optionSelected.subscribe((idx) => selected.push(idx));

    fixture.componentRef.setInput('questionType', 'MCQ');
    fixture.componentRef.setInput('questionText', 'أي رسم يمثل دالة؟');
    fixture.componentRef.setInput('options', [
      { optionIndex: 0, text: '', imageUrl: 'https://cdn.example.com/opt_a.webp' },
      { optionIndex: 1, text: '', imageUrl: 'https://cdn.example.com/opt_b.webp' }
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const imgs = el.querySelectorAll('[data-testid="exam-mcq-option"] img');
    expect(imgs.length).toBe(2);
    expect(imgs[0].getAttribute('src')).toBe('https://cdn.example.com/opt_a.webp');

    const zoomBtn = el.querySelector('[data-testid="exam-mcq-option-image-zoom-btn"]') as HTMLButtonElement;
    expect(zoomBtn).toBeTruthy();
    zoomBtn.click();
    fixture.detectChanges();

    expect(selected.length).toBe(0);
    expect(component.enlargedImageUrl()).toBe('https://cdn.example.com/opt_a.webp');
  });
});
