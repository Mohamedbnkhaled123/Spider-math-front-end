import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_HALL_OF_FAME_COPY } from '../../../../testing/component-spec-fixtures.util';
import { LandingHallOfFameComponent } from './landing-hall-of-fame.component';

describe('LandingHallOfFameComponent', () => {
  let fixture: ComponentFixture<LandingHallOfFameComponent>;
  let component: LandingHallOfFameComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LandingHallOfFameComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LandingHallOfFameComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('sectionCopy', MOCK_HALL_OF_FAME_COPY);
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
