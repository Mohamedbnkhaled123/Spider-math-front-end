import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_LANDING_HEADER_COPY } from '../../../../testing/component-spec-fixtures.util';
import { LandingSchedulePricingComponent } from './landing-schedule-pricing.component';

describe('LandingSchedulePricingComponent', () => {
  let fixture: ComponentFixture<LandingSchedulePricingComponent>;
  let component: LandingSchedulePricingComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LandingSchedulePricingComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LandingSchedulePricingComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('scheduleCopy', MOCK_LANDING_HEADER_COPY);
    fixture.componentRef.setInput('pricingCopy', MOCK_LANDING_HEADER_COPY);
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
