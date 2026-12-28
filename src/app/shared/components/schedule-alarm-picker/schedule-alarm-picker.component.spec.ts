import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ScheduleAlarmPickerComponent } from './schedule-alarm-picker.component';

describe('ScheduleAlarmPickerComponent', () => {
  let fixture: ComponentFixture<ScheduleAlarmPickerComponent>;
  let component: ScheduleAlarmPickerComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScheduleAlarmPickerComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ScheduleAlarmPickerComponent);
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

  it('auto-converts 24-hour inputs (13..23 -> PM, 0 -> 12 AM) instead of clamping them to 12', () => {
    fixture.detectChanges();
    component.selectedYear.set(2026);
    component.selectedMonth.set(12);
    component.selectedDay.set(29);
    component.selectedMinute.set(30);
    component.selectedPeriod.set('AM');

    // Teacher types "20" meaning 8:30 PM
    component.onHourInputChange('20');
    expect(component.selectedHour12()).toBe(8);
    expect(component.selectedPeriod()).toBe('PM');

    let emittedIso: string | null = null;
    component.registerOnChange((val) => {
      emittedIso = val;
    });
    component.confirm();
    expect(emittedIso).toBeTruthy();
    const confirmedDate = new Date(emittedIso!);
    expect(confirmedDate.getHours()).toBe(20);
    expect(confirmedDate.getMinutes()).toBe(30);

    // Teacher types "17" -> 5 PM
    component.onHourInputChange(17);
    expect(component.selectedHour12()).toBe(5);
    expect(component.selectedPeriod()).toBe('PM');

    // Teacher types "0" -> 12 AM (midnight)
    component.onHourInputChange(0);
    expect(component.selectedHour12()).toBe(12);
    expect(component.selectedPeriod()).toBe('AM');
  });

  it('preserves teacher-selected hour, minute, and PM period when clicking Tomorrow or 1 Week presets', () => {
    fixture.detectChanges();
    component.selectedHour12.set(8);
    component.selectedMinute.set(45);
    component.selectedPeriod.set('PM');

    component.setPresetTomorrow();
    expect(component.selectedHour12()).toBe(8);
    expect(component.selectedMinute()).toBe(45);
    expect(component.selectedPeriod()).toBe('PM');

    component.setPresetNextWeek();
    expect(component.selectedHour12()).toBe(8);
    expect(component.selectedMinute()).toBe(45);
    expect(component.selectedPeriod()).toBe('PM');
  });
});
