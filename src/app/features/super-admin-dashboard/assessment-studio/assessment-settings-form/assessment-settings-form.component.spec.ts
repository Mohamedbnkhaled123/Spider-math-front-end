import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_ASSESSMENT_SETTINGS } from '../../../../testing/component-spec-fixtures.util';
import { AssessmentSettingsFormComponent } from './assessment-settings-form.component';

describe('AssessmentSettingsFormComponent', () => {
  let fixture: ComponentFixture<AssessmentSettingsFormComponent>;
  let component: AssessmentSettingsFormComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentSettingsFormComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssessmentSettingsFormComponent);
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
