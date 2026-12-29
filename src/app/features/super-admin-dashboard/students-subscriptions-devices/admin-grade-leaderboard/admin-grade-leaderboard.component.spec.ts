import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { StudentAdminSummary } from '../students-subscriptions-devices.models';
import { AdminGradeLeaderboardComponent } from './admin-grade-leaderboard.component';

function makeStudent(idx: number, overrides: Partial<StudentAdminSummary> = {}): StudentAdminSummary {
  return {
    id: `stu-${idx}`,
    name: `طالب رقم ${idx} محمد أحمد عبدالله`,
    role: 'STUDENT',
    haCode: `HA${1000 + idx}`,
    email: `s${idx}@example.com`,
    curriculum: 'EGYPTIAN',
    gradeLevel: 'SEC_3',
    hasActiveSubscription: true,
    subscriptionStatus: 'ACTIVE',
    totalXp: idx * 100,
    approvedDevices: 1,
    isLocked: false,
    isLeaderboardHidden: false,
    isArchived: false,
    ...overrides
  };
}

describe('AdminGradeLeaderboardComponent', () => {
  let fixture: ComponentFixture<AdminGradeLeaderboardComponent>;
  let component: AdminGradeLeaderboardComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminGradeLeaderboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminGradeLeaderboardComponent);
    component = fixture.componentInstance;
  });

  it('ranks non-archived students by XP desc, shows Top 6 + Show All, and excludes archived/parents', () => {
    const students: StudentAdminSummary[] = [
      ...Array.from({ length: 8 }, (_, i) => makeStudent(i + 1)),
      makeStudent(99, { name: 'طالب مؤرشف', isArchived: true, totalXp: 9999 }),
      makeStudent(100, { name: 'ولي أمر', role: 'PARENT', totalXp: 8888 }),
      makeStudent(50, { name: 'طالب مخفي', isLeaderboardHidden: true, totalXp: 550 })
    ];

    fixture.componentRef.setInput('students', students);
    fixture.componentRef.setInput('selectedCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('selectedGrade', 'SEC_3');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    // Collapsed header previews #1 leader (800 XP, excluding archived 9999 and parent 8888)
    expect(el.textContent).toContain('طالب رقم 8 محمد أحمد عبدالله');
    expect(el.textContent).toContain('800 XP');
    expect(el.textContent).not.toContain('طالب مؤرشف');
    expect(el.textContent).not.toContain('ولي أمر');

    // Expand leaderboard
    (el.querySelector('[data-testid="admin-leaderboard-toggle-btn"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const topRows = el.querySelectorAll('[data-testid="admin-leaderboard-row"]');
    expect(topRows.length).toBe(6);
    expect(topRows[0]?.textContent).toContain('800');
    expect(topRows[0]?.textContent).toContain('طالب رقم 8 محمد أحمد عبدالله');
    expect(el.querySelector('[data-testid="admin-leaderboard-hidden-badge"]')).toBeTruthy();

    // Expand to show all 9 eligible students
    (el.querySelector('[data-testid="admin-leaderboard-show-all-btn"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelectorAll('[data-testid="admin-leaderboard-row"]').length).toBe(9);
  });

  it('emits studentSelected when clicking a ranked student row', () => {
    const s1 = makeStudent(1, { totalXp: 300 });
    const emitted: StudentAdminSummary[] = [];
    component.studentSelected.subscribe((s) => emitted.push(s));

    fixture.componentRef.setInput('students', [s1]);
    fixture.componentRef.setInput('selectedCurriculum', 'EGYPTIAN');
    fixture.componentRef.setInput('selectedGrade', 'SEC_3');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('[data-testid="admin-leaderboard-toggle-btn"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('[data-testid="admin-leaderboard-row"]') as HTMLButtonElement).click();

    expect(emitted).toEqual([s1]);
  });
});
