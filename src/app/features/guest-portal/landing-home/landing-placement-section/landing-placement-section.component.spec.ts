import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_PLACEMENT_SECTION_COPY } from '../../../../testing/component-spec-fixtures.util';
import { LandingPlacementSectionComponent } from './landing-placement-section.component';

describe('LandingPlacementSectionComponent', () => {
  let fixture: ComponentFixture<LandingPlacementSectionComponent>;
  let component: LandingPlacementSectionComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LandingPlacementSectionComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(LandingPlacementSectionComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('sectionCopy', MOCK_PLACEMENT_SECTION_COPY);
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
