import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { LeadsAndLandingCmsComponent } from './leads-and-landing-cms.component';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';
import { AdminDashboardDataService } from '../services/admin-dashboard-data.service';
import { CmsConfigAdminItem, LeadAdminItem } from './leads-and-landing-cms.models';

describe('LeadsAndLandingCmsComponent', () => {
  let component: LeadsAndLandingCmsComponent;
  let fixture: ComponentFixture<LeadsAndLandingCmsComponent>;
  let httpMock: HttpTestingController;
  let discoveryService: PublicDiscoveryService;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LeadsAndLandingCmsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LeadsAndLandingCmsComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    discoveryService = TestBed.inject(PublicDiscoveryService);
    fixture.componentRef.setInput('leadsList', []);
    fixture.componentRef.setInput('cmsConfig', {
      heroHeadlineAr: 'Hero Title',
      heroSubheadlineAr: 'Hero Subtitle',
      announcementBannerText: 'Announcement',
      isAnnouncementActive: true,
      supportWhatsapp: '01012345678',
      activeAcademicYear: '2026 / 2027'
    });
    fixture.detectChanges();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('should create leads and landing cms component', () => {
    expect(component).toBeTruthy();
  });

  it('should add qualification in Arabic to CMS config', () => {
    const initialCount = component.editableCms().teacherQualificationsAr?.length || 0;
    component.newQualAr.set('خبير معتمد في تدريس الرياضيات');
    component.addQualificationAr();
    expect(component.editableCms().teacherQualificationsAr?.length).toBe(initialCount + 1);
  });

  it('should render mobile-safe responsive classes on Arabic qualification add row and items', () => {
    const hostEl = fixture.nativeElement as HTMLElement;
    const addRow = hostEl.querySelector('[data-testid="qual-add-row-ar"]') as HTMLElement | null;
    const addInput = addRow?.querySelector('input') as HTMLInputElement | null;
    const addBtn = hostEl.querySelector('[data-testid="qual-add-btn-ar"]') as HTMLButtonElement | null;

    expect(addRow).toBeTruthy();
    expect(addRow?.classList.contains('flex-col')).toBeTrue();
    expect(addRow?.classList.contains('sm:flex-row')).toBeTrue();
    expect(addRow?.classList.contains('min-w-0')).toBeTrue();

    expect(addInput).toBeTruthy();
    expect(addInput?.classList.contains('w-full')).toBeTrue();
    expect(addInput?.classList.contains('sm:flex-1')).toBeTrue();
    expect(addInput?.classList.contains('min-w-0')).toBeTrue();

    expect(addBtn).toBeTruthy();
    expect(addBtn?.classList.contains('w-full')).toBeTrue();
    expect(addBtn?.classList.contains('sm:w-auto')).toBeTrue();
    expect(addBtn?.classList.contains('shrink-0')).toBeTrue();
    expect(addBtn?.classList.contains('whitespace-nowrap')).toBeTrue();

    component.newQualAr.set('بكالوريوس هندسة قسم نظم وحاسبات تقدير عام جيد جدا مع مرتبة الشرف جامعة الأزهر');
    component.addQualificationAr();
    fixture.detectChanges();

    const qualItem = hostEl.querySelector('[data-testid="qual-item-ar"]') as HTMLElement | null;
    const deleteBtn = qualItem?.querySelector('button') as HTMLButtonElement | null;
    const textSpan = qualItem?.querySelector('span.break-words') as HTMLElement | null;

    expect(qualItem).toBeTruthy();
    expect(qualItem?.classList.contains('gap-3')).toBeTrue();
    expect(qualItem?.classList.contains('min-w-0')).toBeTrue();
    expect(deleteBtn?.classList.contains('shrink-0')).toBeTrue();
    expect(deleteBtn?.classList.contains('whitespace-nowrap')).toBeTrue();
    expect(textSpan?.classList.contains('break-words')).toBeTrue();
  });

  it('should render mobile-safe responsive classes on English qualification add row and items', () => {
    component.activeCmsTab.set('EN');
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const addRow = hostEl.querySelector('[data-testid="qual-add-row-en"]') as HTMLElement | null;
    const addInput = addRow?.querySelector('input') as HTMLInputElement | null;
    const addBtn = hostEl.querySelector('[data-testid="qual-add-btn-en"]') as HTMLButtonElement | null;

    expect(addRow).toBeTruthy();
    expect(addRow?.classList.contains('flex-col')).toBeTrue();
    expect(addRow?.classList.contains('sm:flex-row')).toBeTrue();
    expect(addRow?.classList.contains('min-w-0')).toBeTrue();

    expect(addInput).toBeTruthy();
    expect(addInput?.classList.contains('w-full')).toBeTrue();
    expect(addInput?.classList.contains('sm:flex-1')).toBeTrue();
    expect(addInput?.classList.contains('min-w-0')).toBeTrue();

    expect(addBtn).toBeTruthy();
    expect(addBtn?.classList.contains('w-full')).toBeTrue();
    expect(addBtn?.classList.contains('sm:w-auto')).toBeTrue();
    expect(addBtn?.classList.contains('shrink-0')).toBeTrue();
    expect(addBtn?.classList.contains('whitespace-nowrap')).toBeTrue();

    component.newQualEn.set('Certified SAT/EST/ACT Math Instructor with 14+ Years Experience');
    component.addQualificationEn();
    fixture.detectChanges();

    const qualItem = hostEl.querySelector('[data-testid="qual-item-en"]') as HTMLElement | null;
    const deleteBtn = qualItem?.querySelector('button') as HTMLButtonElement | null;
    const textSpan = qualItem?.querySelector('span.break-words') as HTMLElement | null;

    expect(qualItem).toBeTruthy();
    expect(qualItem?.classList.contains('gap-3')).toBeTrue();
    expect(qualItem?.classList.contains('min-w-0')).toBeTrue();
    expect(deleteBtn?.classList.contains('shrink-0')).toBeTrue();
    expect(deleteBtn?.classList.contains('whitespace-nowrap')).toBeTrue();
    expect(textSpan?.classList.contains('break-words')).toBeTrue();
  });

  it('should render new dynamic CMS section fields across AR, EN, and HONOR_BOARD tabs and exclude removed schedules section', () => {
    const hostEl = fixture.nativeElement as HTMLElement;

    expect(hostEl.querySelector('[data-testid="cms-about-headline-ar"]')).toBeTruthy();
    expect(hostEl.querySelector('[data-testid="cms-placement-ribbon-ar"]')).toBeTruthy();
    expect(hostEl.querySelector('[data-testid="cms-schedule-title-ar"]')).toBeFalsy();
    expect(hostEl.querySelector('[data-testid="cms-testimonials-title-ar"]')).toBeTruthy();

    component.activeCmsTab.set('EN');
    fixture.detectChanges();
    expect(hostEl.querySelector('[data-testid="cms-about-headline-en"]')).toBeTruthy();
    expect(hostEl.querySelector('[data-testid="cms-placement-ribbon-en"]')).toBeTruthy();
    expect(hostEl.querySelector('[data-testid="cms-schedule-title-en"]')).toBeFalsy();
    expect(hostEl.querySelector('[data-testid="cms-testimonials-title-en"]')).toBeTruthy();

    component.activeCmsTab.set('HONOR_BOARD');
    fixture.detectChanges();
    expect(hostEl.querySelector('[data-testid="cms-honor-cta-title-ar"]')).toBeTruthy();
  });

  it('should invalidate PublicDiscoveryService landing cache when saveCms succeeds', () => {
    const invalidateSpy = spyOn(discoveryService, 'invalidateLandingCache').and.callThrough();
    const emittedConfigs: any[] = [];
    component.cmsConfigSaved.subscribe((cfg) => emittedConfigs.push(cfg));

    component.editableCms.update((cfg) => ({
      ...cfg,
      placementRibbonAr: 'تقييم مجاني',
      placementHeadlineAr: 'اختبر مستواك الآن',
      testimonialsTitleAr: 'تجارب الطلاب'
    }));

    component.saveCms();

    const req = httpMock.expectOne('/api/v1/admin/cms-config');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.placementRibbonAr).toBe('تقييم مجاني');
    req.flush({ success: true, data: component.editableCms() });

    expect(invalidateSpy).toHaveBeenCalled();
    expect(emittedConfigs.length).toBe(1);
    expect(emittedConfigs[0].placementHeadlineAr).toBe('اختبر مستواك الآن');
  });

  it('should immediately persist announcement toggle and showcased units changes without needing manual Save click', () => {
    const emittedConfigs: CmsConfigAdminItem[] = [];
    component.cmsConfigSaved.subscribe((cfg) => emittedConfigs.push(cfg));

    const initialActive = Boolean(component.editableCms().isAnnouncementActive);
    component.toggleAnnouncementActive();

    const toggleReq = httpMock.expectOne('/api/v1/admin/cms-config');
    expect(toggleReq.request.method).toBe('PUT');
    expect(toggleReq.request.body.isAnnouncementActive).toBe(!initialActive);
    expect(toggleReq.request.body.is_announcement_active).toBe(!initialActive);
    toggleReq.flush({ success: true, data: component.editableCms() });

    expect(component.editableCms().isAnnouncementActive).toBe(!initialActive);
    expect(emittedConfigs.length).toBe(1);

    component.onShowcasedUnitsChanged(['unit_a', 'unit_b']);
    const unitsReq = httpMock.expectOne('/api/v1/admin/cms-config');
    expect(unitsReq.request.method).toBe('PUT');
    expect(unitsReq.request.body.landingUnitIds).toEqual(['unit_a', 'unit_b']);
    unitsReq.flush({ success: true, data: component.editableCms() });

    expect(component.editableCms().landingUnitIds).toEqual(['unit_a', 'unit_b']);
    expect(emittedConfigs.length).toBe(2);
  });

  it('should map backend LeadModel phone, placement_score_pct, and lead_status in AdminDashboardDataService.fetchLeads()', () => {
    const dataService = TestBed.inject(AdminDashboardDataService);
    let mappedLeads: LeadAdminItem[] = [];

    dataService.fetchLeads().subscribe((leads) => {
      mappedLeads = leads;
    });

    const req = httpMock.expectOne('/api/v1/admin/leads');
    expect(req.request.method).toBe('GET');
    req.flush({
      success: true,
      data: [
        {
          _id: 'lead_1',
          full_name: 'أحمد محمود',
          phone: '01099887766',
          curriculum: 'EGYPTIAN',
          grade_level: 'PREP_3',
          placement_score_pct: 85,
          lead_status: 'NEW',
          createdAt: '2026-12-01T10:00:00.000Z'
        },
        {
          _id: 'lead_2',
          full_name: 'سارة علي',
          phone: '+201122334455',
          curriculum: 'GULF',
          grade_level: 'GRADE_10',
          placement_score_pct: 92,
          lead_status: 'CONTACTED_WHATSAPP',
          createdAt: '2026-12-01T11:00:00.000Z'
        },
        {
          _id: 'lead_3',
          full_name: 'عمر حسن',
          phone: '01234567890',
          curriculum: 'INTERNATIONAL',
          grade_level: 'IGCSE',
          placement_score_pct: 78,
          lead_status: 'CONVERTED_SUBSCRIBER',
          createdAt: '2026-12-01T12:00:00.000Z'
        }
      ]
    });

    expect(mappedLeads.length).toBe(3);
    expect(mappedLeads[0].studentPhone).toBe('01099887766');
    expect(mappedLeads[0].placementScore).toBe(85);
    expect(mappedLeads[0].status).toBe('NEW');

    expect(mappedLeads[1].studentPhone).toBe('+201122334455');
    expect(mappedLeads[1].placementScore).toBe(92);
    expect(mappedLeads[1].status).toBe('CONTACTED');

    expect(mappedLeads[2].studentPhone).toBe('01234567890');
    expect(mappedLeads[2].status).toBe('REGISTERED');
  });

  it('should display lead phone number in dashboard, open WhatsApp with student phone, and patch CONTACTED_WHATSAPP status', () => {
    const lead: LeadAdminItem = {
      id: 'lead_crm_1',
      fullName: 'يوسف خالد',
      studentPhone: '01099887766',
      parentPhone: '',
      curriculum: 'EGYPTIAN',
      gradeLevel: 'PREP_3',
      governorate: 'القاهرة',
      placementScore: 88,
      status: 'NEW',
      createdAt: '2026-12-01'
    };

    fixture.componentRef.setInput('leadsList', [lead]);
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    expect(hostEl.textContent).toContain('01099887766');
    expect(hostEl.textContent).toContain('88%');

    const openSpy = spyOn(window, 'open');
    const whatsappBtn = hostEl.querySelector('tbody button.bg-emerald-600') as HTMLButtonElement | null;
    expect(whatsappBtn).toBeTruthy();
    whatsappBtn?.click();
    expect(openSpy).toHaveBeenCalledWith(
      jasmine.stringMatching(/^https:\/\/wa\.me\/201099887766\?text=/),
      '_blank',
      'noopener,noreferrer'
    );

    const statusEvents: Array<{ leadId: string; status: string }> = [];
    component.leadStatusUpdated.subscribe((e) => statusEvents.push(e));

    const markContactedBtn = hostEl.querySelector('tbody button[title]') as HTMLButtonElement | null;
    expect(markContactedBtn).toBeTruthy();
    markContactedBtn?.click();

    const patchReq = httpMock.expectOne('/api/v1/admin/leads/lead_crm_1/status');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ status: 'CONTACTED_WHATSAPP' });
    patchReq.flush({ success: true, data: { _id: 'lead_crm_1', lead_status: 'CONTACTED_WHATSAPP' } });

    expect(statusEvents).toEqual([{ leadId: 'lead_crm_1', status: 'CONTACTED' }]);
  });

  it('should manage public social proof toggle and daily motivational messages in ANALYTICS_SOCIAL tab', () => {
    component.activeCmsTab.set('ANALYTICS_SOCIAL');
    fixture.detectChanges();

    const hostEl = fixture.nativeElement as HTMLElement;
    const toggleBtn = hostEl.querySelector('[data-testid="cms-social-proof-toggle"]') as HTMLButtonElement | null;
    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn?.getAttribute('aria-checked')).toBe('true');

    toggleBtn?.click();
    fixture.detectChanges();
    expect(component.editableCms().showPublicSocialProof).toBeFalse();

    const arInput = hostEl.querySelector('[data-testid="cms-new-message-ar"]') as HTMLInputElement;
    const enInput = hostEl.querySelector('[data-testid="cms-new-message-en"]') as HTMLInputElement;
    const addBtn = hostEl.querySelector('[data-testid="cms-add-message-btn"]') as HTMLButtonElement;

    arInput.value = 'خطوة جديدة نحو التفوق الرياضي';
    arInput.dispatchEvent(new Event('input'));
    enInput.value = 'A fresh step toward math mastery';
    enInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    addBtn.click();
    fixture.detectChanges();
    expect(component.editableCms().dailyMotivationalMessages?.length).toBeGreaterThan(0);
  });
});
