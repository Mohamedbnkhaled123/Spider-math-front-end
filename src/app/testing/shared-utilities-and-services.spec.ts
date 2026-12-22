import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  formatClockDuration,
  formatCompactDuration,
  formatLocalizedDuration
} from '../core/utils/bilingual-display.util';
import { formatLocalizedDate } from '../shared/utils/format-date.util';
import { escapeHtml } from '../shared/utils/escape-html.util';
import { registerEscapeKeyHandler } from '../shared/utils/escape-key.util';
import {
  resolveAuthenticatedHomeRoute,
  resolveRoleHomePath
} from '../core/utils/role-route.util';

describe('Shared DRY Utilities (P2 Section 3.3)', () => {
  describe('bilingual-display duration formatters', () => {
    it('formats localized durations across boundary values', () => {
      expect(formatLocalizedDuration(true, 0)).toBe('00:00');
      expect(formatLocalizedDuration(false, undefined)).toBe('00:00');
      expect(formatLocalizedDuration(true, 45)).toBe('45 ثانية');
      expect(formatLocalizedDuration(false, 45)).toBe('45 sec');
      expect(formatLocalizedDuration(true, 120)).toBe('2 دقيقة');
      expect(formatLocalizedDuration(false, 125)).toBe('2m 5s');
    });

    it('formats compact durations and handles null/NaN safely', () => {
      expect(formatCompactDuration(true, null)).toBe('—');
      expect(formatCompactDuration(false, Number.NaN)).toBe('—');
      expect(formatCompactDuration(true, 30)).toBe('30 ث');
      expect(formatCompactDuration(false, 60)).toBe('1m');
      expect(formatCompactDuration(true, 95)).toBe('1 د 35 ث');
    });

    it('formats clock durations m:ss', () => {
      expect(formatClockDuration(0)).toBe('—');
      expect(formatClockDuration(null)).toBe('—');
      expect(formatClockDuration(65)).toBe('1:05');
    });
  });

  describe('formatLocalizedDate', () => {
    it('returns empty string for invalid or empty dates', () => {
      expect(formatLocalizedDate('', true)).toBe('');
      expect(formatLocalizedDate('not-a-date', false)).toBe('');
      expect(formatLocalizedDate(null, true)).toBe('');
    });

    it('formats valid ISO strings in all supported styles', () => {
      const iso = '2026-10-20T12:00:00.000Z';
      expect(formatLocalizedDate(iso, false, 'long')).toContain('2026');
      expect(formatLocalizedDate(iso, false, 'short')).toContain('2026');
      expect(formatLocalizedDate(iso, false, 'medium').length).toBeGreaterThan(0);
      expect(formatLocalizedDate(iso, false, 'monthDay').length).toBeGreaterThan(0);
      expect(formatLocalizedDate(iso, true, 'short').length).toBeGreaterThan(0);
    });
  });

  describe('escapeHtml', () => {
    it('escapes all XSS-sensitive HTML characters and handles nullish inputs', () => {
      expect(escapeHtml(null)).toBe('');
      expect(escapeHtml(undefined)).toBe('');
      expect(escapeHtml('<script>"x" & \'y\' `z`</script>')).toBe(
        '&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39; &#96;z&#96;&lt;/script&gt;'
      );
    });
  });

  describe('role-route utilities', () => {
    it('resolves home routes for each role and pending device approval', () => {
      expect(resolveRoleHomePath(null)).toBe('/');
      expect(resolveRoleHomePath({ role: 'SUPER_ADMIN' })).toBe('/admin');
      expect(resolveRoleHomePath({ role: 'PARENT' })).toBe('/parent');
      expect(resolveRoleHomePath({ role: 'STUDENT' })).toBe('/student');
      expect(
        resolveRoleHomePath({ role: 'STUDENT', account_lock_status: 'PENDING_DEVICE_APPROVAL' })
      ).toBe('/pending-device-approval');
    });

    it('resolves authenticated home route from AuthService facade', () => {
      expect(
        resolveAuthenticatedHomeRoute({
          isAuthenticated: () => false,
          isStudent: () => false,
          isParent: () => false,
          isSuperAdmin: () => false,
          isPendingDeviceApproval: () => false
        })
      ).toBeNull();

      expect(
        resolveAuthenticatedHomeRoute({
          isAuthenticated: () => true,
          isStudent: () => true,
          isParent: () => false,
          isSuperAdmin: () => false,
          isPendingDeviceApproval: () => true
        })
      ).toBe('/pending-device-approval');
    });
  });

  describe('registerEscapeKeyHandler (LIFO nested-modal priority)', () => {
    it('dispatches topmost overlay first, short-circuits when consumed, and passes through when closed', () => {
      const calls: string[] = [];
      let topOpen = true;

      @Component({
        selector: 'app-test-escape-bottom',
        standalone: true,
        template: '',
        changeDetection: ChangeDetectionStrategy.OnPush
      })
      class BottomModalStub {
        constructor() {
          registerEscapeKeyHandler(() => {
            calls.push('bottom');
            return true;
          });
        }
      }

      @Component({
        selector: 'app-test-escape-top',
        standalone: true,
        template: '',
        changeDetection: ChangeDetectionStrategy.OnPush
      })
      class TopModalStub {
        constructor() {
          registerEscapeKeyHandler(() => {
            if (!topOpen) return false;
            topOpen = false;
            calls.push('top');
            return true;
          });
        }
      }

      TestBed.configureTestingModule({
        imports: [BottomModalStub, TopModalStub]
      });

      const bottomFixture = TestBed.createComponent(BottomModalStub);
      const topFixture = TestBed.createComponent(TopModalStub);

      // 1st Escape: only top modal handles it; bottom modal remains untouched
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(calls).toEqual(['top']);

      // 2nd Escape: top modal is closed (returns false), so bottom modal now handles it
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(calls).toEqual(['top', 'bottom']);

      // Destroy both fixtures -> listener is removed cleanly
      topFixture.destroy();
      bottomFixture.destroy();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(calls).toEqual(['top', 'bottom']);
    });
  });
});
