import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, map, of } from 'rxjs';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { CurriculumCode } from '../../../core/constants/curriculum-tree.constant';
import { AdminCurriculumCatalogService } from '../shared/admin-curriculum-catalog.service';
import { AdminCurriculumGradePickerComponent } from '../shared/admin-curriculum-grade-picker/admin-curriculum-grade-picker.component';
import { AdminConfirmDialogComponent } from '../shared/admin-confirm-dialog/admin-confirm-dialog.component';
import { StudentAdminSummary } from '../students-subscriptions-devices/students-subscriptions-devices.models';
import { LiveGroupsApiService } from './live-groups-api.service';
import { LiveAttendancePanelComponent } from './live-attendance-panel/live-attendance-panel.component';
import {
  LIVE_WEEKDAY_OPTIONS,
  LiveGroupAdminItem,
  LiveGroupMemberAdminItem,
  computePreviewRenewalDateKey,
  formatIsoToDateKey,
  formatWeeklyScheduleLabel,
  getRenewalBadgeText,
  getTodayDateKey
} from './live-groups.models';

@Component({
  selector: 'app-live-groups-studio',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    AppIconComponent,
    AdminConfirmDialogComponent,
    AdminCurriculumGradePickerComponent,
    LiveAttendancePanelComponent
  ],
  templateUrl: './live-groups-studio.component.html',
  styleUrl: './live-groups-studio.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LiveGroupsStudioComponent implements OnInit {
  readonly langService = inject(LangService);
  private readonly api = inject(LiveGroupsApiService);
  private readonly curriculumCatalog = inject(AdminCurriculumCatalogService);

  readonly studentsList = input<StudentAdminSummary[]>([]);
  readonly toastTriggered = output<{ text: string; type: 'success' | 'warning' | 'error' }>();

  // Sub-view: Groups & Renewals vs 15-Second Attendance
  readonly activeView = signal<'groups' | 'attendance'>('groups');
  readonly isLoading = signal<boolean>(false);
  readonly isBusy = signal<boolean>(false);
  readonly groups = signal<LiveGroupAdminItem[]>([]);
  readonly selectedGroupId = signal<string>('');
  readonly memberSearchQuery = signal<string>('');

  // Create / Edit Group Modal State
  readonly weekdayOptions = LIVE_WEEKDAY_OPTIONS;
  readonly isGroupModalOpen = signal<boolean>(false);
  readonly editingGroupId = signal<string | null>(null);
  readonly groupName = signal<string>('');
  readonly groupCurriculum = signal<CurriculumCode>('EGYPTIAN');
  readonly groupGradeLevel = signal<string>('SEC_3');
  readonly groupScheduleLabel = signal<string>('');
  readonly groupScheduleDays = signal<number[]>([]);
  readonly groupScheduleTime = signal<string>('');
  readonly groupReminderEnabled = signal<boolean>(true);

  // Add Member Modal State
  readonly isAddMemberModalOpen = signal<boolean>(false);
  readonly addMemberSearch = signal<string>('');
  readonly addMemberStudentIds = signal<string[]>([]);
  readonly addMemberShowAllGrades = signal<boolean>(false);
  readonly addMemberStartDate = signal<string>(getTodayDateKey());
  readonly addMemberDurationDays = signal<number>(30);

  // Renew Subscription Modal State
  readonly renewingMember = signal<LiveGroupMemberAdminItem | null>(null);
  readonly renewStartDate = signal<string>(getTodayDateKey());
  readonly renewDurationDays = signal<number>(30);

  // 1-Click Transfer Modal State
  readonly transferringMember = signal<LiveGroupMemberAdminItem | null>(null);
  readonly transferTargetGroupId = signal<string>('');

  // Confirm Dialog State (Delete Group or Remove Student)
  readonly pendingConfirm = signal<{
    kind: 'DELETE_GROUP' | 'REMOVE_MEMBER';
    groupId: string;
    studentId?: string;
    label: string;
  } | null>(null);

  readonly selectedGroup = computed<LiveGroupAdminItem | null>(() => {
    const id = this.selectedGroupId();
    return this.groups().find((g) => g.id === id) || this.groups()[0] || null;
  });

  readonly filteredGroupMembers = computed<LiveGroupMemberAdminItem[]>(() => {
    const group = this.selectedGroup();
    if (!group) return [];
    const q = this.memberSearchQuery().trim().toLowerCase();
    if (!q) return group.members;
    return group.members.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.studentCode.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q)
    );
  });

  readonly eligibleStudentsToAdd = computed<StudentAdminSummary[]>(() => {
    const group = this.selectedGroup();
    const existingIds = new Set((group?.members || []).map((m) => m.studentId));
    const showAll = this.addMemberShowAllGrades();
    const q = this.addMemberSearch().trim().toLowerCase();
    return this.studentsList()
      .filter((s) => s.role !== 'PARENT' && !s.isArchived && !existingIds.has(s.id))
      .filter((s) => {
        if (showAll || !group) return true;
        const matchesGrade = !group.gradeLevel || s.gradeLevel === group.gradeLevel;
        const matchesCurr = !group.curriculum || !s.curriculum || s.curriculum === group.curriculum;
        return matchesGrade && matchesCurr;
      })
      .filter((s) => {
        if (!q) return true;
        return (
          (s.name || '').toLowerCase().includes(q) ||
          (s.haCode || '').toLowerCase().includes(q) ||
          (s.phone || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 200);
  });

  readonly transferTargetGroups = computed<LiveGroupAdminItem[]>(() => {
    const member = this.transferringMember();
    if (!member) return [];
    return this.groups().filter((g) => g.id !== member.groupId);
  });

  readonly addRenewalPreview = computed(() =>
    computePreviewRenewalDateKey(this.addMemberStartDate(), this.addMemberDurationDays())
  );

  readonly renewDatePreview = computed(() =>
    computePreviewRenewalDateKey(this.renewStartDate(), this.renewDurationDays())
  );

  readonly totalDueAcrossGroups = computed(() =>
    this.groups().reduce((sum, g) => sum + g.renewalDueCount, 0)
  );

  readonly totalExpiringSoonAcrossGroups = computed(() =>
    this.groups().reduce((sum, g) => sum + g.expiringSoonCount, 0)
  );

  ngOnInit(): void {
    this.loadGroups();
  }

  loadGroups(preserveGroupId?: string): void {
    this.isLoading.set(true);
    this.api.listGroups().subscribe({
      next: (list) => {
        this.groups.set(list);
        const preferred = preserveGroupId || this.selectedGroupId();
        if (preferred && list.some((g) => g.id === preferred)) {
          this.selectedGroupId.set(preferred);
        } else {
          this.selectedGroupId.set(list[0]?.id || '');
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.emitError(err, 'تعذر تحميل مجموعات اللايف.');
      }
    });
  }

  selectGroup(groupId: string): void {
    this.selectedGroupId.set(groupId);
  }

  openCreateGroupModal(): void {
    this.editingGroupId.set(null);
    this.groupName.set('');
    this.groupCurriculum.set('EGYPTIAN');
    const firstGrade =
      this.curriculumCatalog.resolveGradesForCurriculum('EGYPTIAN', 'SA', 'AMERICAN_CURRICULUM')[0]
        ?.code || 'SEC_3';
    this.groupGradeLevel.set(firstGrade);
    this.groupScheduleLabel.set('');
    this.groupScheduleDays.set([]);
    this.groupScheduleTime.set('');
    this.groupReminderEnabled.set(true);
    this.isGroupModalOpen.set(true);
  }

  openEditGroupModal(group: LiveGroupAdminItem): void {
    this.editingGroupId.set(group.id);
    this.groupName.set(group.name);
    this.groupCurriculum.set((group.curriculum as CurriculumCode) || 'EGYPTIAN');
    this.groupGradeLevel.set(group.gradeLevel);
    this.groupScheduleLabel.set(group.scheduleLabel);
    this.groupScheduleDays.set(Array.isArray(group.scheduleDays) ? [...group.scheduleDays] : []);
    this.groupScheduleTime.set(group.scheduleTime || '');
    this.groupReminderEnabled.set(group.reminderEnabled !== false);
    this.isGroupModalOpen.set(true);
  }

  toggleGroupScheduleDay(day: number): void {
    this.groupScheduleDays.update((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
    this.syncAutoScheduleLabelIfEmpty();
  }

  onGroupScheduleTimeChange(time: string): void {
    this.groupScheduleTime.set(time || '');
    this.syncAutoScheduleLabelIfEmpty();
  }

  private syncAutoScheduleLabelIfEmpty(): void {
    const generated = formatWeeklyScheduleLabel(
      this.groupScheduleDays(),
      this.groupScheduleTime(),
      this.langService.isArabic()
    );
    if (!this.groupScheduleLabel().trim() && generated) {
      this.groupScheduleLabel.set(generated);
    }
  }

  hasActiveWeeklyReminder(group: LiveGroupAdminItem): boolean {
    return (
      group.reminderEnabled !== false &&
      Array.isArray(group.scheduleDays) &&
      group.scheduleDays.length > 0 &&
      Boolean(group.scheduleTime?.trim())
    );
  }

  onModalCurriculumChange(curr: string): void {
    this.groupCurriculum.set((curr as CurriculumCode) || 'EGYPTIAN');
  }

  saveGroup(): void {
    const name = this.groupName().trim();
    const days = this.groupScheduleDays();
    const time = this.groupScheduleTime().trim();
    const autoLabel = formatWeeklyScheduleLabel(days, time, this.langService.isArabic());
    const schedule = this.groupScheduleLabel().trim() || autoLabel;
    if (name.length < 2 || schedule.length < 2) {
      this.toastTriggered.emit({
        text: this.langService.isArabic()
          ? 'يرجى إدخال اسم المجموعة وموعدها بشكل صحيح.'
          : 'Please enter a valid group name and schedule.',
        type: 'warning'
      });
      return;
    }

    const payload = {
      name,
      curriculum: this.groupCurriculum(),
      grade_level: this.groupGradeLevel(),
      schedule_label: schedule,
      schedule_days: days,
      schedule_time: time || null,
      reminder_enabled: this.groupReminderEnabled()
    };

    const editId = this.editingGroupId();
    this.isBusy.set(true);
    const req$ = editId ? this.api.updateGroup(editId, payload) : this.api.createGroup(payload);
    req$.subscribe({
      next: (res) => {
        this.isBusy.set(false);
        this.isGroupModalOpen.set(false);
        const createdId = editId || res?.data?._id || res?.data?.id;
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? editId
              ? 'تم تحديث مجموعة اللايف بنجاح'
              : 'تم إنشاء مجموعة اللايف بنجاح'
            : editId
              ? 'Live group updated'
              : 'Live group created',
          type: 'success'
        });
        this.loadGroups(createdId);
      },
      error: (err) => {
        this.isBusy.set(false);
        this.emitError(err, 'تعذر حفظ بيانات المجموعة.');
      }
    });
  }

  openAddMemberModal(): void {
    this.addMemberSearch.set('');
    this.addMemberStudentIds.set([]);
    this.addMemberShowAllGrades.set(false);
    this.addMemberStartDate.set(getTodayDateKey());
    this.addMemberDurationDays.set(30);
    this.isAddMemberModalOpen.set(true);
  }

  toggleAddMemberStudent(studentId: string): void {
    this.addMemberStudentIds.update((ids) =>
      ids.includes(studentId) ? ids.filter((id) => id !== studentId) : [...ids, studentId]
    );
  }

  selectAllVisibleAddMembers(): void {
    const visibleIds = this.eligibleStudentsToAdd().map((s) => s.id);
    this.addMemberStudentIds.update((ids) => Array.from(new Set([...ids, ...visibleIds])));
  }

  clearSelectedAddMembers(): void {
    this.addMemberStudentIds.set([]);
  }

  submitAddMember(): void {
    const group = this.selectedGroup();
    const studentIds = this.addMemberStudentIds();
    if (!group || studentIds.length === 0) {
      this.toastTriggered.emit({
        text: this.langService.isArabic()
          ? 'يرجى اختيار طالب واحد على الأقل لإضافته.'
          : 'Please select at least one student.',
        type: 'warning'
      });
      return;
    }

    const durationDays = Math.round(Number(this.addMemberDurationDays()));
    if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 3650) {
      this.toastTriggered.emit({
        text: this.langService.isArabic()
          ? 'يرجى إدخال مدة اشتراك صحيحة بالأيام (من 1 إلى 3650 يوماً).'
          : 'Please enter a valid subscription duration (1 to 3650 days).',
        type: 'warning'
      });
      return;
    }

    const startDate = this.addMemberStartDate();
    this.isBusy.set(true);
    forkJoin(
      studentIds.map((studentId) =>
        this.api
          .addMember(group.id, {
            student_id: studentId,
            subscription_start_date: startDate,
            subscription_duration_days: durationDays
          })
          .pipe(
            map(() => true),
            catchError(() => of(false))
          )
      )
    ).subscribe((results) => {
      this.isBusy.set(false);
      const addedCount = results.filter(Boolean).length;
      const failedCount = results.length - addedCount;
      if (addedCount > 0) {
        this.isAddMemberModalOpen.set(false);
        this.addMemberStudentIds.set([]);
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? failedCount > 0
              ? `تمت إضافة ${addedCount} طالب وتعذرت إضافة ${failedCount}.`
              : addedCount === 1
                ? 'تمت إضافة الطالب إلى مجموعة اللايف بنجاح'
                : `تمت إضافة ${addedCount} طلاب إلى مجموعة اللايف بنجاح`
            : failedCount > 0
              ? `Added ${addedCount} student(s); ${failedCount} failed.`
              : `Added ${addedCount} student(s) to live group`,
          type: failedCount > 0 ? 'warning' : 'success'
        });
        this.loadGroups(group.id);
      } else {
        this.emitError(null, 'تعذر إضافة الطلاب إلى المجموعة.');
      }
    });
  }

  openRenewModal(member: LiveGroupMemberAdminItem): void {
    this.renewingMember.set(member);
    this.renewStartDate.set(getTodayDateKey());
    this.renewDurationDays.set(member.subscriptionDurationDays || 30);
  }

  submitRenewMember(): void {
    const member = this.renewingMember();
    if (!member) return;
    const durationDays = Math.round(Number(this.renewDurationDays()));
    if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 3650) {
      this.toastTriggered.emit({
        text: this.langService.isArabic()
          ? 'يرجى إدخال مدة تجديد صحيحة بالأيام (من 1 إلى 3650 يوماً).'
          : 'Please enter a valid renewal duration (1 to 3650 days).',
        type: 'warning'
      });
      return;
    }
    this.isBusy.set(true);
    this.api
      .renewMember(member.groupId, member.studentId, {
        subscription_start_date: this.renewStartDate(),
        subscription_duration_days: durationDays
      })
      .subscribe({
        next: () => {
          this.isBusy.set(false);
          this.renewingMember.set(null);
          this.toastTriggered.emit({
            text: this.langService.isArabic()
              ? `تم تجديد اشتراك اللايف للطالب ${member.fullName}`
              : `Renewed live subscription for ${member.fullName}`,
            type: 'success'
          });
          this.loadGroups(member.groupId);
        },
        error: (err) => {
          this.isBusy.set(false);
          this.emitError(err, 'تعذر تجديد اشتراك اللايف.');
        }
      });
  }

  openTransferModal(member: LiveGroupMemberAdminItem): void {
    const targets = this.groups().filter((g) => g.id !== member.groupId);
    if (targets.length === 0) {
      this.toastTriggered.emit({
        text: this.langService.isArabic()
          ? 'أنشئ مجموعة لايف أخرى أولاً لتتمكن من نقل الطلاب إليها.'
          : 'Create another live group first before transferring students.',
        type: 'warning'
      });
      return;
    }
    this.transferringMember.set(member);
    this.transferTargetGroupId.set(targets[0].id);
  }

  submitTransferMember(): void {
    const member = this.transferringMember();
    const targetId = this.transferTargetGroupId();
    if (!member || !targetId) return;

    this.isBusy.set(true);
    this.api.transferMember(member.groupId, member.studentId, targetId).subscribe({
      next: () => {
        this.isBusy.set(false);
        this.transferringMember.set(null);
        this.toastTriggered.emit({
          text: this.langService.isArabic()
            ? `تم نقل الطالب ${member.fullName} بنجاح`
            : `Transferred ${member.fullName} successfully`,
          type: 'success'
        });
        this.loadGroups(targetId);
      },
      error: (err) => {
        this.isBusy.set(false);
        this.emitError(err, 'تعذر نقل الطالب إلى المجموعة المختارة.');
      }
    });
  }

  requestDeleteGroup(group: LiveGroupAdminItem): void {
    this.pendingConfirm.set({
      kind: 'DELETE_GROUP',
      groupId: group.id,
      label: group.name
    });
  }

  requestRemoveMember(member: LiveGroupMemberAdminItem): void {
    this.pendingConfirm.set({
      kind: 'REMOVE_MEMBER',
      groupId: member.groupId,
      studentId: member.studentId,
      label: member.fullName
    });
  }

  confirmPendingAction(): void {
    const req = this.pendingConfirm();
    if (!req) return;

    this.isBusy.set(true);
    if (req.kind === 'DELETE_GROUP') {
      this.api.deleteGroup(req.groupId).subscribe({
        next: () => {
          this.isBusy.set(false);
          this.pendingConfirm.set(null);
          this.toastTriggered.emit({
            text: this.langService.isArabic() ? 'تم حذف مجموعة اللايف' : 'Live group deleted',
            type: 'warning'
          });
          this.loadGroups();
        },
        error: (err) => {
          this.isBusy.set(false);
          this.pendingConfirm.set(null);
          this.emitError(err, 'تعذر حذف المجموعة.');
        }
      });
      return;
    }

    if (req.studentId) {
      this.api.removeMember(req.groupId, req.studentId).subscribe({
        next: () => {
          this.isBusy.set(false);
          this.pendingConfirm.set(null);
          this.toastTriggered.emit({
            text: this.langService.isArabic()
              ? 'تمت إزالة الطالب من المجموعة'
              : 'Student removed from live group',
            type: 'warning'
          });
          this.loadGroups(req.groupId);
        },
        error: (err) => {
          this.isBusy.set(false);
          this.pendingConfirm.set(null);
          this.emitError(err, 'تعذر إزالة الطالب من المجموعة.');
        }
      });
    }
  }

  renewalBadgeText(member: LiveGroupMemberAdminItem): string {
    return getRenewalBadgeText(
      member.renewalStatus,
      member.daysRemaining,
      this.langService.isArabic()
    );
  }

  formatDate(iso: string): string {
    return formatIsoToDateKey(iso);
  }

  getCurriculumLabel(code: string): string {
    return (
      this.curriculumCatalog.getCurriculumLabel(
        code,
        this.curriculumCatalog.curriculaTracks(),
        this.langService.isArabic()
      ) || code
    );
  }

  getGradeLabel(currCode: string, gradeCode: string): string {
    return (
      this.curriculumCatalog.getGradeLabel(
        gradeCode,
        currCode,
        undefined,
        this.curriculumCatalog.curriculaTracks(),
        this.langService.isArabic()
      ) || gradeCode
    );
  }

  private emitError(err: any, fallbackAr: string): void {
    const msg = err?.error?.error?.message || err?.error?.message || fallbackAr;
    this.toastTriggered.emit({ text: msg, type: 'error' });
  }
}
