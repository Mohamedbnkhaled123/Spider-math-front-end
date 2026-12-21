import { CurriculumCode, ICurriculumTrack, IGradeOption } from '@core/models';
import {
  CANONICAL_CURRICULUM_TREE,
  findGulfCountry,
  normalizeDynamicTrackGrades
} from '../../../../core/constants/curriculum-tree.constant';
import {
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../../shared/admin-curriculum-catalog.service';
import { resolveIntlDivisionsForModal } from './curriculum-grades-catalog.util';
import type { GradeModalState, TitleEditModalState } from './curriculum-grades.store';

export function applyTitleEditToTracks(
  tracks: readonly ICurriculumTrack[],
  modal: TitleEditModalState,
  cleanAr: string,
  cleanEn: string
): ICurriculumTrack[] {
  return tracks.map((track) => {
    if (track.code !== modal.trackCode) return track;
    if (modal.type === 'track') {
      return { ...track, nameAr: cleanAr, nameEn: cleanEn || cleanAr };
    }
    const updatedDivs = resolveIntlDivisionsForModal(track).map((div) => {
      if (div.code !== modal.divisionCode) return div;
      if (modal.type === 'division') {
        return { ...div, nameAr: cleanAr, nameEn: cleanEn || cleanAr };
      }
      return {
        ...div,
        stages: (div.stages || []).map((st) =>
          st.code === modal.stageCode ? { ...st, nameAr: cleanAr, nameEn: cleanEn || cleanAr } : st
        )
      };
    });
    return { ...track, divisions: updatedDivs };
  });
}

export function resolveCanonicalGradeForSelection(
  trackCode: CurriculumCode,
  gradeCode: string,
  modalAddGradeCountry: AdminGulfCountryCode
) {
  return trackCode === 'GULF'
    ? findGulfCountry(modalAddGradeCountry)?.grades.find((g) => g.code === gradeCode)
    : CANONICAL_CURRICULUM_TREE.find((c) => c.code === trackCode)?.grades.find(
        (g) => g.code === gradeCode
      );
}

export function generateUniqueCustomGradeCode(
  tracks: readonly ICurriculumTrack[],
  trackCode: CurriculumCode,
  titleEn: string
): string {
  const existingCodes = new Set(
    (tracks.find((t) => t.code === trackCode)?.grades || []).map((g) => g.code.toUpperCase())
  );
  const slug = (titleEn || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const base = slug
    ? `CUSTOM_${slug}`
    : `CUSTOM_${Date.now().toString(36).toUpperCase()}`;
  let candidate = base;
  let suffix = 2;
  while (existingCodes.has(candidate)) {
    candidate = `${base}_${suffix}`;
    suffix++;
  }
  return candidate;
}

export function buildSavedGradeOption(
  tracks: readonly ICurriculumTrack[],
  gm: GradeModalState,
  cleanCode: string,
  cleanTitleAr: string,
  cleanTitleEn: string,
  modalAddGradeCountry: AdminGulfCountryCode,
  modalAddGradeIntlDivision: AdminIntlDivisionCode
): IGradeOption {
  const isGulf = gm.trackCode === 'GULF';
  const isIntl = gm.trackCode === 'INTERNATIONAL';
  const existingTrack = tracks.find((t) => t.code === gm.trackCode);
  const existingGrade = existingTrack?.grades.find(
    (g) => g.code === (gm.mode === 'edit' ? gm.originalCode : cleanCode)
  );
  const maxOrder =
    existingTrack?.grades.reduce(
      (max, g, idx) => Math.max(max, typeof g.order === 'number' ? g.order : idx + 1),
      0
    ) || 0;

  return {
    code: cleanCode,
    titleAr: cleanTitleAr,
    titleEn: cleanTitleEn,
    isCustom: true,
    order: existingGrade?.order ?? maxOrder + 1,
    countryCode: isGulf ? existingGrade?.countryCode || modalAddGradeCountry : undefined,
    divisionCode: isIntl ? existingGrade?.divisionCode || modalAddGradeIntlDivision : undefined,
    stageCode: existingGrade?.stageCode || 'OTHER',
    stageAr: existingGrade?.stageAr || (isIntl ? 'صفوف دراسية دولية أخرى' : 'صفوف دراسية أخرى'),
    stageEn: existingGrade?.stageEn || (isIntl ? 'Other International Grade Levels' : 'Other Grade Levels'),
    shortLabelAr: existingGrade?.shortLabelAr || cleanTitleAr,
    shortLabelEn: existingGrade?.shortLabelEn || cleanTitleEn
  };
}

export function upsertGradeInTracks(
  tracks: readonly ICurriculumTrack[],
  gm: GradeModalState,
  newGrade: IGradeOption
): { tracks: ICurriculumTrack[]; updatedExisting: boolean } {
  let updatedExisting = false;
  const nextTracks = tracks.map((track) => {
    if (track.code !== gm.trackCode) return track;
    if (gm.mode === 'add') {
      const existingIdx = track.grades.findIndex((g) => g.code === newGrade.code);
      if (existingIdx >= 0) {
        updatedExisting = true;
        const nextGrades = [...track.grades];
        nextGrades[existingIdx] = newGrade;
        return { ...track, grades: normalizeDynamicTrackGrades(nextGrades) };
      }
      return { ...track, grades: normalizeDynamicTrackGrades([...track.grades, newGrade]) };
    }
    return {
      ...track,
      grades: normalizeDynamicTrackGrades(
        track.grades.map((g) => (g.code === gm.originalCode ? newGrade : g))
      )
    };
  });
  return { tracks: nextTracks, updatedExisting };
}
