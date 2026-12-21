import {
  CurriculumCode,
  GulfCountryOverrideCode,
  ICountryGradeTitlesMap,
  ICurriculumTrack,
  IGradeOption
} from '@core/models';
import {
  CANONICAL_CURRICULUM_TREE,
  INTERNATIONAL_DIVISIONS_DATA,
  findGulfCountry,
  normalizeDynamicTrackGrades
} from '../../../../core/constants/curriculum-tree.constant';
import {
  AdminGulfCountryCode,
  AdminIntlDivisionCode,
  isCanonicalGulfGradeCode,
  resolveGulfGradesFromTrack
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
  modalAddGradeCountry: AdminGulfCountryCode,
  tracks?: readonly ICurriculumTrack[]
) {
  if (trackCode === 'GULF') {
    const gulfTrack = tracks?.find((t) => t.code === 'GULF');
    const liveMatch = gulfTrack
      ? resolveGulfGradesFromTrack(gulfTrack, modalAddGradeCountry).find((g) => g.code === gradeCode)
      : undefined;
    if (liveMatch) return liveMatch;
    return findGulfCountry(modalAddGradeCountry)?.grades.find((g) => g.code === gradeCode);
  }
  return CANONICAL_CURRICULUM_TREE.find((c) => c.code === trackCode)?.grades.find(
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

export function buildDeleteGradeConfirmCopy(
  trackCode: CurriculumCode,
  gradeCode: string,
  gradeTitle: string,
  isArabic: boolean
): { title: string; message: string; confirmLabel: string; cancelLabel: string } {
  const isSharedGulf = trackCode === 'GULF' && isCanonicalGulfGradeCode(gradeCode);
  if (isArabic) {
    return {
      title: 'تحذير: حذف الصف وإخفاء محتواه',
      message: isSharedGulf
        ? `هل تريدين حذف "${gradeTitle}"؟ هذا الصف مشترك بين دول الخليج الأربع (السعودية، قطر، الإمارات، الكويت)، وحذفه سيُخفي جميع وحداته واختباراته عن الطلاب في جميع الدول فوراً حتى إعادة إضافته ونشر المحتوى من جديد.`
        : `هل تريدين حذف "${gradeTitle}"؟ حذف الصف سيُخفي جميع وحداته واختباراته المنشورة عن الطلاب فوراً حتى إعادة إضافته ونشر المحتوى من جديد.`,
      confirmLabel: 'حذف وإخفاء المحتوى',
      cancelLabel: 'إلغاء'
    };
  }
  return {
    title: 'Warning: Delete Grade & Hide Content',
    message: isSharedGulf
      ? `Delete "${gradeTitle}"? This grade is shared across all four Gulf countries (Saudi Arabia, Qatar, UAE, Kuwait). Deleting it immediately hides all of its units and exams from students in every Gulf country until the grade is re-added and its content is republished.`
      : `Delete "${gradeTitle}"? Deleting it immediately hides all of its published units and exams from students until the grade is re-added and its content is republished.`,
    confirmLabel: 'Delete & Hide Content',
    cancelLabel: 'Cancel'
  };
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

  if (isGulf && isCanonicalGulfGradeCode(cleanCode)) {
    const countryData = findGulfCountry(modalAddGradeCountry);
    const canonMeta = countryData?.grades.find((g) => g.code === cleanCode);
    const canonStage = countryData?.stages.find((s) => s.gradeCodes.includes(cleanCode));
    const isTitleCustomized = canonMeta
      ? cleanTitleAr !== canonMeta.titleAr ||
        cleanTitleEn !== (canonMeta.titleEn || canonMeta.titleAr)
      : true;
    const nextCountryTitles: ICountryGradeTitlesMap = { ...(existingGrade?.countryTitles || {}) };
    const isValidGulfKey = (code?: string): code is GulfCountryOverrideCode =>
      code === 'SA' || code === 'QA' || code === 'AE' || code === 'KW';
    if (
      !existingGrade?.countryTitles &&
      existingGrade?.isCustom &&
      isValidGulfKey(existingGrade.countryCode) &&
      existingGrade.titleAr
    ) {
      nextCountryTitles[existingGrade.countryCode] = {
        titleAr: existingGrade.titleAr,
        titleEn: existingGrade.titleEn || existingGrade.titleAr
      };
    }
    if (isTitleCustomized) {
      nextCountryTitles[modalAddGradeCountry] = {
        titleAr: cleanTitleAr,
        titleEn: cleanTitleEn
      };
    } else {
      delete nextCountryTitles[modalAddGradeCountry];
    }
    const overrideEntries = (Object.entries(nextCountryTitles) as [
      GulfCountryOverrideCode,
      { titleAr: string; titleEn?: string } | undefined
    ][]).filter((e): e is [GulfCountryOverrideCode, { titleAr: string; titleEn?: string }] => Boolean(e[1]?.titleAr));
    const hasOverrides = overrideEntries.length > 0;
    const primaryOverride = hasOverrides ? overrideEntries[0] : undefined;
    const neutralMeta = !hasOverrides
      ? canonMeta
      : findGulfCountry(primaryOverride![0])?.grades.find((g) => g.code === cleanCode);
    const neutralStage = !hasOverrides
      ? canonStage
      : findGulfCountry(primaryOverride![0])?.stages.find((s) => s.gradeCodes.includes(cleanCode));
    return {
      code: cleanCode,
      titleAr: primaryOverride ? primaryOverride[1].titleAr : cleanTitleAr,
      titleEn: primaryOverride ? primaryOverride[1].titleEn || primaryOverride[1].titleAr : cleanTitleEn,
      // Canonical Gulf codes are shared across SA/QA/AE/KW: per-country title overrides are
      // stored inside `countryTitles` so editing one country never wipes or leaks to another.
      isCustom: hasOverrides,
      order: existingGrade?.order ?? maxOrder + 1,
      countryCode: primaryOverride ? primaryOverride[0] : undefined,
      ...(hasOverrides ? { countryTitles: nextCountryTitles } : {}),
      stageCode: neutralStage?.code || canonStage?.code || 'OTHER',
      stageAr: neutralMeta?.stageAr || canonMeta?.stageAr || canonStage?.nameAr || 'صفوف دراسية أخرى',
      stageEn: neutralMeta?.stageEn || canonMeta?.stageEn || canonStage?.nameEn || 'Other Grade Levels',
      shortLabelAr: neutralMeta?.shortLabelAr || canonMeta?.shortLabelAr || cleanTitleAr,
      shortLabelEn: neutralMeta?.shortLabelEn || canonMeta?.shortLabelEn || cleanTitleEn
    };
  }

  if (isIntl) {
    const canonDiv = INTERNATIONAL_DIVISIONS_DATA.find((d) =>
      d.grades.some((g) => g.code === cleanCode)
    );
    const canonMeta = canonDiv?.grades.find((g) => g.code === cleanCode);
    const canonStage = canonDiv?.stages.find((s) => s.gradeCodes.includes(cleanCode));
    if (canonDiv && canonMeta) {
      return {
        code: cleanCode,
        titleAr: cleanTitleAr,
        titleEn: cleanTitleEn,
        isCustom: false,
        order: existingGrade?.order ?? maxOrder + 1,
        divisionCode: canonDiv.code,
        stageCode: canonStage?.code || 'OTHER',
        stageAr: canonMeta.stageAr || canonStage?.nameAr || 'صفوف دراسية دولية أخرى',
        stageEn: canonMeta.stageEn || canonStage?.nameEn || 'Other International Grade Levels',
        shortLabelAr: canonMeta.shortLabelAr || cleanTitleAr,
        shortLabelEn: canonMeta.shortLabelEn || cleanTitleEn
      };
    }
  }

  const canonTrackMeta = !isGulf && !isIntl
    ? CANONICAL_CURRICULUM_TREE.find((c) => c.code === gm.trackCode)?.grades.find(
        (g) => g.code === cleanCode
      )
    : undefined;
  if (canonTrackMeta) {
    return {
      code: cleanCode,
      titleAr: cleanTitleAr,
      titleEn: cleanTitleEn,
      isCustom: false,
      order: existingGrade?.order ?? maxOrder + 1,
      stageCode: existingGrade?.stageCode || 'OTHER',
      stageAr: canonTrackMeta.stageAr || existingGrade?.stageAr || 'صفوف دراسية أخرى',
      stageEn: canonTrackMeta.stageEn || existingGrade?.stageEn || 'Other Grade Levels',
      shortLabelAr: canonTrackMeta.shortLabelAr || cleanTitleAr,
      shortLabelEn: canonTrackMeta.shortLabelEn || cleanTitleEn
    };
  }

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
