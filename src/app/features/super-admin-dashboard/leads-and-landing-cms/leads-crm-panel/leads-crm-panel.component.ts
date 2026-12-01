import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { LeadAdminItem } from '../leads-and-landing-cms.models';

@Component({
  selector: 'app-leads-crm-panel',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './leads-crm-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LeadsCrmPanelComponent {
  readonly langService = inject(LangService);
  private readonly http = inject(HttpClient);

  readonly leadsList = input.required<LeadAdminItem[]>();
  readonly isLoading = input<boolean>(false);

  readonly leadStatusUpdated = output<{ leadId: string; status: 'NEW' | 'CONTACTED' | 'REGISTERED' }>();
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  openWhatsAppLead(phone: string): void {
    let clean = (phone || '').replace(/\D/g, '');
    if (!clean) {
      this.toastTriggered.emit({
        text: this.langService.isArabic() ? 'لا يوجد رقم هاتف مسجل لهذا الطالب.' : 'No phone number registered for this lead.',
        type: 'warning'
      });
      return;
    }
    if (clean.startsWith('0')) {
      clean = '2' + clean;
    }
    const url = `https://wa.me/${clean}?text=${encodeURIComponent(
      'أهلاً بحضرتك من منصة سبايدر ماث مع المهندسة هبة عبدالوهاب. بخصوص استفسارك عن الاشتراك:'
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  setLeadStatus(lead: LeadAdminItem, status: 'NEW' | 'CONTACTED' | 'REGISTERED'): void {
    const backendStatus =
      status === 'CONTACTED'
        ? 'CONTACTED_WHATSAPP'
        : status === 'REGISTERED'
          ? 'CONVERTED_SUBSCRIBER'
          : 'NEW';
    this.http.patch(`/api/v1/admin/leads/${lead.id}/status`, { status: backendStatus }).subscribe({
      next: () => {
        this.leadStatusUpdated.emit({ leadId: lead.id, status });
        this.toastTriggered.emit({
          text: this.langService.isArabic() ? 'تم تحديث حالة العميل بنجاح.' : `Lead status updated to ${status}.`,
          type: 'success'
        });
      },
      error: (err) => {
        this.toastTriggered.emit({
          text: err?.error?.message || 'تعذر تحديث حالة العميل.',
          type: 'error'
        });
      }
    });
  }
}
