import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SubmissionAnswersInspectorModalComponent } from './submission-answers-inspector-modal.component';

describe('SubmissionAnswersInspectorModalComponent', () => {
  let fixture: ComponentFixture<SubmissionAnswersInspectorModalComponent>;
  let component: SubmissionAnswersInspectorModalComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SubmissionAnswersInspectorModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SubmissionAnswersInspectorModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', false);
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
