import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { UiReloadStateService } from './ui-reload-state.service';
import { ScrollRestorationService } from './scroll-restoration.service';
import {
  resetReloadNavigationCacheForTests,
  sanitizeDraftPayload
} from '../utils/session-ui-state.util';

describe('Precision Reload State & Scroll Restoration Suite', () => {
  const mockCurrentUser = signal<{ _id: string } | null>({ _id: 'user_admin_1' });

  beforeEach(() => {
    sessionStorage.clear();
    resetReloadNavigationCacheForTests();
    mockCurrentUser.set({ _id: 'user_admin_1' });

    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: AuthService, useValue: { currentUser: mockCurrentUser } },
        UiReloadStateService,
        ScrollRestorationService
      ]
    });
  });

  afterEach(() => {
    sessionStorage.clear();
    resetReloadNavigationCacheForTests();
  });

  it('strips sensitive keys and base64/blob payloads from drafts', () => {
    const cleaned = sanitizeDraftPayload({
      titleAr: 'امتحان تجريبي',
      studentPin: '123456',
      password: 'secret',
      accessToken: 'jwt_xxx',
      imageUrl: 'data:image/png;base64,AAAA',
      blobUrl: 'blob:https://spider-math.com/123',
      nested: { notes: 'ملاحظة مهمة', bootstrapSecret: 'topsecret' }
    });

    expect(cleaned).toBeTruthy();
    expect((cleaned as any).titleAr).toBe('امتحان تجريبي');
    expect((cleaned as any).studentPin).toBeUndefined();
    expect((cleaned as any).password).toBeUndefined();
    expect((cleaned as any).accessToken).toBeUndefined();
    expect((cleaned as any).imageUrl).toBe('');
    expect((cleaned as any).blobUrl).toBe('');
    expect((cleaned as any).nested.notes).toBe('ملاحظة مهمة');
    expect((cleaned as any).nested.bootstrapSecret).toBeUndefined();
  });

  it('rejects oversized drafts above byte cap', () => {
    const huge = { note: 'x'.repeat(20_000), extra: 'y'.repeat(20_000) };
    expect(sanitizeDraftPayload(huge, 1024)).toBeNull();
  });

  it('persists and restores scoped view state and flushed drafts on reload, and isolates across users', () => {
    // Seed recent unload heartbeat so UiReloadStateService treats this session as reload
    sessionStorage.setItem(
      'spider_ui_reload_heartbeat_v2',
      JSON.stringify({ route: window.location.pathname || '/', ts: Date.now() })
    );

    const svc = TestBed.inject(UiReloadStateService);
    expect(svc.isReloadSession()).toBeTrue();

    svc.saveViewState('test_modal', { modalId: 'exam_42', tab: 'QUESTIONS' });
    expect(svc.readReloadViewState<{ modalId: string; tab: string }>('test_modal')).toEqual({
      modalId: 'exam_42',
      tab: 'QUESTIONS'
    });

    // Debounced draft flushes synchronously via flushPendingDrafts() (beforeunload / pagehide path)
    svc.scheduleDraftSave('test_draft', { note: 'مسودة تصحيح', pin: '999999' }, 500);
    svc.flushPendingDrafts();
    expect(svc.readReloadDraft<any>('test_draft')).toEqual({ note: 'مسودة تصحيح' });

    // Switching user must prevent cross-account leakage
    mockCurrentUser.set({ _id: 'user_student_2' });
    expect(svc.readReloadViewState('test_modal')).toBeNull();
    expect(svc.readReloadDraft('test_draft')).toBeNull();

    // SPA navigation to another route disables reload session for subsequent views
    svc.markSpaNavigation();
    expect(svc.isReloadSession()).toBeFalse();
  });

  it('captures and restores nested [data-restore-scroll] div pixel position on reload', () => {
    const container = document.createElement('div');
    container.setAttribute('data-restore-scroll', 'test-nested-modal');
    container.style.height = '120px';
    container.style.overflowY = 'auto';
    const filler = document.createElement('div');
    filler.style.height = '800px';
    container.appendChild(filler);
    document.body.appendChild(container);

    try {
      sessionStorage.setItem(
        'spider_math_reload_scroll_v2',
        JSON.stringify({
          url: `${window.location.pathname}${window.location.search}`,
          x: 0,
          y: 0,
          containers: {
            'test-nested-modal': { top: 240, left: 0 }
          },
          ts: Date.now()
        })
      );

      const scrollSvc = TestBed.inject(ScrollRestorationService);
      scrollSvc.init();
      scrollSvc.notifyDynamicViewRestored();

      expect(Math.abs(container.scrollTop - 240)).toBeLessThanOrEqual(2);
      scrollSvc.cancelPendingRestore();
    } finally {
      document.body.removeChild(container);
    }
  });
});
