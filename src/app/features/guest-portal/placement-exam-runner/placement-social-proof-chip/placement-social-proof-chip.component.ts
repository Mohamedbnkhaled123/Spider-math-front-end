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
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { PublicDiscoveryService } from '../../../../core/services/public-discovery.service';
import { IPublicSocialProofResponse } from '../../../../core/services/analytics.models';

@Component({
  selector: 'app-placement-social-proof-chip',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './placement-social-proof-chip.component.html',
  styleUrl: './placement-social-proof-chip.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-block' }
})
export class PlacementSocialProofChipComponent implements OnInit, OnDestroy {
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly langService = inject(LangService);

  readonly showPublicSocialProof = input<boolean>(true);
  readonly socialProof = input<IPublicSocialProofResponse | null>(null);
  readonly autoFetch = input<boolean>(true);
  readonly compact = input<boolean>(false);

  private readonly liveProof = signal<IPublicSocialProofResponse | null>(null);
  private sub?: Subscription;

  readonly resolvedProof = computed<IPublicSocialProofResponse | null>(
    () => this.liveProof() ?? this.socialProof()
  );

  readonly isVisible = computed<boolean>(() => {
    if (!this.showPublicSocialProof()) return false;
    const proof = this.resolvedProof();
    return Boolean(proof?.enabled && proof.stats);
  });

  readonly formattedPlacementCount = computed<string>(() => {
    const count = Number(this.resolvedProof()?.stats?.placementTestsTaken ?? 0);
    try {
      return new Intl.NumberFormat(this.langService.isArabic() ? 'ar-EG-u-nu-latn' : 'en-US').format(count);
    } catch {
      return String(count);
    }
  });

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId) || !this.autoFetch() || !this.showPublicSocialProof()) {
      return;
    }
    if (this.socialProof()?.stats) {
      return;
    }
    this.sub = this.discoveryService.getSocialProof().subscribe((res) => {
      this.liveProof.set(res);
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}
