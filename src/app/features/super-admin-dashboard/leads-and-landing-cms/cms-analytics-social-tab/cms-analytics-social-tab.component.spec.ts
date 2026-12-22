import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MOCK_CMS_CONFIG } from '../../../../testing/component-spec-fixtures.util';
import { CmsAnalyticsSocialTabComponent } from './cms-analytics-social-tab.component';

describe('CmsAnalyticsSocialTabComponent', () => {
  let fixture: ComponentFixture<CmsAnalyticsSocialTabComponent>;
  let component: CmsAnalyticsSocialTabComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CmsAnalyticsSocialTabComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CmsAnalyticsSocialTabComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('cms', MOCK_CMS_CONFIG);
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
