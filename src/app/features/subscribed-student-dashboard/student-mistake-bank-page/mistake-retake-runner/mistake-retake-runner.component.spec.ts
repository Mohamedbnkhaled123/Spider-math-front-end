import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_MISTAKE_SESSION } from '../../../../testing/component-spec-fixtures.util';
import { MistakeRetakeRunnerComponent } from './mistake-retake-runner.component';

describe('MistakeRetakeRunnerComponent', () => {
  let fixture: ComponentFixture<MistakeRetakeRunnerComponent>;
  let component: MistakeRetakeRunnerComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MistakeRetakeRunnerComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MistakeRetakeRunnerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('session', MOCK_MISTAKE_SESSION);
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
