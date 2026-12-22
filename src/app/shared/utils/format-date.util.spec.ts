import {
  convertCairoTimeSlotToLocal,
  formatLocalDateTimeWithZone,
  getLocalTimeZoneLabel
} from './format-date.util';

describe('format-date.util dynamic timezone helpers', () => {
  // Winter reference date: Africa/Cairo is UTC+2, Asia/Riyadh is UTC+3 (+1h), Asia/Dubai is UTC+4 (+2h)
  const winterDate = new Date('2026-12-22T12:00:00.000Z');

  it('should keep Cairo schedule unchanged for Africa/Cairo viewers', () => {
    const res = convertCairoTimeSlotToLocal('07:00 م - 09:00 م', true, 'Africa/Cairo', winterDate);
    expect(res.text).toBe('07:00 م - 09:00 م');
    expect(res.wasConverted).toBeFalse();
  });

  it('should shift Cairo schedule +1h for Saudi Arabia (Asia/Riyadh) viewers', () => {
    const res = convertCairoTimeSlotToLocal('07:00 م - 09:00 م', true, 'Asia/Riyadh', winterDate);
    expect(res.text).toBe('08:00 م - 10:00 م');
    expect(res.wasConverted).toBeTrue();
  });

  it('should shift Cairo schedule +2h for UAE (Asia/Dubai) viewers in English too', () => {
    const res = convertCairoTimeSlotToLocal('07:00 PM - 09:00 PM', false, 'Asia/Dubai', winterDate);
    expect(res.text).toBe('09:00 PM - 11:00 PM');
    expect(res.wasConverted).toBeTrue();
  });

  it('should preserve non-clock free text gracefully without crashing', () => {
    const res = convertCairoTimeSlotToLocal('يُحدد بالاتفاق', true, 'Asia/Riyadh', winterDate);
    expect(res.text).toBe('يُحدد بالاتفاق');
    expect(res.wasConverted).toBeFalse();
  });

  it('should format friendly localized timezone labels and date-times with zone', () => {
    expect(getLocalTimeZoneLabel(true, 'Asia/Riyadh', winterDate)).toBe('توقيت السعودية');
    expect(getLocalTimeZoneLabel(false, 'Asia/Dubai', winterDate)).toBe('UAE time');
    const formatted = formatLocalDateTimeWithZone('2026-12-25T18:00:00.000Z', true, { includeZone: true });
    expect(formatted.length).toBeGreaterThan(5);
  });
});
