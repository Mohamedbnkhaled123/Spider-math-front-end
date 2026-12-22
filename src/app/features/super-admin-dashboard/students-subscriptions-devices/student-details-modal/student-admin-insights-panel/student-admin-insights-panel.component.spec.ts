import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { StudentAdminInsightsPanelComponent } from './student-admin-insights-panel.component';

describe('StudentAdminInsightsPanelComponent', () => {
  let fixture: ComponentFixture<StudentAdminInsightsPanelComponent>;
  let component: StudentAdminInsightsPanelComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentAdminInsightsPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StudentAdminInsightsPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('studentId', '507f1f77bcf86cd799439011');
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
