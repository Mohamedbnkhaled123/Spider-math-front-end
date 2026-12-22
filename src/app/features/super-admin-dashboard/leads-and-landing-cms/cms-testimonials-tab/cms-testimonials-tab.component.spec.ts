import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CmsTestimonialsTabComponent } from './cms-testimonials-tab.component';

describe('CmsTestimonialsTabComponent', () => {
  let fixture: ComponentFixture<CmsTestimonialsTabComponent>;
  let component: CmsTestimonialsTabComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CmsTestimonialsTabComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CmsTestimonialsTabComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('testimonials', []);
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
