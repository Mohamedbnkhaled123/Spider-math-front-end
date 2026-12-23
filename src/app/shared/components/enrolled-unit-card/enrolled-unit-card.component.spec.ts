import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_ENROLLED_UNIT_CARD } from '../../../testing/component-spec-fixtures.util';
import { EnrolledUnitCardComponent } from './enrolled-unit-card.component';

describe('EnrolledUnitCardComponent', () => {
  let fixture: ComponentFixture<EnrolledUnitCardComponent>;
  let component: EnrolledUnitCardComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EnrolledUnitCardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EnrolledUnitCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('unit', MOCK_ENROLLED_UNIT_CARD);
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should hide watch rate bar and video icon for empty units', () => {
    fixture.componentRef.setInput('unit', {
      id: 'u_empty',
      titleAr: 'وحدة فارغة',
      titleEn: 'Empty Unit',
      watchPercentage: 0,
      completedLectures: 0,
      totalLectures: 0,
      totalQuizzes: 0,
      lectures: []
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="enrolled-unit-watch-rate"]')).toBeNull();
    expect(el.querySelector('[data-testid="enrolled-unit-lectures-count"]')?.textContent?.trim()).toBe('قريباً');
  });

  it('should render quiz count without watch rate bar for quiz-only units', () => {
    fixture.componentRef.setInput('unit', {
      id: 'u_quiz',
      titleAr: 'بنك اختبارات',
      titleEn: 'Quiz Bank',
      watchPercentage: 0,
      completedLectures: 0,
      totalLectures: 0,
      totalQuizzes: 4,
      accessScope: 'ASSESSMENTS_ONLY',
      lectures: []
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="enrolled-unit-watch-rate"]')).toBeNull();
    expect(el.querySelector('[data-testid="enrolled-unit-assessments-only-badge"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="enrolled-unit-lectures-count"]')?.textContent).toContain('4');
  });
});
