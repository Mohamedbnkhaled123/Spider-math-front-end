import { Component, ChangeDetectionStrategy, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { ProgressiveBlurImgDirective } from '../../../../shared/directives/progressive-blur-img.directive';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { IHonorBoardItem } from '../../../../core/services/public-discovery.models';
import { IHallOfFameCopy } from '../landing-cms-copy.util';

export interface IPodiumSlotView {
  readonly position: 1 | 2 | 3;
  readonly item: IHonorBoardItem;
  readonly cardClass: string;
  readonly rankClass: string;
  readonly badgeClass: string;
  readonly avatarRingClass: string;
  readonly avatarInnerBorderClass: string;
  readonly avatarIconSize: number;
  readonly avatarIconClass: string;
  readonly nameClass: string;
  readonly systemClass: string;
  readonly achievementClass: string;
  readonly statBoxClass: string;
  readonly statValueClass: string;
  readonly statLabelClass: string;
  readonly defaultBadgeAr: string;
  readonly defaultBadgeEn: string;
  readonly fallbackAccuracy: number;
}

@Component({
  selector: 'app-landing-hall-of-fame',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent, ProgressiveBlurImgDirective],
  templateUrl: './landing-hall-of-fame.component.html',
  styles: [`
    .landing-deep-section {
      contain: layout style;
      content-visibility: auto;
      contain-intrinsic-size: auto 900px;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LandingHallOfFameComponent {
  readonly langService = inject(LangService);

  readonly topThree = input<readonly IHonorBoardItem[]>([]);
  readonly honorsList = input<readonly IHonorBoardItem[]>([]);
  readonly sectionCopy = input.required<IHallOfFameCopy>();

  readonly podiumSlots = computed<IPodiumSlotView[]>(() => {
    const list = this.topThree();
    const slots: IPodiumSlotView[] = [];

    if (list.length > 1) {
      slots.push({
        position: 2,
        item: list[1],
        cardClass: 'spider-rim-glass-card w-full min-w-0 max-w-full rounded-[2rem] p-6 sm:p-7 relative overflow-hidden text-center flex flex-col justify-between shadow-xl order-2 md:order-1',
        rankClass: 'text-2xl font-black font-numeric text-text-primary/90',
        badgeClass: 'px-3 pt-1.5 pb-1 rounded-full text-xs font-bold bg-white/10 dark:bg-white/10 text-text-secondary border border-white/20 shadow-sm inline-flex items-center justify-center leading-normal',
        avatarRingClass: 'relative w-20 h-20 sm:w-24 sm:h-24 aspect-square shrink-0 mx-auto my-3 rounded-full p-1 bg-gradient-to-tr from-purple-500/40 via-slate-300/40 to-blue-400/40 shadow-lg flex items-center justify-center',
        avatarInnerBorderClass: 'w-full h-full rounded-full bg-surface-bg flex items-center justify-center overflow-hidden border border-white/30',
        avatarIconSize: 36,
        avatarIconClass: 'text-purple-400 dark:text-purple-300',
        nameClass: 'font-academic-serif text-lg sm:text-xl font-bold text-text-primary mt-2',
        systemClass: 'text-xs text-text-muted mt-1 font-medium',
        achievementClass: 'text-[11px] text-brand-secondary font-semibold mt-1',
        statBoxClass: 'mt-6 rounded-2xl bg-surface-bg/70 border border-surface-border p-3.5 grid grid-cols-2 divide-x rtl:divide-x-reverse divide-surface-border text-center',
        statValueClass: 'text-base sm:text-lg font-black font-numeric text-text-primary block',
        statLabelClass: 'text-[10px] text-text-muted uppercase font-bold tracking-wider',
        defaultBadgeAr: 'المركز الثاني',
        defaultBadgeEn: '2nd',
        fallbackAccuracy: 98.5
      });
    }

    if (list.length > 0) {
      slots.push({
        position: 1,
        item: list[0],
        cardClass: 'spider-rim-glass-card !overflow-visible w-full min-w-0 max-w-full rounded-[2rem] p-6 sm:p-8 pt-8 sm:pt-9 relative text-center md:-translate-y-6 border-brand-gold/60 shadow-2xl flex flex-col justify-between order-1 md:order-2 mt-6 md:mt-0',
        rankClass: 'text-3xl font-black font-numeric text-brand-gold',
        badgeClass: 'px-3.5 pt-1.5 pb-1 rounded-full text-xs font-black bg-brand-gold/20 text-brand-gold border border-brand-gold/50 shadow-sm inline-flex items-center justify-center leading-normal',
        avatarRingClass: 'relative w-24 h-24 sm:w-28 sm:h-28 aspect-square shrink-0 mx-auto my-3 rounded-full p-1 bg-gradient-to-tr from-amber-600 via-brand-gold to-yellow-200 shadow-gold-glow flex items-center justify-center',
        avatarInnerBorderClass: 'w-full h-full rounded-full bg-surface-bg flex items-center justify-center overflow-hidden border-2 border-brand-gold/60',
        avatarIconSize: 44,
        avatarIconClass: 'text-brand-gold',
        nameClass: 'font-academic-serif text-xl sm:text-2xl font-black text-text-primary mt-2',
        systemClass: 'text-xs sm:text-sm text-brand-gold font-bold mt-1',
        achievementClass: 'text-xs text-text-secondary font-semibold mt-1',
        statBoxClass: 'mt-6 rounded-2xl bg-brand-gold/15 border border-brand-gold/35 p-4 grid grid-cols-2 divide-x rtl:divide-x-reverse divide-brand-gold/35 text-center shadow-sm',
        statValueClass: 'text-lg sm:text-xl font-black font-numeric text-brand-gold block',
        statLabelClass: 'text-[10px] text-brand-gold/90 uppercase font-black tracking-wider',
        defaultBadgeAr: 'المركز الأول',
        defaultBadgeEn: '1st',
        fallbackAccuracy: 99.8
      });
    }

    if (list.length > 2) {
      slots.push({
        position: 3,
        item: list[2],
        cardClass: 'spider-rim-glass-card w-full min-w-0 max-w-full rounded-[2rem] p-6 sm:p-7 relative overflow-hidden text-center flex flex-col justify-between shadow-xl order-3 md:order-3',
        rankClass: 'text-2xl font-black font-numeric text-amber-700 dark:text-amber-500',
        badgeClass: 'px-3 pt-1.5 pb-1 rounded-full text-xs font-bold bg-amber-600/15 text-amber-700 dark:text-amber-400 border border-amber-600/30 shadow-sm inline-flex items-center justify-center leading-normal',
        avatarRingClass: 'relative w-20 h-20 sm:w-24 sm:h-24 aspect-square shrink-0 mx-auto my-3 rounded-full p-1 bg-gradient-to-tr from-amber-800 via-amber-600 to-amber-400 shadow-md flex items-center justify-center',
        avatarInnerBorderClass: 'w-full h-full rounded-full bg-surface-bg flex items-center justify-center overflow-hidden border border-amber-700/30',
        avatarIconSize: 36,
        avatarIconClass: 'text-amber-600 dark:text-amber-400',
        nameClass: 'font-academic-serif text-lg sm:text-xl font-bold text-text-primary mt-2',
        systemClass: 'text-xs text-text-muted mt-1 font-medium',
        achievementClass: 'text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-1',
        statBoxClass: 'mt-6 rounded-2xl bg-surface-bg/70 border border-surface-border p-3.5 grid grid-cols-2 divide-x rtl:divide-x-reverse divide-surface-border text-center',
        statValueClass: 'text-base sm:text-lg font-black font-numeric text-text-primary block',
        statLabelClass: 'text-[10px] text-text-muted uppercase font-bold tracking-wider',
        defaultBadgeAr: 'المركز الثالث',
        defaultBadgeEn: '3rd',
        fallbackAccuracy: 97.2
      });
    }

    return slots;
  });
}
