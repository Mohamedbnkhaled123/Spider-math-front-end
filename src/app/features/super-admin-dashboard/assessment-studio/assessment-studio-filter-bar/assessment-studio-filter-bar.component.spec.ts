import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AssessmentStudioFilterBarComponent } from './assessment-studio-filter-bar.component';
import {
  buildAssessmentCategoryOptions,
  buildAssessmentUnitOptions,
  filterAssessmentsBySearchAndFacets,
  groupAssessments,
  normalizeAssessmentSearchText
} from '../assessment-studio-grouping.helper';
import { AssessmentItem } from '../assessment-studio.models';

function makeAssessment(overrides: Partial<AssessmentItem> & { id: string }): AssessmentItem {
  return {
    titleAr: 'كويز تجريبي',
    titleEn: 'Sample Quiz',
    curriculum: 'EGYPTIAN',
    gradeLevel: 'SEC_3',
    term: 'TERM_1',
    calculatorType: 'NONE',
    durationMinutes: 30,
    passPercentage: 60,
    maxAttempts: 1,
    totalPoints: 10,
    isPublished: true,
    isPlacementTest: false,
    assessmentType: 'QUIZ',
    submissionsCount: 0,
    questions: [],
    ...overrides
  };
}

describe('AssessmentStudioFilterBarComponent & grouping helpers', () => {
  let component: AssessmentStudioFilterBarComponent;
  let fixture: ComponentFixture<AssessmentStudioFilterBarComponent>;

  const items: AssessmentItem[] = [
    makeAssessment({
      id: 'a1',
      titleAr: 'اختبار الوحدة الأولى - الجبر',
      titleEn: 'Unit 1 Algebra Quiz',
      unitId: 'u1',
      unitTitle: 'الوحدة الأولى: الجبر',
      assessmentType: 'QUIZ'
    }),
    makeAssessment({
      id: 'a2',
      titleAr: 'واجب المعادلات',
      titleEn: 'Equations Homework',
      unitId: 'u1',
      unitTitle: 'الوحدة الأولى: الجبر',
      assessmentType: 'HOMEWORK'
    }),
    makeAssessment({
      id: 'a3',
      titleAr: 'امتحان شامل هندسة',
      titleEn: 'Geometry Comprehensive Exam',
      unitId: 'u2',
      unitTitle: 'الوحدة الثانية: الهندسة',
      assessmentType: 'COMPREHENSIVE_EXAM'
    }),
    makeAssessment({
      id: 'a4',
      titleAr: 'تحديد مستوى ثالثة ثانوي',
      titleEn: 'Grade 12 Placement',
      unitId: null,
      unitTitle: null,
      isPlacementTest: true,
      assessmentType: 'QUIZ'
    }),
    makeAssessment({
      id: 'a5',
      titleAr: 'كويز مراجعة عامة',
      titleEn: 'General Review Quiz',
      unitId: null,
      unitTitle: null,
      assessmentType: 'QUIZ'
    })
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssessmentStudioFilterBarComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(AssessmentStudioFilterBarComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('unitOptions', buildAssessmentUnitOptions(items));
    fixture.componentRef.setInput('categoryOptions', buildAssessmentCategoryOptions(items));
    fixture.componentRef.setInput('totalCount', items.length);
    fixture.componentRef.setInput('filteredCount', items.length);
    fixture.detectChanges();
  });

  it('normalizes Arabic alef, ta marbuta, and diacritics for search', () => {
    expect(normalizeAssessmentSearchText('إِخْتِبارُ الْجَبْرِ')).toBe('اختبار الجبر');
    expect(normalizeAssessmentSearchText('الثالثة')).toBe('الثالثه');
  });

  it('builds unit options including placement and unassigned buckets with counts', () => {
    const options = buildAssessmentUnitOptions(items);
    expect(options[0].value).toBe('ALL');
    expect(options[0].count).toBe(5);
    expect(options.find((o) => o.value === 'u1')?.count).toBe(2);
    expect(options.find((o) => o.value === 'u2')?.count).toBe(1);
    expect(options.find((o) => o.value === '__PLACEMENT__')?.count).toBe(1);
    expect(options.find((o) => o.value === '__UNASSIGNED__')?.count).toBe(1);
  });

  it('filters by Arabic/English name, unit, and quiz category together', () => {
    expect(filterAssessmentsBySearchAndFacets(items, 'الجبر', 'ALL', 'ALL').map((i) => i.id)).toEqual(['a1', 'a2']);
    expect(filterAssessmentsBySearchAndFacets(items, 'equations', 'u1', 'HOMEWORK').map((i) => i.id)).toEqual(['a2']);
    expect(filterAssessmentsBySearchAndFacets(items, '', 'ALL', 'PLACEMENT').map((i) => i.id)).toEqual(['a4']);
    expect(filterAssessmentsBySearchAndFacets(items, 'غير موجود', 'ALL', 'ALL')).toEqual([]);
  });

  it('groups assessments by UNIT, CATEGORY, and FLAT', () => {
    const byUnit = groupAssessments(items, 'UNIT');
    expect(byUnit.length).toBe(4);
    expect(byUnit.find((g) => g.key === 'UNIT_u1')?.items.length).toBe(2);

    const byCat = groupAssessments(items, 'CATEGORY');
    expect(byCat.map((g) => g.key)).toEqual(['CAT_QUIZ', 'CAT_HOMEWORK', 'CAT_COMPREHENSIVE_EXAM', 'CAT_PLACEMENT']);
    expect(byCat.find((g) => g.key === 'CAT_QUIZ')?.items.length).toBe(2);

    const flat = groupAssessments(items, 'FLAT');
    expect(flat.length).toBe(1);
    expect(flat[0].items.length).toBe(5);
  });

  it('emits search, unit, category, and groupMode events from the filter bar', () => {
    const searchSpy = spyOn(component.searchQueryChange, 'emit');
    const unitSpy = spyOn(component.unitChange, 'emit');
    const catSpy = spyOn(component.categoryChange, 'emit');
    const modeSpy = spyOn(component.groupModeChange, 'emit');

    const el: HTMLElement = fixture.nativeElement;
    const input = el.querySelector('[data-testid="assessment-search-input"]') as HTMLInputElement;
    input.value = 'جبر';
    input.dispatchEvent(new Event('input'));
    expect(searchSpy).toHaveBeenCalledWith('جبر');

    const select = el.querySelector('[data-testid="assessment-unit-filter-select"]') as HTMLSelectElement;
    select.value = 'u1';
    select.dispatchEvent(new Event('change'));
    expect(unitSpy).toHaveBeenCalledWith('u1');

    (el.querySelector('[data-testid="assessment-category-chip-HOMEWORK"]') as HTMLButtonElement).click();
    expect(catSpy).toHaveBeenCalledWith('HOMEWORK');

    (el.querySelector('[data-testid="assessment-group-mode-category"]') as HTMLButtonElement).click();
    expect(modeSpy).toHaveBeenCalledWith('CATEGORY');
  });
});
