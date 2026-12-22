import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { CurriculumGradesStore } from '../services/curriculum-grades.store';
import { ActiveGradesManagerComponent } from './active-grades-manager.component';

describe('ActiveGradesManagerComponent', () => {
  let fixture: ComponentFixture<ActiveGradesManagerComponent>;
  let component: ActiveGradesManagerComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActiveGradesManagerComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), CurriculumGradesStore]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ActiveGradesManagerComponent);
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
