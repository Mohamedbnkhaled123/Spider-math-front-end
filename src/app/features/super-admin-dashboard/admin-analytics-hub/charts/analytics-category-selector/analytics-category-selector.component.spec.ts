import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AnalyticsCategorySelectorComponent } from './analytics-category-selector.component';

describe('AnalyticsCategorySelectorComponent', () => {
  let fixture: ComponentFixture<AnalyticsCategorySelectorComponent>;
  let component: AnalyticsCategorySelectorComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AnalyticsCategorySelectorComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AnalyticsCategorySelectorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('selectedWidgets', new Set());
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
