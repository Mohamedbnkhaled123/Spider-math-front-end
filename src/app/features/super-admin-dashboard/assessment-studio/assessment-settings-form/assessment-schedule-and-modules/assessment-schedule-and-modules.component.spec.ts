import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_ASSESSMENT_SETTINGS } from '../../../../../testing/component-spec-fixtures.util';
import { AssessmentScheduleAndModulesComponent } from './assessment-schedule-and-modules.component';

describe('AssessmentScheduleAndModulesComponent', () => {
  let fixture: ComponentFixture<AssessmentScheduleAndModulesComponent>;
  let component: AssessmentScheduleAndModulesComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentScheduleAndModulesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssessmentScheduleAndModulesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('formValue', MOCK_ASSESSMENT_SETTINGS);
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
