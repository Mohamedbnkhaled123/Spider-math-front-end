import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { StudentSubscriptionsModalComponent } from './student-subscriptions-modal.component';

describe('StudentSubscriptionsModalComponent', () => {
  let fixture: ComponentFixture<StudentSubscriptionsModalComponent>;
  let component: StudentSubscriptionsModalComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentSubscriptionsModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StudentSubscriptionsModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('activeSubscriptions', []);
    fixture.componentRef.setInput('matchingUnits', []);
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
