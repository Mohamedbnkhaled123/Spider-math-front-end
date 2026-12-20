import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminCurriculumGradePickerComponent } from './admin-curriculum-grade-picker.component';

describe('AdminCurriculumGradePickerComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminCurriculumGradePickerComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
  });

  it('shows 4 Gulf countries when GULF is selected and updates grades per country', () => {
    const fixture = TestBed.createComponent(AdminCurriculumGradePickerComponent);
    fixture.componentRef.setInput('curriculum', 'GULF');
    fixture.componentRef.setInput('gradeLevel', 'GRADE_12');
    fixture.componentRef.setInput('allowAll', false);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const gulfSelect = el.querySelector('[data-testid="curr-picker-gulf-country"]') as HTMLSelectElement | null;
    expect(gulfSelect).toBeTruthy();
    expect(gulfSelect!.options.length).toBe(4);
    expect(el.querySelector('[data-testid="curr-picker-intl-division"]')).toBeNull();

    const emittedCountries: string[] = [];
    fixture.componentInstance.gulfCountryChange.subscribe((c) => emittedCountries.push(c));
    fixture.componentInstance.onGulfCountrySelect('KW');
    fixture.detectChanges();

    expect(emittedCountries).toEqual(['KW']);
    const gradeSelect = el.querySelector('[data-testid="curr-picker-grade"]') as HTMLSelectElement;
    expect(gradeSelect.textContent).toContain('الكويت');
  });

  it('shows American and British divisions when INTERNATIONAL is selected', () => {
    const fixture = TestBed.createComponent(AdminCurriculumGradePickerComponent);
    fixture.componentRef.setInput('curriculum', 'INTERNATIONAL');
    fixture.componentRef.setInput('gradeLevel', 'IGCSE_YEAR_10');
    fixture.componentRef.setInput('allowAll', false);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const intlSelect = el.querySelector('[data-testid="curr-picker-intl-division"]') as HTMLSelectElement | null;
    expect(intlSelect).toBeTruthy();
    expect(intlSelect!.options.length).toBe(2);
    expect(el.querySelector('[data-testid="curr-picker-gulf-country"]')).toBeNull();
    expect(fixture.componentInstance.effectiveIntlDivision()).toBe('BRITISH_CURRICULUM');
  });

  it('shows SAT section label when AMERICAN is selected and supports allowAll filter mode', () => {
    const fixture = TestBed.createComponent(AdminCurriculumGradePickerComponent);
    fixture.componentRef.setInput('curriculum', 'AMERICAN');
    fixture.componentRef.setInput('allowAll', true);
    fixture.componentRef.setInput('allGradeValue', '');
    fixture.detectChanges();

    expect(fixture.componentInstance.gradeFieldLabel()).toContain('سات');
    expect(fixture.componentInstance.gradeOptions().length).toBeGreaterThan(0);

    fixture.componentRef.setInput('curriculum', 'ALL');
    fixture.detectChanges();
    expect(fixture.componentInstance.isGradeSelectDisabled()).toBeTrue();
  });
});

