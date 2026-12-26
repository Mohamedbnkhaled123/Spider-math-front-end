import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

export interface PendingStudentFocusRequest {
  readonly studentCode: string | null;
  readonly focusDevices: boolean;
}

/**
 * Coordinates cross-shell admin UI commands (e.g. launching Student Promotion
 * or deep-linking notifications to a specific student/device/submission).
 */
@Injectable({
  providedIn: 'root'
})
export class AdminUiTriggerService {
  private readonly router = inject(Router);

  readonly promoteRequestPending = signal<boolean>(false);
  readonly pendingStudentFocus = signal<PendingStudentFocusRequest | null>(null);
  readonly pendingGradingStudentCode = signal<string | null>(null);
  readonly pendingGradingScrollNonce = signal<number>(0);
  readonly pendingGradingResetFilters = signal<boolean>(false);
  readonly pendingIssueReportsInbox = signal<boolean>(false);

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

  requestStudentFocus(studentCode: string | null, focusDevices: boolean = false): void {
    this.pendingStudentFocus.set({
      studentCode: studentCode ? studentCode.trim().toUpperCase() : null,
      focusDevices
    });
  }

  consumeStudentFocus(): PendingStudentFocusRequest | null {
    const current = this.pendingStudentFocus();
    if (!current) return null;
    this.pendingStudentFocus.set(null);
    return current;
  }

  requestGradingStudentFocus(studentCode: string | null): void {
    const normalized = studentCode ? studentCode.trim().toUpperCase() : null;
    if (normalized) {
      this.pendingGradingStudentCode.set(normalized);
      this.pendingGradingResetFilters.set(false);
    } else {
      this.pendingGradingStudentCode.set(null);
      this.pendingGradingResetFilters.set(true);
    }
    this.pendingGradingScrollNonce.update((n) => n + 1);
  }

  consumeGradingStudentFocus(): string | null {
    const current = this.pendingGradingStudentCode();
    if (!current) return null;
    this.pendingGradingStudentCode.set(null);
    return current;
  }

  consumeGradingResetFilters(): boolean {
    if (!this.pendingGradingResetFilters()) return false;
    this.pendingGradingResetFilters.set(false);
    return true;
  }

  requestIssueReportsInbox(): void {
    this.pendingIssueReportsInbox.set(true);
  }

  consumeIssueReportsInbox(): boolean {
    if (!this.pendingIssueReportsInbox()) return false;
    this.pendingIssueReportsInbox.set(false);
    return true;
  }
}
