import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppIconComponent } from '../../../../shared/components/app-icon/app-icon.component';
import { LangService } from '../../../../core/seo-theme-i18n/lang.service';
import { AdminCurriculumCatalogService } from '../../shared/admin-curriculum-catalog.service';
import { StudentAdminSummary } from '../students-subscriptions-devices.models';
import {
  getCurriculumDisplayLabel,
  getGradeDisplayLabel
} from '../student-promotion.util';
import {
  groupStudentsByCurriculumAndGrade,
  IStudentCurriculumGroup
} from '../students-grouping.util';

@Component({
  selector: 'app-students-directory-list',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './students-directory-list.component.html',
  styleUrl: './students-directory-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StudentsDirectoryListComponent {
  readonly langService = inject(LangService);
  private readonly catalog = inject(AdminCurriculumCatalogService);

  readonly students = input.required<StudentAdminSummary[]>();
  readonly isLoading = input<boolean>(false);

  readonly studentSelected = output<StudentAdminSummary>();

  readonly groupedStudents = computed<IStudentCurriculumGroup[]>(() =>
    groupStudentsByCurriculumAndGrade(
      this.students(),
      this.langService.isArabic(),
      this.catalog.curriculaTracks()
    )
  );

  formatCurriculumLabel(student: StudentAdminSummary): string {
    return getCurriculumDisplayLabel(
      student.curriculum,
      student.gradeLevel,
      this.langService.isArabic()
    );
  }

  formatGradeLabel(student: StudentAdminSummary): string {
    return getGradeDisplayLabel(
      student.curriculum,
      student.gradeLevel,
      this.langService.isArabic(),
      this.catalog.curriculaTracks()
    );
  }
}
