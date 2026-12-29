import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { ConfirmDialogService } from '../../../../core/services/confirm-dialog.service';
import { LiveGroupsApiService } from '../live-groups-api.service';
import {
  LiveAttendanceRosterRow,
  LiveAttendanceStatus,
  LiveGroupAdminItem,
  cycleLiveAttendanceStatus,
  getAttendanceStatusLabel,
  getTodayDateKey
} from '../live-groups.models';

@Component({
  selector: 'app-live-attendance-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './live-attendance-panel.component.html',
  styleUrl: './live-attendance-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LiveAttendancePanelComponent {
  readonly langService = inject(LangService);
  private readonly api = inject(LiveGroupsApiService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly destroyRef = inject(DestroyRef);
  private rosterSub: Subscription | null = null;
  private rosterRequestSeq = 0;

  readonly groups = input.required<LiveGroupAdminItem[]>();
  readonly initialGroupId = input<string>('');
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  readonly selectedGroupId = signal<string>('');
  readonly selectedDateKey = signal<string>(getTodayDateKey());
  readonly isLoadingRoster = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly isDeleting = signal<boolean>(false);
  readonly isAlreadySaved = signal<boolean>(false);
  readonly entries = signal<LiveAttendanceRosterRow[]>([]);
  readonly expandedNoteStudentId = signal<string | null>(null);

  readonly counts = computed(() => {
    const list = this.entries();
    return {
      total: list.length,
      present: list.filter((e) => e.status === 'PRESENT').length,
      absent: list.filter((e) => e.status === 'ABSENT').length,
      late: list.filter((e) => e.status === 'LATE').length,
      excused: list.filter((e) => e.status === 'EXCUSED').length
    };
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.rosterSub?.unsubscribe();
      this.rosterSub = null;
    });

    effect(() => {
      const list = this.groups();
      const preferred = this.initialGroupId();
      const current = untracked(() => this.selectedGroupId());
      const dateKey = untracked(() => this.selectedDateKey());

      if (preferred && list.some((g) => g.id === preferred) && !current) {
        this.selectedGroupId.set(preferred);
        this.loadRoster(preferred, dateKey);
        return;
      }

      if (list.length > 0 && (!current || !list.some((g) => g.id === current))) {
        const nextId = list[0].id;
        this.selectedGroupId.set(nextId);
        this.loadRoster(nextId, dateKey);
      } else if (list.length === 0) {
        this.rosterSub?.unsubscribe();
        this.rosterSub = null;
        this.selectedGroupId.set('');
        this.entries.set([]);
      }
    });
  }

  onGroupChange(groupId: string): void {
    this.selectedGroupId.set(groupId);
    if (groupId) {
      this.loadRoster(groupId, this.selectedDateKey());
    } else {
      this.rosterSub?.unsubscribe();
      this.rosterSub = null;
      this.entries.set([]);
    }
  }

  onDateChange(dateKey: string): void {
    if (!dateKey) return;
    this.selectedDateKey.set(dateKey);
    const gid = this.selectedGroupId();
    if (gid) {
      this.loadRoster(gid, dateKey);
    }
  }

  loadRoster(groupId: string, dateKey: string): void {
    this.rosterSub?.unsubscribe();
    const seq = ++this.rosterRequestSeq;
    this.isLoadingRoster.set(true);
    this.expandedNoteStudentId.set(null);
    this.rosterSub = this.api.getSessionAttendance(groupId, dateKey).subscribe({
      next: (res) => {
        if (seq !== this.rosterRequestSeq) return;
        this.entries.set(res?.entries || []);
        this.isAlreadySaved.set(Boolean(res?.isSaved));
        this.isLoadingRoster.set(false);
      },
      error: (err) => {
        if (seq !== this.rosterRequestSeq) return;
        this.isLoadingRoster.set(false);
        this.entries.set([]);
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (this.langService.isArabic()
            ? 'تعذر تحميل كشف حضور المجموعة.'
            : 'Failed to load group attendance roster.');
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }

  cycleStudentStatus(studentId: string): void {
    this.entries.update((list) =>
      list.map((row) =>
        row.studentId === studentId
          ? { ...row, status: cycleLiveAttendanceStatus(row.status) }
          : row
      )
    );
  }

  markAllPresent(): void {
    this.entries.update((list) => list.map((row) => ({ ...row, status: 'PRESENT' })));
  }

  toggleNoteRow(studentId: string, event: Event): void {
    event.stopPropagation();
    this.expandedNoteStudentId.set(
      this.expandedNoteStudentId() === studentId ? null : studentId
    );
  }

  updateStudentNote(studentId: string, note: string): void {
    this.entries.update((list) =>
      list.map((row) => (row.studentId === studentId ? { ...row, note } : row))
    );
  }

  statusLabel(status: LiveAttendanceStatus): string {
    return getAttendanceStatusLabel(status, this.langService.isArabic());
  }

  saveAttendance(): void {
    const gid = this.selectedGroupId();
    const dateKey = this.selectedDateKey();
    const rows = this.entries();
    if (!gid || !dateKey || rows.length === 0) return;

    this.isSaving.set(true);
    this.api
      .saveSessionAttendance(
        gid,
        dateKey,
        rows.map((r) => ({
          student_id: r.studentId,
          status: r.status,
          note: r.note?.trim() || null
        }))
      )
      .subscribe({
        next: (result) => {
          this.isSaving.set(false);
          this.isAlreadySaved.set(true);
          const isAr = this.langService.isArabic();
          const alertInfo =
            result.notifiedParentsCount > 0
              ? isAr
                ? ` — تم إشعار ${result.notifiedParentsCount} ولي أمر بالغياب فوراً`
                : ` — notified ${result.notifiedParentsCount} parent(s) of absence`
              : '';
          this.toastTriggered.emit({
            text: isAr
              ? `تم حفظ الحضور بنجاح (${result.savedCount} طالب)${alertInfo}`
              : `Attendance saved (${result.savedCount} students)${alertInfo}`,
            type: 'success'
          });
        },
        error: (err) => {
          this.isSaving.set(false);
          const msg =
            err?.error?.error?.message ||
            err?.error?.message ||
            (this.langService.isArabic()
              ? 'تعذر حفظ سجل الحضور. يرجى المحاولة مرة أخرى.'
              : 'Unable to save attendance record.');
          this.toastTriggered.emit({ text: msg, type: 'error' });
        }
      });
  }

  async deleteAttendance(): Promise<void> {
    const gid = this.selectedGroupId();
    const dateKey = this.selectedDateKey();
    if (!gid || !dateKey || !this.isAlreadySaved() || this.isDeleting()) return;

    const isAr = this.langService.isArabic();
    const confirmed = await this.confirmDialog.confirm({
      title: isAr ? 'حذف سجل حضور هذا اليوم' : 'Delete Attendance Record',
      message: isAr
        ? `هل أنتِ متأكدة من حذف سجل حضور المجموعة بالكامل لتاريخ (${dateKey})؟ لن يُحتسب هذا اليوم في نسب حضور الطلاب.`
        : `Delete the entire group attendance record for ${dateKey}? This session will be removed from student attendance stats.`,
      confirmLabel: isAr ? 'نعم، احذف السجل' : 'Yes, Delete Record',
      cancelLabel: isAr ? 'إلغاء' : 'Cancel',
      icon: 'trash',
      isDestructive: true
    });
    if (!confirmed) return;

    this.isDeleting.set(true);
    this.api.deleteSessionAttendance(gid, dateKey).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.isAlreadySaved.set(false);
        this.toastTriggered.emit({
          text: isAr
            ? `تم حذف سجل حضور تاريخ (${dateKey}) بنجاح.`
            : `Attendance record for ${dateKey} deleted.`,
          type: 'success'
        });
        this.loadRoster(gid, dateKey);
      },
      error: (err) => {
        this.isDeleting.set(false);
        const msg =
          err?.error?.error?.message ||
          err?.error?.message ||
          (isAr
            ? 'تعذر حذف سجل الحضور. يرجى المحاولة مرة أخرى.'
            : 'Unable to delete attendance record.');
        this.toastTriggered.emit({ text: msg, type: 'error' });
      }
    });
  }
}
