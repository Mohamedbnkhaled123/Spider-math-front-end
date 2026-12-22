import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CmsShowcasedUnitsTabComponent } from './cms-showcased-units-tab.component';

describe('CmsShowcasedUnitsTabComponent', () => {
  let fixture: ComponentFixture<CmsShowcasedUnitsTabComponent>;
  let component: CmsShowcasedUnitsTabComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CmsShowcasedUnitsTabComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CmsShowcasedUnitsTabComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('allUnits', []);
    fixture.componentRef.setInput('selectedUnitIds', []);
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
