import {
  AcademicTermCode,
  CurriculumCode
} from '../../../core/constants/curriculum-tree.constant';

export type LoginTab = 'student' | 'parent';
export type StudentAuthMode = 'login' | 'signup';
export type IntlDivisionCode = 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM';

export interface IPlacementLoginInitState {
  readonly isFromPlacementTest: boolean;
  readonly attemptId: string | null;
  readonly curriculum?: CurriculumCode;
  readonly country?: string;
  readonly intlDivision?: IntlDivisionCode;
  readonly gradeLevel?: string;
  readonly academicTerm?: AcademicTermCode;
  readonly forceSignupMode: boolean;
}
