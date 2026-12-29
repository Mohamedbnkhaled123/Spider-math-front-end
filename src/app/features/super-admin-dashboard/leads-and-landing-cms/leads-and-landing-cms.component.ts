import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
  inject,
  effect,
  OnInit
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { UnitsSubscriptionsService } from '../../../core/services/units-subscriptions.service';
import { AdminCmsApiService } from './services/admin-cms-api.service';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import {
  CmsConfigAdminItem,
  LeadAdminItem
} from './leads-and-landing-cms.models';
import {
  TestimonialsService,
  AdminTestimonialItem
} from '../../../core/services/testimonials.service';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { createDefaultEditableCms } from './cms-honor-board.defaults';
import { LeadsCrmPanelComponent } from './leads-crm-panel/leads-crm-panel.component';
import { CmsLocaleCopyTabComponent } from './cms-locale-copy-tab/cms-locale-copy-tab.component';
import { CmsShowcasedUnitsTabComponent } from './cms-showcased-units-tab/cms-showcased-units-tab.component';
import { CmsTestimonialsTabComponent } from './cms-testimonials-tab/cms-testimonials-tab.component';
import { CmsHonorBoardTabComponent } from './cms-honor-board-tab/cms-honor-board-tab.component';
import { CmsAnalyticsSocialTabComponent } from './cms-analytics-social-tab/cms-analytics-social-tab.component';
import { CmsCertificatesTabComponent } from './cms-certificates-tab/cms-certificates-tab.component';
import { readSessionUiState, writeSessionUiState } from '../../../core/utils/session-ui-state.util';

/**
 * Spider Math Educational Platform (v2.2)
 * Phase 14: Leads CRM & Landing Page CMS Coordinator
 */
@Component({
  selector: 'app-leads-and-landing-cms',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    LeadsCrmPanelComponent,
    CmsLocaleCopyTabComponent,
    CmsShowcasedUnitsTabComponent,
    CmsTestimonialsTabComponent,
    CmsHonorBoardTabComponent,
    CmsAnalyticsSocialTabComponent,
    CmsCertificatesTabComponent
  ],
  templateUrl: './leads-and-landing-cms.component.html',
  styleUrl: './leads-and-landing-cms.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LeadsAndLandingCmsComponent implements OnInit {
  readonly langService = inject(LangService);
  private readonly unitsService = inject(UnitsSubscriptionsService);
  private readonly adminCmsApi = inject(AdminCmsApiService);
  private readonly testimonialsService = inject(TestimonialsService);
  private readonly discoveryService = inject(PublicDiscoveryService);

  // Inputs & Outputs
  readonly leadsList = input.required<LeadAdminItem[]>();
  readonly cmsConfig = input.required<CmsConfigAdminItem>();
  readonly isLoading = input<boolean>(false);

  readonly cmsConfigSaved = output<CmsConfigAdminItem>();
  readonly leadStatusUpdated = output<{
    leadId: string;
    status: 'NEW' | 'CONTACTED' | 'REGISTERED';
  }>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  // Active CMS Tab
  readonly activeCmsTab = signal<'AR' | 'EN' | 'GENERAL' | 'UNITS' | 'TESTIMONIALS' | 'HONOR_BOARD' | 'ANALYTICS_SOCIAL' | 'CERTIFICATES'>(
    readSessionUiState<'AR' | 'EN' | 'GENERAL' | 'UNITS' | 'TESTIMONIALS' | 'HONOR_BOARD' | 'ANALYTICS_SOCIAL' | 'CERTIFICATES'>('spider_admin_cms_tab_v1') || 'AR'
  );
  private readonly _persistCmsTab = effect(() => writeSessionUiState('spider_admin_cms_tab_v1', this.activeCmsTab()));

  // Local Editable Copy of CMS Config
  readonly editableCms = signal<CmsConfigAdminItem>(createDefaultEditableCms());
  readonly isAutoSavingToggle = signal<boolean>(false);
  private hasPendingLocalEdits = false;
  private lastSyncedConfigSnapshot = '';

  // Dynamic Qualification Inputs
  readonly newQualAr = signal<string>('');
  readonly newQualEn = signal<string>('');

  // Showcased Units & Testimonials State (hydrated on mount so tab header badges reflect live counts)
  readonly allUnits = signal<any[]>([]);
  readonly isLoadingUnits = signal<boolean>(false);
  readonly adminTestimonials = signal<AdminTestimonialItem[]>([]);
  readonly isLoadingTestimonials = signal<boolean>(false);

  readonly pendingTestimonialsCount = computed(
    () => this.adminTestimonials().filter((t) => !t.isApproved).length
  );

  constructor() {
    effect(() => {
      const config = this.cmsConfig();
      if (!config) return;
      const serialized = JSON.stringify(config);
      if (serialized === this.lastSyncedConfigSnapshot) return;
      if (this.hasPendingLocalEdits) return;
      this.lastSyncedConfigSnapshot = serialized;
      this.editableCms.set(JSON.parse(serialized));
    });
  }

  ngOnInit(): void {
    this.fetchUnits();
    this.loadAdminTestimonials();
  }

  fetchUnits(): void {
    this.isLoadingUnits.set(true);
    this.unitsService.getRawUnits().subscribe({
      next: (res) => {
        this.allUnits.set(res?.data || []);
        this.isLoadingUnits.set(false);
      },
      error: () => {
        this.allUnits.set([]);
        this.isLoadingUnits.set(false);
      }
    });
  }

  loadAdminTestimonials(): void {
    this.isLoadingTestimonials.set(true);
    this.testimonialsService.getAllAdminTestimonials().subscribe({
      next: (res) => {
        this.adminTestimonials.set(res.data || []);
        this.isLoadingTestimonials.set(false);
      },
      error: () => {
        this.isLoadingTestimonials.set(false);
      }
    });
  }

  addQualificationAr(): void {
    const text = this.newQualAr().trim();
    if (!text) return;
    this.editableCms.update((cfg) => ({
      ...cfg,
      teacherQualificationsAr: [...(cfg.teacherQualificationsAr || []), text]
    }));
    this.newQualAr.set('');
  }

  removeQualificationAr(index: number): void {
    this.editableCms.update((cfg) => ({
      ...cfg,
      teacherQualificationsAr: (cfg.teacherQualificationsAr || []).filter((_, i) => i !== index)
    }));
  }

  addQualificationEn(): void {
    const text = this.newQualEn().trim();
    if (!text) return;
    this.editableCms.update((cfg) => ({
      ...cfg,
      teacherQualificationsEn: [...(cfg.teacherQualificationsEn || []), text]
    }));
    this.newQualEn.set('');
  }

  removeQualificationEn(index: number): void {
    this.editableCms.update((cfg) => ({
      ...cfg,
      teacherQualificationsEn: (cfg.teacherQualificationsEn || []).filter((_, i) => i !== index)
    }));
  }

  onLocalCmsChange(updated: CmsConfigAdminItem): void {
    this.hasPendingLocalEdits = true;
    this.editableCms.set(updated);
  }

  toggleAnnouncementActive(): void {
    const previous = this.editableCms();
    const nextActive = !previous.isAnnouncementActive;
    const updated: CmsConfigAdminItem = { ...previous, isAnnouncementActive: nextActive };
    this.editableCms.set(updated);
    this.persistQuickToggle(
      {
        isAnnouncementActive: nextActive,
        is_announcement_active: nextActive,
        announcementBannerText: updated.announcementBannerText,
        announcementBannerTextEn: updated.announcementBannerTextEn
      },
      updated,
      previous,
      nextActive ? 'تم تفعيل شريط الإعلانات ونشره فورياً' : 'تم إخفاء شريط الإعلانات وحفظ التغيير'
    );
  }

  setAcademicTerm(term: 'TERM_1' | 'TERM_2'): void {
    this.hasPendingLocalEdits = true;
    this.editableCms.update((cfg) => ({
      ...cfg,
      activeAcademicTerm: term
    }));
  }

  onShowcasedUnitsChanged(unitIds: string[]): void {
    const previous = this.editableCms();
    const normalizedIds = Array.from(new Set((unitIds || []).filter((id) => Boolean(id))));
    const updated: CmsConfigAdminItem = { ...previous, landingUnitIds: normalizedIds };
    this.editableCms.set(updated);
    this.persistQuickToggle(
      { landingUnitIds: normalizedIds, landing_unit_ids: normalizedIds },
      updated,
      previous,
      normalizedIds.length > 0
        ? `تم حفظ الوحدات المعروضة (${normalizedIds.length}) ونشرها فورياً`
        : 'تم تحديث الوحدات المعروضة (سيتم عرض كل الوحدات المنشورة)'
    );
  }

  private persistQuickToggle(
    patchPayload: Record<string, unknown>,
    updatedSnapshot: CmsConfigAdminItem,
    previousSnapshot: CmsConfigAdminItem,
    successMessage: string
  ): void {
    this.isAutoSavingToggle.set(true);
    this.adminCmsApi.saveCmsConfig(patchPayload).subscribe({
      next: () => {
        this.isAutoSavingToggle.set(false);
        this.discoveryService.invalidateLandingCache();
        this.lastSyncedConfigSnapshot = JSON.stringify(updatedSnapshot);
        this.cmsConfigSaved.emit(updatedSnapshot);
        this.toastTriggered.emit({ text: successMessage, type: 'success' });
      },
      error: (err) => {
        this.isAutoSavingToggle.set(false);
        this.editableCms.set(previousSnapshot);
        this.toastTriggered.emit({
          text: err?.error?.message || 'تعذر حفظ التغيير. تحقق من الاتصال وأعد المحاولة.',
          type: 'error'
        });
      }
    });
  }

  saveCms(): void {
    const payload = this.editableCms();
    this.adminCmsApi.saveCmsConfig(payload).subscribe({
      next: () => {
        this.hasPendingLocalEdits = false;
        this.lastSyncedConfigSnapshot = JSON.stringify(payload);
        this.discoveryService.invalidateLandingCache();
        this.cmsConfigSaved.emit(payload);
        this.toastTriggered.emit({
          text: 'تم حفظ ونشر التعديلات',
          type: 'success'
        });
      },
      error: (err) => {
        this.toastTriggered.emit({
          text: err?.error?.message || 'تعذر الحفظ. تحقق من البيانات.',
          type: 'error'
        });
      }
    });
  }
}
