import { Component, ChangeDetectionStrategy, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AuthService } from '../../../core/auth/auth.service';
import { DeviceFingerprintService } from '../../../core/auth/device-fingerprint.service';
import {
  DeviceApprovalPollerService,
  IDeviceApprovalCheckResult,
  IDeviceApprovalPollHandle
} from '../../../core/auth/device-approval-poller.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';

@Component({
  selector: 'app-pending-device-approval',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './pending-device-approval.component.html',
  styleUrl: './pending-device-approval.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PendingDeviceApprovalComponent implements OnInit, OnDestroy {
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  private readonly devicePoller = inject(DeviceApprovalPollerService);
  private readonly fingerprintService = inject(DeviceFingerprintService);
  private readonly router = inject(Router);

  readonly isCheckingStatus = signal<boolean>(false);
  readonly deviceUuid = signal<string>(this.fingerprintService.getExistingDeviceUuidSync());
  readonly statusMessage = signal<string | null>(null);

  private pollHandle: IDeviceApprovalPollHandle | null = null;

  ngOnInit(): void {
    const ctx = this.authService.pendingDeviceContext();
    if (ctx?.deviceUuid) {
      this.deviceUuid.set(ctx.deviceUuid);
    }

    // Initial check on mount + auto-poll every 10 seconds with X-Device-Poll-Token (C-01)
    this.pollHandle = this.devicePoller.startPolling({
      intervalMs: 10000,
      context: {
        ...(ctx || {}),
        deviceUuid: this.deviceUuid()
      },
      onApproved: (result) => this.handleApproved(result)
    });
    this.pollHandle.checkNow();
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  checkApprovalStatus(isManual = true): void {
    if (isManual) {
      this.isCheckingStatus.set(true);
      this.statusMessage.set(null);
    }

    const ctx = this.authService.pendingDeviceContext();
    this.devicePoller
      .checkOnce({
        ...(ctx || {}),
        deviceUuid: this.deviceUuid()
      })
      .subscribe({
        next: (res) => {
          if (isManual) {
            this.isCheckingStatus.set(false);
          }

          if (res.isApproved) {
            this.handleApproved(res);
          } else if (res.failed && isManual) {
            const msg = this.langService.isArabic()
              ? 'تعذر التحقق. حاول لاحقاً.'
              : 'Unable to check status. Try again shortly.';
            this.statusMessage.set(msg);
          } else if (isManual) {
            const msg = this.langService.isArabic()
              ? 'قيد المراجعة. التفعيل فور الاعتماد.'
              : 'Request pending approval.';
            this.statusMessage.set(msg);
          }
        },
        error: () => {
          if (isManual) {
            this.isCheckingStatus.set(false);
            const msg = this.langService.isArabic()
              ? 'تعذر التحقق. حاول لاحقاً.'
              : 'Unable to check status. Try again shortly.';
            this.statusMessage.set(msg);
          }
        }
      });
  }

  logout(): void {
    this.stopPolling();
    this.authService.setPendingDeviceApproval(false);
    this.authService.clearSession('/');
  }

  private handleApproved(result: IDeviceApprovalCheckResult): void {
    this.stopPolling();
    this.authService.setPendingDeviceApproval(false);
    if (result.token && result.user) {
      this.authService.setSession(result.token, result.user);
    }
    this.router.navigate(['/student']);
  }

  private stopPolling(): void {
    this.pollHandle?.stop();
    this.pollHandle = null;
  }
}
