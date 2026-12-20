import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  input,
  signal
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Subscription } from 'rxjs';
import { AppIconComponent, AppIconName } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { PublicDiscoveryService } from '../../../../core/services/public-discovery.service';
import { IPublicSocialProofResponse } from '../../../../core/services/analytics.models';

interface ISocialProofMetricItem {
  key: string;
  icon: AppIconName;
  value: number;
  labelAr: string;
  labelEn: string;
}

@Component({
  selector: 'app-landing-social-proof-bar',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './landing-social-proof-bar.component.html',
  styleUrl: './landing-social-proof-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' }
})
export class LandingSocialProofBarComponent implements OnInit, OnDestroy {
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly langService = inject(LangService);

  readonly showPublicSocialProof = input<boolean>(true);
  readonly initialSocialProof = input<IPublicSocialProofResponse | null>(null);
  readonly autoFetch = input<boolean>(true);

  private readonly liveSocialProof = signal<IPublicSocialProofResponse | null>(null);
  private sub?: Subscription;

  readonly resolvedProof = computed<IPublicSocialProofResponse | null>(
    () => this.liveSocialProof() ?? this.initialSocialProof()
  );

  readonly isVisible = computed<boolean>(() => {
    if (!this.showPublicSocialProof()) return false;
    const proof = this.resolvedProof();
    return Boolean(proof?.enabled && proof.stats);
  });

  readonly metrics = computed<ISocialProofMetricItem[]>(() => {
    const stats = this.resolvedProof()?.stats;
    if (!stats) return [];
    return [
      {
        key: 'students',
        icon: 'users',
        value: Number(stats.totalStudents ?? 0),
        labelAr: 'طلاب المنصة المسجلون',
        labelEn: 'Registered Students'
      },
      {
        key: 'assessments',
        icon: 'check-circle',
        value: Number(stats.totalAssessmentsSolved ?? 0),
        labelAr: 'اختبار وتقييم محلول',
        labelEn: 'Assessments Solved'
      },
      {
        key: 'handouts',
        icon: 'book-open',
        value: Number(stats.totalDownloads ?? 0),
        labelAr: 'مرات استعراض المذكرات',
        labelEn: 'Study Handout Views'
      },
      {
        key: 'placement',
        icon: 'target',
        value: Number(stats.placementTestsTaken ?? 0),
        labelAr: 'اختبار تحديد مستوى',
        labelEn: 'Placement Tests Taken'
      }
    ];
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId) || !this.autoFetch() || !this.showPublicSocialProof()) {
      return;
    }
    this.sub = this.discoveryService.getSocialProof().subscribe((res) => {
      this.liveSocialProof.set(res);
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  formatCount(val: number): string {
    try {
      return new Intl.NumberFormat(this.langService.isArabic() ? 'ar-EG-u-nu-latn' : 'en-US').format(val);
    } catch {
      return String(val);
    }
  }
}
