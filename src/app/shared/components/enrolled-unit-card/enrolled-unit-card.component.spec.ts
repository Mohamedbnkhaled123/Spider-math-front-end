import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_ENROLLED_UNIT_CARD } from '../../../testing/component-spec-fixtures.util';
import { EnrolledUnitCardComponent } from './enrolled-unit-card.component';

describe('EnrolledUnitCardComponent', () => {
  let fixture: ComponentFixture<EnrolledUnitCardComponent>;
  let component: EnrolledUnitCardComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EnrolledUnitCardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EnrolledUnitCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('unit', MOCK_ENROLLED_UNIT_CARD);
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
