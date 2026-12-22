import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { StudentsDirectoryListComponent } from './students-directory-list.component';

describe('StudentsDirectoryListComponent', () => {
  let fixture: ComponentFixture<StudentsDirectoryListComponent>;
  let component: StudentsDirectoryListComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentsDirectoryListComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StudentsDirectoryListComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('students', []);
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
