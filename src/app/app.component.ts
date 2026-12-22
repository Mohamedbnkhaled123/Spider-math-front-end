import { Component, ChangeDetectionStrategy, DestroyRef, inject, OnInit, OnDestroy, signal, computed, PLATFORM_ID, NgZone } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  RouterOutlet,
  Router,
  NavigationStart,
  NavigationEnd,
  NavigationCancel,
  NavigationError,
  RouteConfigLoadStart
} from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import type { injectSpeedInsights } from '@vercel/speed-insights';

import { BrandHeaderComponent } from './shared/components/brand-header/brand-header.component';
import { BrandFooterComponent } from './shared/components/brand-footer/brand-footer.component';
import { ConfirmDialogComponent } from './shared/components/confirm-dialog/confirm-dialog.component';
import { RouteSkeletonLoaderComponent } from './shared/components/route-skeleton-loader/route-skeleton-loader.component';
import { AdminAccessModalComponent } from './shared/components/admin-access-modal/admin-access-modal.component';
import { ConfirmDialogService } from './core/services/confirm-dialog.service';
import { AdminAccessPortalService } from './core/auth/admin-access-portal.service';
import { AuthService } from './core/auth/auth.service';
import { UiLayoutService } from './core/services/ui-layout.service';
import { ScrollRestorationService } from './core/services/scroll-restoration.service';
import { UiReloadStateService } from './core/services/ui-reload-state.service';
import { LangService } from './core/seo-theme-i18n/lang.service';
import { ThemeService } from './core/seo-theme-i18n/theme.service';
import { SeoMetaService } from './core/seo-theme-i18n/seo-meta.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    BrandHeaderComponent,
    BrandFooterComponent,
    ConfirmDialogComponent,
    RouteSkeletonLoaderComponent,
    AdminAccessModalComponent
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppComponent implements OnInit, OnDestroy {
  readonly langService = inject(LangService);
  readonly themeService = inject(ThemeService);
  readonly confirmDialogService = inject(ConfirmDialogService);
  readonly adminAccessPortal = inject(AdminAccessPortalService);
  readonly authService = inject(AuthService);
  readonly uiLayoutService = inject(UiLayoutService);
  private readonly seoMetaService = inject(SeoMetaService);
  private readonly scrollRestoration = inject(ScrollRestorationService);
  private readonly uiReloadState = inject(UiReloadStateService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private speedInsightsHandler: ReturnType<typeof injectSpeedInsights> | null = null;
  private speedInsightsLoading = false;
  private isDestroyed = false;
  private navSkeletonTimer: ReturnType<typeof setTimeout> | null = null;
  private speedInsightsTimer: ReturnType<typeof setTimeout> | null = null;
  private ambientMathTimer: ReturnType<typeof setTimeout> | null = null;
  private windowLoadListener: (() => void) | null = null;
  private hasCompletedInitialNav = false;
  private lastSettledPathname = '';
  private lastNavigationTrigger: 'imperative' | 'popstate' | 'hashchange' = 'imperative';

  readonly isExamOrQuizPage = signal<boolean>(false);
  readonly isAuthPage = signal<boolean>(false);
  readonly isRouteNavigating = signal<boolean>(false);
  readonly navigatingUrl = signal<string>('');
  readonly showAmbientMathLayer = signal<boolean>(false);

  readonly shouldRenderFooter = computed<boolean>(() => {
    return !this.isExamOrQuizPage() && !this.uiLayoutService.isFooterSuppressed() && !this.authService.isLoggingOut();
  });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.scrollRestoration.init();
      const initSpeedInsights = () => {
        if (this.speedInsightsHandler || this.speedInsightsLoading || this.isDestroyed) return;
        this.speedInsightsLoading = true;
        void import('@vercel/speed-insights')
          .then(({ injectSpeedInsights }) => {
            if (this.isDestroyed) return;
            this.speedInsightsHandler = injectSpeedInsights({ framework: 'angular' });
            if (this.router.url) {
              this.speedInsightsHandler?.setRoute(this.router.url);
            }
          })
          .catch(() => {
            this.speedInsightsLoading = false;
          });
      };

      const schedulePostLoadEnhancements = () => {
        this.ambientMathTimer = setTimeout(() => {
          this.ambientMathTimer = null;
          this.ngZone.run(() => {
            this.showAmbientMathLayer.set(true);
          });
        }, 800);

        this.speedInsightsTimer = setTimeout(() => {
          this.speedInsightsTimer = null;
          this.ngZone.run(() => {
            initSpeedInsights();
            this.authService.syncDeviceTimeZone();
          });
        }, 2500);
      };

      this.ngZone.runOutsideAngular(() => {
        if (typeof document !== 'undefined' && document.readyState === 'complete') {
          schedulePostLoadEnhancements();
        } else if (typeof window !== 'undefined') {
          this.windowLoadListener = () => {
            this.windowLoadListener = null;
            schedulePostLoadEnhancements();
          };
          window.addEventListener('load', this.windowLoadListener, { once: true });
        }
      });
    }

    this.seoMetaService.setDefaultPlatformSeo(this.langService.currentLang());
    this.checkIsExamPage(this.router.url);

    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.lastNavigationTrigger = event.navigationTrigger ?? 'imperative';
        if (this.hasCompletedInitialNav) {
          const nextPathname = (event.url || '/').split('?')[0].split('#')[0] || '/';
          if (this.lastSettledPathname && nextPathname !== this.lastSettledPathname) {
            this.uiReloadState.markSpaNavigation();
          }
          this.scrollRestoration.cancelPendingRestore();
          this.navigatingUrl.set(event.url);
          this.scheduleRouteSkeleton();
        }
      } else if (event instanceof RouteConfigLoadStart) {
        if (this.hasCompletedInitialNav) {
          this.scheduleRouteSkeleton();
        }
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        const wasInitialNav = !this.hasCompletedInitialNav;
        this.hasCompletedInitialNav = true;
        this.clearRouteSkeletonTimer();
        if (event instanceof NavigationEnd) {
          const activeUrl = event.urlAfterRedirects || event.url;
          this.lastSettledPathname = (activeUrl || '/').split('?')[0].split('#')[0] || '/';
          this.checkIsExamPage(activeUrl);
          this.speedInsightsHandler?.setRoute(activeUrl);
          if (
            isPlatformBrowser(this.platformId) &&
            !wasInitialNav &&
            this.lastNavigationTrigger !== 'popstate' &&
            !activeUrl.includes('#')
          ) {
            window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
            requestAnimationFrame(() => {
              window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
            });
          }
        }
        this.navigatingUrl.set('');
        this.isRouteNavigating.set(false);
      }
    });
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    this.clearRouteSkeletonTimer();
    if (this.speedInsightsTimer !== null) {
      clearTimeout(this.speedInsightsTimer);
      this.speedInsightsTimer = null;
    }
    if (this.ambientMathTimer !== null) {
      clearTimeout(this.ambientMathTimer);
      this.ambientMathTimer = null;
    }
    if (this.windowLoadListener && typeof window !== 'undefined') {
      window.removeEventListener('load', this.windowLoadListener);
      this.windowLoadListener = null;
    }
  }

  private scheduleRouteSkeleton(): void {
    if (this.isRouteNavigating() || this.navSkeletonTimer !== null) return;
    if (!isPlatformBrowser(this.platformId)) return;
    this.navSkeletonTimer = setTimeout(() => {
      this.navSkeletonTimer = null;
      this.isRouteNavigating.set(true);
    }, 120);
  }

  private clearRouteSkeletonTimer(): void {
    if (this.navSkeletonTimer !== null) {
      clearTimeout(this.navSkeletonTimer);
      this.navSkeletonTimer = null;
    }
  }

  private checkIsExamPage(url: string): void {
    const isExam = !!url && (
      url.includes('/assessments/') ||
      url.includes('/placement-test') ||
      url.includes('/attempt') ||
      url.includes('/exam') ||
      url.includes('/quiz') ||
      url.includes('/homework') ||
      url.includes('/admin')
    );
    this.isExamOrQuizPage.set(isExam);
    const isAuth = !!url && (
      url.includes('/login') ||
      url.includes('/parent-login') ||
      url.includes('/complete-profile')
    );
    this.isAuthPage.set(isAuth);
  }
}
