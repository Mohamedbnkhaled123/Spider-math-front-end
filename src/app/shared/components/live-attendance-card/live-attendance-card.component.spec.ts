import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_LIVE_ATTENDANCE_SUMMARY } from '../../../testing/component-spec-fixtures.util';
import { LiveAttendanceCardComponent } from './live-attendance-card.component';

describe('LiveAttendanceCardComponent', () => {
  let fixture: ComponentFixture<LiveAttendanceCardComponent>;
  let component: LiveAttendanceCardComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LiveAttendanceCardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LiveAttendanceCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('summary', MOCK_LIVE_ATTENDANCE_SUMMARY);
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
