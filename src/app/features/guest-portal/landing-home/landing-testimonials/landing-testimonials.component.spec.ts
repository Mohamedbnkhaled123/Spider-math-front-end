import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_TESTIMONIALS_COPY } from '../../../../testing/component-spec-fixtures.util';
import { LandingTestimonialsComponent } from './landing-testimonials.component';

describe('LandingTestimonialsComponent', () => {
  let fixture: ComponentFixture<LandingTestimonialsComponent>;
  let component: LandingTestimonialsComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LandingTestimonialsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LandingTestimonialsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('sectionCopy', MOCK_TESTIMONIALS_COPY);
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render with required inputs', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });
});
