import { Component, ChangeDetectionStrategy, signal, computed, inject, OnInit, OnDestroy, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { EMPTY, Subscription, finalize, of, switchMap } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { AuthService } from '../../../core/auth/auth.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { SwrCacheService } from '../../../core/services/swr-cache.service';
import { ChildAcademicMonitorComponent } from '../child-academic-monitor/child-academic-monitor.component';
import { LinkedChildSummary, LinkChildRequestPayload } from './parent-shell.models';
import { formatLastSeen } from '../../../core/utils/last-seen.util';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 13: Multi-Child Parent Shell Component
 * Multi-Child Switcher Bar, Link Child Modal (HAxxxx) & Embedded Academic Monitor
 */
@Component({
  selector: 'app-parent-shell',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent, ChildAcademicMonitorComponent],
  templateUrl: './parent-shell.component.html',
  styleUrl: './parent-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ParentShellComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly http = inject(HttpClient);
  private readonly swrCache = inject(SwrCacheService);
  readonly authService = inject(AuthService);
  readonly langService = inject(LangService);
  private childrenSub?: Subscription;

  readonly linkedChildren = signal<LinkedChildSummary[]>([]);
  readonly selectedChildId = signal<string>('');
  readonly isLoadingChildren = signal<boolean>(false);

  // Link child modal state
  readonly isLinkModalOpen = signal<boolean>(false);
  readonly linkHaCode = signal<string>('');
  readonly isLinking = signal<boolean>(false);
  readonly linkError = signal<string | null>(null);
  readonly linkSuccess = signal<string | null>(null);

  readonly selectedChild = computed(() => {
    const id = this.selectedChildId();
    return this.linkedChildren().find((c) => c.studentId === id) ?? null;
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.fetchLinkedChildren();
  }

  ngOnDestroy(): void {
    this.childrenSub?.unsubscribe();
  }

  fetchLinkedChildren(): void {
    const parentId = this.authService.currentUser()?._id || 'parent_me';
    const cacheKey = `parent_children_${parentId}`;
    this.childrenSub?.unsubscribe();
    this.isLoadingChildren.set(true);

    const fetcher$ = this.http.get<any>('/api/v1/parent/children-list').pipe(
      switchMap((res) => {
        const rawChildren = res?.data?.children || res?.children || (Array.isArray(res?.data) ? res.data : []);
        if (Array.isArray(rawChildren) && rawChildren.length > 0) {
          const children: LinkedChildSummary[] = rawChildren.map((c: any) => ({
            ...c,
            haCode: c.haCode || c.studentCode || '',
            isOnline: !!(c.isOnline ?? c.presence?.isOnline),
            lastSeenAt: c.lastSeenAt || c.presence?.lastSeenAt || c.presence?.lastHeartbeatAt || null
          }));
          return of(children);
        }
        if (!this.swrCache.has(cacheKey)) {
          this.linkedChildren.set([]);
          this.selectedChildId.set('');
        }
        return EMPTY;
      }),
      finalize(() => this.isLoadingChildren.set(false))
    );

    this.childrenSub = this.swrCache.execute<LinkedChildSummary[]>(cacheKey, fetcher$, {
      onData: (children, fromCache) => {
        if (fromCache && children.length === 0) {
          return;
        }
        this.linkedChildren.set(children);
        if (fromCache) {
          if (children.length > 0 && !this.selectedChildId()) {
            this.selectedChildId.set(children[0].studentId);
          }
        } else if (!this.selectedChildId() || !children.some(c => c.studentId === this.selectedChildId())) {
          this.selectedChildId.set(children[0]?.studentId || '');
        }
        this.isLoadingChildren.set(false);
      },
      onError: () => {
        this.linkedChildren.set([]);
        this.selectedChildId.set('');
      }
    });
  }

  formatChildLastSeen(child: LinkedChildSummary): string {
    return formatLastSeen(child.lastSeenAt, !!child.isOnline, this.langService.isArabic());
  }

  selectChild(studentId: string): void {
    if (this.selectedChildId() !== studentId) {
      this.selectedChildId.set(studentId);
    }
  }

  openLinkModal(): void {
    this.linkHaCode.set('');
    this.linkError.set(null);
    this.linkSuccess.set(null);
    this.isLinkModalOpen.set(true);
  }

  closeLinkModal(): void {
    this.isLinkModalOpen.set(false);
    this.linkError.set(null);
    this.linkSuccess.set(null);
  }

  onHaCodeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.linkHaCode.set(input.value.toUpperCase().trim());
  }

  submitLinkChild(): void {
    const code = this.linkHaCode().toUpperCase().trim();
    if (!code) {
      this.linkError.set(this.langService.isArabic() ? 'أدخل كود الطالب (HAxxxx)' : 'Enter student code (HAxxxx)');
      return;
    }

    const haRegex = /^HA\d{4,}$/i;
    if (!haRegex.test(code)) {
      this.linkError.set(this.langService.isArabic() ? 'صيغة الكود غير صحيحة (HAxxxx)' : 'Invalid format (HAxxxx)');
      return;
    }

    this.isLinking.set(true);
    this.linkError.set(null);
    this.linkSuccess.set(null);

    const payload: LinkChildRequestPayload = {
      studentCode: code,
      student_ha_code: code
    };

    this.http.post<{ success: boolean; message: string; child?: LinkedChildSummary }>('/api/v1/auth/parent/link-additional-child', payload).subscribe({
      next: (res) => {
        this.isLinking.set(false);
        this.linkSuccess.set(res?.message || (this.langService.isArabic() ? 'تم ربط الحساب!' : 'Linked!'));
        this.fetchLinkedChildren();
        setTimeout(() => this.closeLinkModal(), 1500);
      },
      error: (err) => {
        this.isLinking.set(false);
        const serverMsg = err?.error?.message || err?.error?.error?.message || (this.langService.isArabic() ? 'تعذر الربط. تحقق من الكود.' : 'Unable to link. Check code.');
        this.linkError.set(serverMsg);
      }
    });
  }
}
