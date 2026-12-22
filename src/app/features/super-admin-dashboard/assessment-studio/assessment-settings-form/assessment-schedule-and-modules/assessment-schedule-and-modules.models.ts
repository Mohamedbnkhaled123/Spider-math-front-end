import type { AssessmentSettingsFormValue } from '../../assessment-studio.models';

export interface AttemptOptionItem {
  value: number;
  labelAr: string;
  labelEn: string;
}

export interface AssessmentSettingsFieldPatch {
  key: keyof AssessmentSettingsFormValue;
  value: string | number | boolean | null | undefined;
}
