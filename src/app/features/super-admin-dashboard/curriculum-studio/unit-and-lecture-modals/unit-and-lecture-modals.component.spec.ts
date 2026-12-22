import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_UNIT_FORM, MOCK_LECTURE_FORM } from '../../../../testing/component-spec-fixtures.util';
import { UnitAndLectureModalsComponent } from './unit-and-lecture-modals.component';

describe('UnitAndLectureModalsComponent', () => {
  let fixture: ComponentFixture<UnitAndLectureModalsComponent>;
  let component: UnitAndLectureModalsComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UnitAndLectureModalsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UnitAndLectureModalsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('unitForm', MOCK_UNIT_FORM);
    fixture.componentRef.setInput('lectureForm', MOCK_LECTURE_FORM);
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
