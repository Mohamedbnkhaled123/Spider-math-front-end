import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Coordinates cross-shell admin UI commands (e.g. launching Student Promotion
 * from the header drawer or tools tray regardless of active route/tab).
 */
@Injectable({
  providedIn: 'root'
})
export class AdminUiTriggerService {
  private readonly router = inject(Router);

  readonly promoteRequestPending = signal<boolean>(false);

  requestStudentPromotion(): void {
    this.promoteRequestPending.set(true);
    void this.router.navigate(['/admin'], {
      queryParams: { tab: 'students' },
      queryParamsHandling: 'merge'
    });
  }

  consumeStudentPromotionRequest(): boolean {
    if (!this.promoteRequestPending()) return false;
    this.promoteRequestPending.set(false);
    return true;
  }
}
