import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_PLACEMENT_RESULT } from '../../../../testing/component-spec-fixtures.util';
import { PlacementResultReportComponent } from './placement-result-report.component';

describe('PlacementResultReportComponent', () => {
  let fixture: ComponentFixture<PlacementResultReportComponent>;
  let component: PlacementResultReportComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlacementResultReportComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlacementResultReportComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('studentName', 'أحمد علي');
    fixture.componentRef.setInput('result', MOCK_PLACEMENT_RESULT);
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
