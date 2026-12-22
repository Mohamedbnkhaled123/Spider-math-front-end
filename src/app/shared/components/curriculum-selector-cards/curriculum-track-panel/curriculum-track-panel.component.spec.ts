import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_CURRICULUM_UI_CARD, MOCK_GULF_COUNTRY } from '../../../../testing/component-spec-fixtures.util';
import { CurriculumTrackPanelComponent } from './curriculum-track-panel.component';

describe('CurriculumTrackPanelComponent', () => {
  let fixture: ComponentFixture<CurriculumTrackPanelComponent>;
  let component: CurriculumTrackPanelComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CurriculumTrackPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CurriculumTrackPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('selectedCurriculum', MOCK_CURRICULUM_UI_CARD);
    fixture.componentRef.setInput('selectedCurriculumCode', 'EGYPTIAN');
    fixture.componentRef.setInput('activeGulfCountry', MOCK_GULF_COUNTRY);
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
