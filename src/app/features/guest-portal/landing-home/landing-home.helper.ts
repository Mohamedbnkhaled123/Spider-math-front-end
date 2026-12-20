import { IHonorBoardItem } from '../../../core/services/public-discovery.models';
import { CurriculumCode } from '../../../core/constants/curriculum-tree.constant';
import { UiReloadStateService } from '../../../core/services/ui-reload-state.service';
import { buildWhatsAppLink } from '../../../core/utils/whatsapp-link.util';
import { DEFAULT_TOP_THREE, DEFAULT_HONOR_LIST } from './landing-honor-board.defaults';
import type {
  PlacementGulfCode,
  PlacementIntlDivisionCode
} from './landing-placement-modal/landing-placement-modal.models';

export interface ISavedLandingUiState {
  isPlacementModalOpen?: boolean;
  placementCurriculum?: CurriculumCode;
  placementGulfCountry?: PlacementGulfCode;
  placementIntlDivision?: PlacementIntlDivisionCode;
  placementGrade?: string;
  showFullCurriculumExplorer?: boolean;
}

export function readSavedLandingUiState(reloadState: UiReloadStateService): ISavedLandingUiState | null {
  return reloadState.readReloadViewState<ISavedLandingUiState>('landing_home_ui');
}

export function persistLandingUiState(
  reloadState: UiReloadStateService,
  state: ISavedLandingUiState
): void {
  reloadState.saveViewState('landing_home_ui', state);
}

export function resolveActiveHonorBoardList(list?: IHonorBoardItem[] | null): IHonorBoardItem[] {
  if (Array.isArray(list) && list.length > 0) {
    const activeOnly = list.filter((item) => item.is_active !== false);
    if (activeOnly.length > 0) {
      return [...activeOnly].sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999));
    }
  }
  return [...DEFAULT_TOP_THREE, ...DEFAULT_HONOR_LIST];
}

export function buildLandingWhatsAppSupportUrl(
  supportNumber: string | undefined,
  isArabic: boolean
): string {
  const message = isArabic
    ? 'مرحباً، أرغب بالاستفسار عن اشتراكات منصة Spider Math والدروس المتاحة.'
    : 'Hello, I would like to inquire about Spider Math platform subscriptions and courses.';
  return buildWhatsAppLink(supportNumber, message, '+201000000000');
}
