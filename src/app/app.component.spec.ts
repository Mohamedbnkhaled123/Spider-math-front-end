import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { NavigationEnd, Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Subject } from 'rxjs';

import { AppComponent } from './app.component';
import { routes } from './app.routes';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should suppress footer when uiLayoutService suppresses footer or on exam page', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.shouldRenderFooter()).toBe(true);

    app.uiLayoutService.suppressFooter(true);
    expect(app.shouldRenderFooter()).toBe(false);

    app.uiLayoutService.suppressFooter(false);
    expect(app.shouldRenderFooter()).toBe(true);

    app.isExamOrQuizPage.set(true);
    expect(app.shouldRenderFooter()).toBe(false);
  });

  it('should detect /admin route as suppressed exam/studio page', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    const internalApp = app as unknown as { checkIsExamPage: (url: string) => void };
    internalApp.checkIsExamPage('/admin');
    expect(app.isExamOrQuizPage()).toBe(true);
    expect(app.shouldRenderFooter()).toBe(false);
  });

  it('should always render app-brand-header even on exam or quiz pages', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    app.isExamOrQuizPage.set(true);
    fixture.detectChanges();

    const brandHeader = fixture.nativeElement.querySelector('app-brand-header');
    expect(brandHeader).toBeTruthy();
    expect(brandHeader.classList.contains('sticky')).toBeTrue();
    expect(brandHeader.classList.contains('z-layer-header')).toBeTrue();
  });

  it('should assign relative and z-1 to main view container for reliable stacking separation below header', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    const mainEl: HTMLElement | null = fixture.nativeElement.querySelector('main');
    expect(mainEl).toBeTruthy();
    expect(mainEl?.classList.contains('relative')).toBeTrue();
    expect(mainEl?.classList.contains('z-1')).toBeTrue();
  });

  it('should hide active route outlet and render generic skeleton transition while logging out', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    app.authService.isLoggingOut.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const routeContainer: HTMLElement | null = fixture.nativeElement.querySelector('.page-route-container');
    const skeleton: HTMLElement | null = fixture.nativeElement.querySelector('app-route-skeleton-loader');
    expect(routeContainer?.classList.contains('hidden')).toBeTrue();
    expect(skeleton).toBeTruthy();
    expect(app.shouldRenderFooter()).toBeFalse();

    app.authService.isLoggingOut.set(false);
    fixture.detectChanges();
    expect(routeContainer?.classList.contains('hidden')).toBeFalse();
  });

  it('should unsubscribe from router events when destroyed', () => {
    const router = TestBed.inject(Router);
    const eventsSubject = router.events as unknown as Subject<unknown>;
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    fixture.detectChanges();

    eventsSubject.next(new NavigationEnd(1, '/login', '/login'));
    expect(app.isAuthPage()).toBeTrue();

    fixture.destroy();

    eventsSubject.next(new NavigationEnd(2, '/landing', '/landing'));
    expect(app.isAuthPage()).toBeTrue();
  });

  it('should expose a production login route title without demo role-simulation text', () => {
    const loginRoute = routes.find((route) => route.path === 'login');
    expect(loginRoute?.title).toBe('تسجيل الدخول | Spider Math Platform');
    expect(String(loginRoute?.title ?? '')).not.toContain('محاكاة');
  });
});
