import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AdminCurriculumFilterBarComponent } from './admin-curriculum-filter-bar.component';

describe('AdminCurriculumFilterBarComponent', () => {
  let fixture: ComponentFixture<AdminCurriculumFilterBarComponent>;
  let component: AdminCurriculumFilterBarComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminCurriculumFilterBarComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminCurriculumFilterBarComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('selectedCurriculum', 'ALL');
    fixture.componentRef.setInput('selectedGrade', 'ALL');
    fixture.componentRef.setInput('selectedTerm', 'ALL');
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
