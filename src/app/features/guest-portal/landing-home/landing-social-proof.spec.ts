import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { PLATFORM_ID } from '@angular/core';

import { LandingSocialProofBarComponent } from './landing-social-proof-bar/landing-social-proof-bar.component';
import { PlacementSocialProofChipComponent } from '../placement-exam-runner/placement-social-proof-chip/placement-social-proof-chip.component';
import { PublicTelemetryService } from '../../../core/services/public-telemetry.service';
import { LandingHomeComponent } from './landing-home.component';

const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe('Phase 4 Landing Social Proof, Placement Chip & Public Telemetry', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('LandingSocialProofBarComponent', () => {
    let fixture: ComponentFixture<LandingSocialProofBarComponent>;
    let httpTesting: HttpTestingController;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [LandingSocialProofBarComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      httpTesting = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpTesting.verify();
    });

    it('stays hidden when showPublicSocialProof is false or server returns enabled: false', () => {
      fixture = TestBed.createComponent(LandingSocialProofBarComponent);
      fixture.componentRef.setInput('showPublicSocialProof', false);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="landing-social-proof-bar"]')).toBeNull();
      httpTesting.expectNone('/api/v1/public/social-proof');

      fixture.destroy();

      const liveFixture = TestBed.createComponent(LandingSocialProofBarComponent);
      liveFixture.componentRef.setInput('showPublicSocialProof', true);
      liveFixture.detectChanges();

      const req = httpTesting.expectOne('/api/v1/public/social-proof');
      req.flush({ success: true, data: { enabled: false, stats: null } });
      liveFixture.detectChanges();

      expect(liveFixture.nativeElement.querySelector('[data-testid="landing-social-proof-bar"]')).toBeNull();
      liveFixture.destroy();
    });

    it('renders 4 aggregated platform counts without emojis when enabled is true and stats exist', () => {
      fixture = TestBed.createComponent(LandingSocialProofBarComponent);
      fixture.componentInstance.langService.setLanguage('en');
      fixture.componentRef.setInput('showPublicSocialProof', true);
      fixture.detectChanges();

      const req = httpTesting.expectOne('/api/v1/public/social-proof');
      req.flush({
        success: true,
        data: {
          enabled: true,
          stats: {
            totalStudents: 420,
            totalAssessmentsSolved: 1850,
            totalDownloads: 960,
            placementTestsTaken: 310
          }
        }
      });
      fixture.detectChanges();

      const bar = fixture.nativeElement.querySelector('[data-testid="landing-social-proof-bar"]') as HTMLElement;
      expect(bar).toBeTruthy();
      expect(bar.querySelector('[data-testid="social-proof-metric-students"]')?.textContent).toContain('420');
      expect(bar.querySelector('[data-testid="social-proof-metric-assessments"]')?.textContent).toContain('1,850');
      expect(bar.querySelector('[data-testid="social-proof-metric-handouts"]')?.textContent).toContain('960');
      expect(bar.querySelector('[data-testid="social-proof-metric-placement"]')?.textContent).toContain('310');
      expect(EMOJI_PATTERN.test(bar.textContent || '')).toBeFalse();
      fixture.destroy();
    });
  });

  describe('PlacementSocialProofChipComponent', () => {
    let httpTesting: HttpTestingController;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [PlacementSocialProofChipComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      httpTesting = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
      httpTesting.verify();
    });

    it('renders placement count only when enabled and stats are present', () => {
      const hiddenFixture = TestBed.createComponent(PlacementSocialProofChipComponent);
      hiddenFixture.componentRef.setInput('showPublicSocialProof', true);
      hiddenFixture.detectChanges();

      httpTesting.expectOne('/api/v1/public/social-proof').flush({
        success: true,
        data: { enabled: false, stats: null }
      });
      hiddenFixture.detectChanges();
      expect(hiddenFixture.nativeElement.querySelector('[data-testid="placement-social-proof-chip"]')).toBeNull();
      hiddenFixture.destroy();

      const visibleFixture = TestBed.createComponent(PlacementSocialProofChipComponent);
      visibleFixture.componentInstance.langService.setLanguage('en');
      visibleFixture.componentRef.setInput('showPublicSocialProof', true);
      visibleFixture.detectChanges();

      httpTesting.expectOne('/api/v1/public/social-proof').flush({
        success: true,
        data: {
          enabled: true,
          stats: {
            totalStudents: 250,
            totalAssessmentsSolved: 900,
            totalDownloads: 400,
            placementTestsTaken: 175
          }
        }
      });
      visibleFixture.detectChanges();

      const chip = visibleFixture.nativeElement.querySelector('[data-testid="placement-social-proof-chip"]') as HTMLElement;
      expect(chip).toBeTruthy();
      expect(chip.textContent).toContain('175');
      expect(EMOJI_PATTERN.test(chip.textContent || '')).toBeFalse();
      visibleFixture.destroy();
    });
  });

  describe('PublicTelemetryService & LandingHomeComponent telemetry wiring', () => {
    let httpTesting: HttpTestingController;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [LandingHomeComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      httpTesting = TestBed.inject(HttpTestingController);
    });

    it('records LANDING_VIEW once per session and LANDING_ENGAGED_CLICK once on first CTA interaction', () => {
      const telemetryService = TestBed.inject(PublicTelemetryService);
      const viewSpy = spyOn(telemetryService, 'recordLandingViewOnce').and.callThrough();
      const engagedSpy = spyOn(telemetryService, 'recordLandingEngagedClickOnce').and.callThrough();

      const fixture = TestBed.createComponent(LandingHomeComponent);
      fixture.detectChanges();

      expect(viewSpy).toHaveBeenCalledTimes(1);
      const viewReq = httpTesting.expectOne('/api/v1/public/telemetry/event');
      expect(viewReq.request.method).toBe('POST');
      expect(viewReq.request.body).toEqual({ eventType: 'LANDING_VIEW' });
      viewReq.flush({ success: true, data: { recorded: true } });

      // Calling again in same session is a no-op via sessionStorage guard
      telemetryService.recordLandingViewOnce();
      httpTesting.expectNone((req) => req.url === '/api/v1/public/telemetry/event');

      // First CTA / placement interaction records LANDING_ENGAGED_CLICK once
      fixture.componentInstance.openPlacementModal();
      expect(engagedSpy).toHaveBeenCalledTimes(1);
      const clickReq = httpTesting.expectOne('/api/v1/public/telemetry/event');
      expect(clickReq.request.method).toBe('POST');
      expect(clickReq.request.body).toEqual({ eventType: 'LANDING_ENGAGED_CLICK' });
      clickReq.flush({ success: true, data: { recorded: true } });

      // Subsequent interactions do not duplicate LANDING_ENGAGED_CLICK
      fixture.componentInstance.scrollToSection('curriculum-section');
      httpTesting.expectNone((req) => req.url === '/api/v1/public/telemetry/event');

      fixture.destroy();
    });

    it('renders exactly one app-landing-social-proof-bar and fires a single social-proof request when showPublicSocialProof is true', () => {
      const fixture = TestBed.createComponent(LandingHomeComponent);
      const current = fixture.componentInstance.landingData()!;
      fixture.componentInstance.landingData.set({
        ...current,
        showPublicSocialProof: true
      });
      fixture.detectChanges();

      const viewReq = httpTesting.expectOne('/api/v1/public/telemetry/event');
      viewReq.flush({ success: true, data: { recorded: true } });

      const socialProofBars = fixture.nativeElement.querySelectorAll('app-landing-social-proof-bar');
      expect(socialProofBars.length).toBe(1);

      const socialProofReqs = httpTesting.match('/api/v1/public/social-proof');
      expect(socialProofReqs.length).toBe(1);
      socialProofReqs[0].flush({
        success: true,
        data: {
          enabled: true,
          stats: {
            totalStudents: 310,
            totalAssessmentsSolved: 1200,
            totalDownloads: 640,
            placementTestsTaken: 215
          }
        }
      });
      fixture.detectChanges();

      const renderedBars = fixture.nativeElement.querySelectorAll('[data-testid="landing-social-proof-bar"]');
      expect(renderedBars.length).toBe(1);

      fixture.destroy();
    });
  });
});
