import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CanvasEssayGradingModalComponent } from './canvas-essay-grading-modal.component';

describe('CanvasEssayGradingModalComponent', () => {
  let fixture: ComponentFixture<CanvasEssayGradingModalComponent>;
  let component: CanvasEssayGradingModalComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CanvasEssayGradingModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CanvasEssayGradingModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', false);
    fixture.componentRef.setInput('canvasZoom', 1);
    fixture.componentRef.setInput('canvasRotation', 0);
    fixture.componentRef.setInput('panX', 0);
    fixture.componentRef.setInput('panY', 0);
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
