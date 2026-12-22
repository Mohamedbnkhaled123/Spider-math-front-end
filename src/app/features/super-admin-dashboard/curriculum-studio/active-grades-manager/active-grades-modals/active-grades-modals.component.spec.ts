import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CurriculumGradesStore } from '../../services/curriculum-grades.store';
import { ActiveGradesModalsComponent } from './active-grades-modals.component';

describe('ActiveGradesModalsComponent', () => {
  let fixture: ComponentFixture<ActiveGradesModalsComponent>;
  let component: ActiveGradesModalsComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActiveGradesModalsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), CurriculumGradesStore]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ActiveGradesModalsComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.match(() => true);
  });

  it('should create and render without throwing', () => {
    expect(component).toBeTruthy();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement).toBeTruthy();
  });
});
