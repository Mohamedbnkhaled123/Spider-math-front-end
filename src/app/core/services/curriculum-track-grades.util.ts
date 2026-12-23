import {
  ICurriculumTrackItemData,
  IGradeItemData
} from './public-discovery.models';
import {
  CANONICAL_CURRICULUM_TREE,
  CurriculumCode,
  findGulfCountry,
  GULF_COUNTRIES_DATA,
  findInternationalDivision,
  INTERNATIONAL_DIVISIONS_DATA
} from '../constants/curriculum-tree.constant';

/**
 * Stably sorts grade items according to their configured order inside the curriculum track.
 */
export function sortByTrackGradeOrder<T extends { code: string }>(
  items: T[],
  track: ICurriculumTrackItemData | undefined
): T[] {
  if (!track?.grades || track.grades.length === 0) return items;
  const orderByCode = new Map<string, number>();
  track.grades.forEach((g: any, idx: number) => {
    const ord = typeof g?.order === 'number' && Number.isFinite(g.order) ? g.order : idx + 1;
    orderByCode.set(g.code, ord);
  });
  return items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const orderA = orderByCode.get(a.item.code) ?? 10000 + a.idx;
      const orderB = orderByCode.get(b.item.code) ?? 10000 + b.idx;
      if (orderA !== orderB) return orderA - orderB;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

/**
 * Resolves available grades for a curriculum track (EGYPTIAN, AMERICAN, GULF, INTERNATIONAL, or custom),
 * merging canonical defaults with dynamic admin-configured overrides and optional active-grade filtering.
 */
export function resolveAvailableGradesForCurriculum(
  curr: CurriculumCode,
  tracks: ReadonlyArray<ICurriculumTrackItemData>,
  activeGrades: ReadonlyArray<string>,
  activeOnly = true,
  subFilter?: string
): IGradeItemData[] {
  const track = tracks.find((t) => t.code === curr);
  const canonicalNode = CANONICAL_CURRICULUM_TREE.find((c) => c.code === curr);
  const isGradeActive = (code: string) => activeGrades.includes(code);

  if (curr === 'GULF') {
    const countryData = findGulfCountry(subFilter || 'SA') || GULF_COUNTRIES_DATA[0];
    const standardCodes = new Set(countryData.grades.map((g) => g.code));

    // Canonical Gulf countries share GRADE_1..GRADE_12 codes across SA/QA/AE/KW.
    // Only explicit per-country `countryTitles[countryCode]` overrides may replace a
    // country's canonical label on the student side (legacy flat `countryCode` entries
    // could be mis-tagged by older saves and must never leak across countries).
    const configuredByCode = new Map((track?.grades || []).map((g) => [g.code, g]));
    const countryGrades: IGradeItemData[] = countryData.grades.map((g) => {
      const conf = configuredByCode.get(g.code);
      const mapped = conf?.countryTitles?.[countryData.code as 'SA' | 'QA' | 'AE' | 'KW'];
      const customAr = mapped?.titleAr || '';
      const customEn = mapped ? mapped.titleEn || mapped.titleAr : '';
      return {
        code: g.code,
        titleAr: customAr || g.titleAr,
        titleEn: customEn || g.titleEn || g.titleAr,
        shortLabelAr: g.shortLabelAr || g.titleAr,
        shortLabelEn: g.shortLabelEn || g.titleEn || g.titleAr,
        stageAr: g.stageAr,
        stageEn: g.stageEn,
        countryCode: countryData.code,
        isCustom: Boolean(customAr)
      };
    });

    const customGrades: IGradeItemData[] = (track?.grades || [])
      .filter((g) => {
        if (standardCodes.has(g.code)) return false;
        const anyG = g as any;
        return !anyG.countryCode || anyG.countryCode === countryData.code;
      })
      .map((g) => ({
        code: g.code,
        titleAr: g.titleAr,
        titleEn: g.titleEn || g.titleAr,
        shortLabelAr: g.shortLabelAr || g.titleAr,
        shortLabelEn: g.shortLabelEn || g.titleEn || g.titleAr,
        stageAr: g.stageAr || 'صفوف دراسية أخرى',
        stageEn: g.stageEn || 'Other Grade Levels',
        countryCode: (g as any).countryCode || countryData.code,
        isCustom: true
      }));

    const combined = sortByTrackGradeOrder([...countryGrades, ...customGrades], track);
    return activeOnly ? combined.filter((g) => isGradeActive(g.code)) : combined;
  }

  if (curr === 'INTERNATIONAL') {
    const divData =
      findInternationalDivision(subFilter || 'AMERICAN_CURRICULUM') ||
      INTERNATIONAL_DIVISIONS_DATA[0];
    const standardCodes = new Set(divData.grades.map((g) => g.code));

    const divGrades: IGradeItemData[] = divData.grades.map((g) => {
      const configured = track?.grades.find((cg) => {
        if (cg.code !== g.code) return false;
        const cgAny = cg as any;
        return !cgAny.divisionCode || cgAny.divisionCode === divData.code;
      });
      return {
        code: g.code,
        titleAr: configured?.titleAr || g.titleAr,
        titleEn: configured?.titleEn || g.titleEn || g.titleAr,
        shortLabelAr: g.shortLabelAr || g.titleAr,
        shortLabelEn: g.shortLabelEn || g.titleEn || g.titleAr,
        stageAr: g.stageAr,
        stageEn: g.stageEn,
        divisionCode: divData.code,
        isCustom: false
      };
    });

    const customGrades: IGradeItemData[] = (track?.grades || [])
      .filter((g) => {
        if (standardCodes.has(g.code)) return false;
        const anyG = g as any;
        return !anyG.divisionCode || anyG.divisionCode === divData.code;
      })
      .map((g) => ({
        code: g.code,
        titleAr: g.titleAr,
        titleEn: g.titleEn || g.titleAr,
        shortLabelAr: g.shortLabelAr || g.titleAr,
        shortLabelEn: g.shortLabelEn || g.titleEn || g.titleAr,
        stageAr: g.stageAr || 'صفوف دراسية دولية أخرى',
        stageEn: g.stageEn || 'Other International Grade Levels',
        divisionCode: (g as any).divisionCode || divData.code,
        isCustom: true
      }));

    const combined = sortByTrackGradeOrder([...divGrades, ...customGrades], track);
    return activeOnly ? combined.filter((g) => isGradeActive(g.code)) : combined;
  }

  const canonicalList = canonicalNode?.grades || [];
  const canonicalCodes = new Set(canonicalList.map((c) => c.code));
  const configuredMap = new Map((track?.grades || []).map((g) => [g.code, g]));
  const canonicalMerged = canonicalList.map((cg) => {
    const conf = configuredMap.get(cg.code);
    return conf ? { ...cg, ...conf } : cg;
  });
  const extraCustom = (track?.grades || []).filter((g) => !canonicalCodes.has(g.code));
  const rawGrades = [...canonicalMerged, ...extraCustom];

  const grades: IGradeItemData[] = rawGrades.map((g) => {
    const canonical = canonicalNode?.grades.find((c) => c.code === g.code);
    return {
      code: g.code,
      titleAr: g.titleAr,
      titleEn: g.titleEn || g.titleAr,
      shortLabelAr: g.shortLabelAr || canonical?.shortLabelAr || g.titleAr,
      shortLabelEn: g.shortLabelEn || canonical?.shortLabelEn || g.titleEn || g.titleAr,
      stageAr: (g as any).stageAr || canonical?.stageAr || 'صفوف دراسية أخرى',
      stageEn: (g as any).stageEn || canonical?.stageEn || 'Other Grade Levels',
      isCustom: (g as any).isCustom ?? !canonical
    };
  });

  const orderedGrades = sortByTrackGradeOrder(grades, track);
  return activeOnly ? orderedGrades.filter((g) => isGradeActive(g.code)) : orderedGrades;
}

/**
 * Resolves a localized grade display title across the primary curriculum track or any configured track.
 */
export function resolveGradeTitle(
  curr: CurriculumCode,
  gradeCode: string,
  isAr: boolean,
  tracks: ReadonlyArray<ICurriculumTrackItemData>,
  activeGrades: ReadonlyArray<string>
): string {
  const cleanCode = (gradeCode || '').trim();
  const upperCode = cleanCode.toUpperCase();
  const grades = resolveAvailableGradesForCurriculum(curr, tracks, activeGrades, false);
  const grade = grades.find((g) => g.code.trim().toUpperCase() === upperCode);
  if (grade) {
    return isAr ? grade.titleAr : grade.titleEn || grade.titleAr;
  }
  for (const track of tracks) {
    const match = track.grades?.find((g) => g.code.trim().toUpperCase() === upperCode);
    if (match) {
      return isAr ? match.titleAr : match.titleEn || match.titleAr;
    }
  }
  if (upperCode === 'GRADE_CUSTOM' || upperCode.startsWith('CUSTOM_')) {
    return isAr ? 'صف مخصص' : 'Custom Grade';
  }
  return cleanCode;
}
