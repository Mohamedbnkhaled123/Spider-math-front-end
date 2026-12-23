import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { StudentsDirectoryListComponent } from './students-directory-list.component';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';
import { StudentAdminSummary } from '../students-subscriptions-devices.models';
import { buildGradeFilterOptions } from '../students-grouping.util';

describe('StudentsDirectoryListComponent', () => {
  let fixture: ComponentFixture<StudentsDirectoryListComponent>;
  let component: StudentsDirectoryListComponent;
  let httpMock: HttpTestingController;
  let catalog: AdminCurriculumCatalogService;

  const customGradeStudent: StudentAdminSummary = {
    id: 'stu-custom-1',
    name: 'Anas Bassam',
    haCode: 'HA1003',
    role: 'STUDENT',
    curriculum: 'EGYPTIAN',
    gradeLevel: 'GRADE_CUSTOM',
    academicTerm: 'TERM_1',
    phone: '01000000001',
    parentPhone: '01000000002',
    email: 'anas@example.com',
    totalXp: 120,
    isLeaderboardHidden: false,
    subscriptionStatus: 'ACTIVE',
    hasActiveSubscription: true,
    approvedDevices: 1,
    isLocked: false,
    isOnline: false,
    lastSeenAt: null,
    isArchived: false
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentsDirectoryListComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    catalog = TestBed.inject(AdminCurriculumCatalogService);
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

  it('resolves live CMS Arabic title for custom grades instead of showing raw GRADE_CUSTOM', () => {
    const tracks = [
      {
        code: 'EGYPTIAN' as const,
        nameAr: 'المنهج المصري',
        nameEn: 'Egyptian Curriculum',
        grades: [
          {
            code: 'GRADE_CUSTOM',
            titleAr: 'تأسيس رياضيات خاص',
            titleEn: 'Math Foundation',
            isCustom: true
          }
        ]
      }
    ];
    catalog.curriculaTracks.set(tracks);
    fixture.componentRef.setInput('students', [customGradeStudent]);
    fixture.detectChanges();

    const htmlText = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(htmlText).toContain('تأسيس رياضيات خاص');
    expect(htmlText).not.toContain('GRADE_CUSTOM');

    const filterOpts = buildGradeFilterOptions([customGradeStudent], 'ALL', true, 'ALL', 'ALL', tracks);
    expect(filterOpts[0]?.label).toBe('تأسيس رياضيات خاص');
  });

  it('falls back to friendly Arabic label instead of raw GRADE_CUSTOM when custom grade is missing from CMS', () => {
    catalog.curriculaTracks.set([]);
    fixture.componentRef.setInput('students', [customGradeStudent]);
    fixture.detectChanges();

    const htmlText = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(htmlText).toContain('صف مخصص');
    expect(htmlText).not.toContain('GRADE_CUSTOM');
  });
});
