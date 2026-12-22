import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_CHILD_ACADEMIC_REPORT } from '../../../../testing/component-spec-fixtures.util';
import { ParentInsightsPanelComponent } from './parent-insights-panel.component';

describe('ParentInsightsPanelComponent', () => {
  let fixture: ComponentFixture<ParentInsightsPanelComponent>;
  let component: ParentInsightsPanelComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ParentInsightsPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ParentInsightsPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('report', MOCK_CHILD_ACADEMIC_REPORT);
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
