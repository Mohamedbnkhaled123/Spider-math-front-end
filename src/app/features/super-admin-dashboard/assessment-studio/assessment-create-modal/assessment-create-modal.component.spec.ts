import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_ASSESSMENT_SETTINGS } from '../../../../testing/component-spec-fixtures.util';
import { AssessmentCreateModalComponent } from './assessment-create-modal.component';

describe('AssessmentCreateModalComponent', () => {
  let fixture: ComponentFixture<AssessmentCreateModalComponent>;
  let component: AssessmentCreateModalComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentCreateModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AssessmentCreateModalComponent);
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
