import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { catchError, of } from 'rxjs';
import { PublicTelemetryEventType } from './analytics.models';

const LANDING_VIEW_SESSION_KEY = 'spider_telemetry_landing_view_sent';
const LANDING_ENGAGED_SESSION_KEY = 'spider_telemetry_landing_engaged_sent';

@Injectable({
  providedIn: 'root'
})
export class PublicTelemetryService {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly endpoint = '/api/v1/public/telemetry/event';

  recordLandingViewOnce(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.hasSessionFlag(LANDING_VIEW_SESSION_KEY)) return;
    this.setSessionFlag(LANDING_VIEW_SESSION_KEY);
    this.sendEvent('LANDING_VIEW');
  }

  recordLandingEngagedClickOnce(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.hasSessionFlag(LANDING_ENGAGED_SESSION_KEY)) return;
    this.setSessionFlag(LANDING_ENGAGED_SESSION_KEY);
    this.sendEvent('LANDING_ENGAGED_CLICK');
  }

  recordPlacementStart(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.sendEvent('PLACEMENT_START');
  }

  private sendEvent(eventType: PublicTelemetryEventType): void {
    this.http
      .post(this.endpoint, { eventType }, { priority: 'low' })
      .pipe(catchError(() => of(null)))
      .subscribe();
  }

  private hasSessionFlag(key: string): boolean {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  }

  private setSessionFlag(key: string): void {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(key, '1');
      }
    } catch {}
  }
}
