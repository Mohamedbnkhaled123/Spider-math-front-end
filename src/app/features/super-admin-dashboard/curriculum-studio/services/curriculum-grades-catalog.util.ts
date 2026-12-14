import {
  CurriculumCode,
  ICurriculumDivision,
  ICurriculumStage,
  ICurriculumTrack,
  IGradeOption
} from '@core/models';
import {
  CANONICAL_CURRICULUM_TREE,
  GULF_COUNTRIES_DATA,
  IGradeLevelMeta,
  INTERNATIONAL_DIVISIONS_DATA,
  findGulfCountry,
  findInternationalDivision,
  normalizeDynamicTrackGrades,
  sortGradesDescending
} from '../../../../core/constants/curriculum-tree.constant';
import { AppIconName } from '../../../../shared/components/app-icon/app-icon.component';
import {
  AdminGulfCountryCode,
  AdminIntlDivisionCode
} from '../../shared/admin-curriculum-catalog.service';

export function swapAdjacent<T>(arr: readonly T[], idx: number, delta: -1 | 1): T[] | null {
  const targetIdx = idx + delta;
  if (idx < 0 || targetIdx < 0 || idx >= arr.length || targetIdx >= arr.length) return null;
  const copy = [...arr];
  const temp = copy[idx]!;
  copy[idx] = copy[targetIdx]!;
  copy[targetIdx] = temp;
  return copy;
}

export function buildInitialCurriculaTracks(): ICurriculumTrack[] {
  return CANONICAL_CURRICULUM_TREE.map((c) => ({
    code: c.code as CurriculumCode,
    nameAr: c.titleAr,
    nameEn: c.titleEn,
    divisions:
      c.code === 'INTERNATIONAL'
        ? INTERNATIONAL_DIVISIONS_DATA.map((d) => ({
            code: d.code,
            nameAr: d.nameAr,
            nameEn: d.nameEn,
            iconName: d.iconName,
            stages: d.stages.map((s) => ({
              code: s.code,
              nameAr: s.nameAr,
              nameEn: s.nameEn,
              gradeCodes: [...s.gradeCodes]
            }))
          }))
        : undefined,
    grades: sortGradesDescending(
      c.grades.map((g) => ({ code: g.code, titleAr: g.titleAr, titleEn: g.titleEn }))
    )
  }));
}

export function normalizeApiCurriculaTracks(rawTracks: any[]): ICurriculumTrack[] {
  return rawTracks.map((t: any) => {
    const node = CANONICAL_CURRICULUM_TREE.find((c) => c.code === t.code);
    let divisions = t.divisions;
    let nameAr = t.nameAr || node?.titleAr || t.code;
    let nameEn = t.nameEn || node?.titleEn || t.nameAr;
    let grades = t.grades || [];
    if (t.code === 'INTERNATIONAL') {
      if (!t.nameAr || t.nameAr.includes('البريطانية')) {
        nameAr = 'المناهج الدولية';
        nameEn = 'International Curriculum';
      }
      if (!divisions?.length) {
        divisions = INTERNATIONAL_DIVISIONS_DATA.map((d) => ({
          code: d.code,
          nameAr: d.nameAr,
          nameEn: d.nameEn,
          iconName: d.iconName,
          stages: d.stages.map((s) => ({ code: s.code, nameAr: s.nameAr, nameEn: s.nameEn }))
        }));
      }
      if (!grades || grades.length <= 4) {
        const intlNode = CANONICAL_CURRICULUM_TREE.find((c) => c.code === 'INTERNATIONAL');
        grades = intlNode?.grades
          ? intlNode.grades.map((g) => ({ code: g.code, titleAr: g.titleAr, titleEn: g.titleEn }))
          : grades;
      }
    }
    return {
      code: t.code,
      nameAr,
      nameEn,
      divisions,
      grades: normalizeDynamicTrackGrades(grades)
    };
  });
}

export function resolveDivisionIcon(name?: string, code?: string): AppIconName {
  if (name === 'award' || name === 'graduation-cap' || name === 'book-open' || name === 'globe') {
    return name;
  }
  if (code === 'AMERICAN_CURRICULUM') return 'award';
  if (code === 'BRITISH_CURRICULUM') return 'graduation-cap';
  return 'book-open';
}

export function resolveCurriculumTrackName(
  tracks: readonly ICurriculumTrack[],
  code: CurriculumCode,
  isArabic: boolean
): string {
  const track = tracks.find((t) => t.code === code);
  if (code === 'INTERNATIONAL') {
    const isLegacy = !track?.nameAr || track.nameAr.includes('البريطانية');
    if (isArabic) {
      return !isLegacy ? track!.nameAr : 'المناهج الدولية';
    }
    return !isLegacy && track?.nameEn ? track.nameEn : 'International Curriculum';
  }
  return isArabic ? track?.nameAr || code : track?.nameEn || track?.nameAr || code;
}

export function resolveIntlDivisions(tracks: readonly ICurriculumTrack[]): {
  code: AdminIntlDivisionCode;
  nameAr: string;
  nameEn: string;
  iconName?: string;
  flag: string;
}[] {
  const track = tracks.find((t) => t.code === 'INTERNATIONAL');
  const configured = track?.divisions || [];
  return [
    {
      code: 'AMERICAN_CURRICULUM',
      nameAr: configured.find((d) => d.code === 'AMERICAN_CURRICULUM')?.nameAr || 'المنهج الأمريكي',
      nameEn: configured.find((d) => d.code === 'AMERICAN_CURRICULUM')?.nameEn || 'American Curriculum',
      iconName: 'award',
      flag: ''
    },
    {
      code: 'BRITISH_CURRICULUM',
      nameAr: configured.find((d) => d.code === 'BRITISH_CURRICULUM')?.nameAr || 'المنهج البريطاني',
      nameEn: configured.find((d) => d.code === 'BRITISH_CURRICULUM')?.nameEn || 'British Curriculum',
      iconName: 'graduation-cap',
      flag: ''
    }
  ];
}

export function resolveIntlStagesForDivision(
  tracks: readonly ICurriculumTrack[],
  divCode: AdminIntlDivisionCode
): { code: string; nameAr: string; nameEn: string; gradeCodes: readonly string[] }[] {
  const track = tracks.find((t) => t.code === 'INTERNATIONAL');
  const configuredDiv = track?.divisions?.find((d) => d.code === divCode);
  const canonDiv = INTERNATIONAL_DIVISIONS_DATA.find((d) => d.code === divCode);
  if (!canonDiv) return [];
  return canonDiv.stages.map((s) => {
    const cfgStage = configuredDiv?.stages?.find((cs) => cs.code === s.code);
    return {
      code: s.code,
      nameAr: cfgStage?.nameAr || s.nameAr,
      nameEn: cfgStage?.nameEn || s.nameEn,
      gradeCodes: s.gradeCodes
    };
  });
}

export function resolveGradesForIntlStageInDivision(
  tracks: readonly ICurriculumTrack[],
  stage: { gradeCodes: readonly string[] }
): IGradeOption[] {
  const track = tracks.find((t) => t.code === 'INTERNATIONAL');
  if (!track) return [];
  return stage.gradeCodes
    .map((code) => track.grades.find((g) => g.code === code))
    .filter((g): g is IGradeOption => Boolean(g));
}

export function resolveGradeOptionsForCurriculum(
  tracks: readonly ICurriculumTrack[],
  curr: CurriculumCode,
  selectedGulfCountry: AdminGulfCountryCode,
  selectedIntlDivision: AdminIntlDivisionCode
): IGradeOption[] {
  const track = tracks.find((t) => t.code === curr);
  if (curr === 'GULF') {
    const countryData = findGulfCountry(selectedGulfCountry);
    if (countryData) {
      const canonical = countryData.grades.map((g) => ({
        code: g.code,
        titleAr: g.titleAr,
        titleEn: g.titleEn,
        isCustom: false
      }));
      const custom = (track?.grades || []).filter(
        (g) => g.isCustom && (!g.countryCode || g.countryCode === countryData.code)
      );
      return [...canonical, ...custom];
    }
  }
  if (curr === 'INTERNATIONAL') {
    const divData = findInternationalDivision(selectedIntlDivision);
    if (divData) {
      const divGradeCodes = new Set(divData.stages.flatMap((s) => s.gradeCodes));
      const custom = (track?.grades || []).filter(
        (g) => g.isCustom && (!g.divisionCode || g.divisionCode === selectedIntlDivision)
      );
      if (track) {
        const filtered = track.grades.filter((g) => divGradeCodes.has(g.code));
        if (filtered.length > 0) return [...filtered, ...custom];
      }
      return [
        ...divData.grades.map((g) => ({
          code: g.code,
          titleAr: g.titleAr,
          titleEn: g.titleEn,
          isCustom: false
        })),
        ...custom
      ];
    }
  }
  return track ? track.grades : [];
}

export function resolveDisplayedGradesForTrack(
  track: ICurriculumTrack,
  modalGulfCountry: AdminGulfCountryCode
): IGradeOption[] {
  if (track.code === 'GULF') {
    const countryData = findGulfCountry(modalGulfCountry);
    if (countryData) {
      return track.grades
        .filter((g) => !g.isCustom || !g.countryCode || g.countryCode === countryData.code)
        .map((g) => {
          if (g.isCustom) return g;
          const cg = countryData.grades.find((item) => item.code === g.code);
          return {
            ...g,
            code: g.code,
            titleAr: cg ? cg.titleAr : g.titleAr,
            titleEn: cg ? cg.titleEn || cg.titleAr : g.titleEn || g.titleAr,
            order: g.order,
            isCustom: false
          };
        });
    }
  }
  return track.grades;
}

export function resolveOverviewGradesForTrack(
  track: ICurriculumTrack,
  overviewGulfCountry: AdminGulfCountryCode,
  overviewIntlDivision: AdminIntlDivisionCode
): IGradeOption[] {
  if (track.code === 'GULF') {
    const countryData = findGulfCountry(overviewGulfCountry);
    if (countryData) {
      const countryCodes = new Set(countryData.grades.map((cg) => cg.code));
      return track.grades
        .filter(
          (g) =>
            countryCodes.has(g.code) ||
            (g.isCustom && (!g.countryCode || g.countryCode === countryData.code))
        )
        .map((g) => {
          const cg = countryData.grades.find((item) => item.code === g.code);
          return {
            ...g,
            code: g.code,
            titleAr: cg ? cg.titleAr : g.titleAr,
            titleEn: cg ? cg.titleEn || cg.titleAr : g.titleEn || g.titleAr,
            order: g.order,
            isCustom: g.isCustom
          };
        });
    }
  }
  if (track.code === 'INTERNATIONAL') {
    const divData = findInternationalDivision(overviewIntlDivision);
    if (divData) {
      const divCodes = new Set(divData.stages.flatMap((s) => s.gradeCodes));
      return track.grades.filter(
        (g) =>
          divCodes.has(g.code) ||
          (g.isCustom && (!g.divisionCode || g.divisionCode === overviewIntlDivision))
      );
    }
  }
  return track.grades;
}

export function resolveGulfStagesForModal(
  tracks: readonly ICurriculumTrack[],
  countryCode: AdminGulfCountryCode,
  track?: ICurriculumTrack
): ICurriculumStage[] {
  const t = track || tracks.find((x) => x.code === 'GULF');
  const configuredDiv = t?.divisions?.find((d) => d.code === countryCode);
  if (configuredDiv?.stages?.length) return configuredDiv.stages;
  const country = findGulfCountry(countryCode);
  return (country?.stages || []).map((s, idx) => ({
    code: s.code,
    nameAr: s.nameAr,
    nameEn: s.nameEn,
    gradeCodes: [...s.gradeCodes],
    order: idx + 1
  }));
}

export function resolveGradesForGulfStage(
  stage: { gradeCodes?: readonly string[] },
  track: ICurriculumTrack,
  modalGulfCountry: AdminGulfCountryCode
): IGradeOption[] {
  const displayed = resolveDisplayedGradesForTrack(track, modalGulfCountry);
  const codes = stage.gradeCodes || [];
  return displayed.filter((g) => codes.includes(g.code));
}

export function resolveOtherGulfGrades(
  track: ICurriculumTrack,
  modalGulfCountry: AdminGulfCountryCode
): IGradeOption[] {
  const country = findGulfCountry(modalGulfCountry);
  if (!country) return [];
  const stageCodes = new Set(country.stages.flatMap((s) => s.gradeCodes));
  return resolveDisplayedGradesForTrack(track, modalGulfCountry).filter((g) => {
    if (stageCodes.has(g.code)) return false;
    if (g.countryCode && g.countryCode !== country.code) return false;
    return true;
  });
}

export function resolveIntlDivisionsForModal(track: ICurriculumTrack): ICurriculumDivision[] {
  if (track.divisions?.length) return track.divisions;
  return INTERNATIONAL_DIVISIONS_DATA.map((d) => ({
    code: d.code,
    nameAr: d.nameAr,
    nameEn: d.nameEn,
    iconName: d.iconName,
    stages: d.stages.map((s, idx) => ({
      code: s.code,
      nameAr: s.nameAr,
      nameEn: s.nameEn,
      gradeCodes: [...s.gradeCodes],
      order: idx + 1
    }))
  }));
}

export function resolveStagesForModalIntlDivision(
  track: ICurriculumTrack,
  modalIntlDivision: AdminIntlDivisionCode
): ICurriculumStage[] {
  const divs = resolveIntlDivisionsForModal(track);
  const div = divs.find((d) => d.code === modalIntlDivision) || divs[0];
  return div?.stages || [];
}

export function resolveGradesForIntlStage(
  stage: ICurriculumStage,
  track: ICurriculumTrack,
  modalIntlDivision: AdminIntlDivisionCode
): IGradeOption[] {
  if (!stage) return [];
  const canonDiv = INTERNATIONAL_DIVISIONS_DATA.find((d) => d.code === modalIntlDivision);
  const canonStage = canonDiv?.stages.find((s) => s.code === stage.code);
  const targetCodes = stage.gradeCodes?.length ? stage.gradeCodes : canonStage?.gradeCodes || [];
  return targetCodes
    .map((code) => track.grades.find((g) => g.code === code))
    .filter((g): g is IGradeOption => Boolean(g));
}

export function resolveOtherIntlGrades(
  track: ICurriculumTrack,
  activeDivCode: AdminIntlDivisionCode
): IGradeOption[] {
  const allStageCodes = new Set(
    INTERNATIONAL_DIVISIONS_DATA.flatMap((d) => d.stages.flatMap((s) => s.gradeCodes))
  );
  return track.grades.filter((g) => {
    if (allStageCodes.has(g.code)) return false;
    if (g.divisionCode && g.divisionCode !== activeDivCode) return false;
    return true;
  });
}

export function resolveGradeCodesForIntlStage(divCode: string, stageCode: string): readonly string[] {
  const canonDiv = INTERNATIONAL_DIVISIONS_DATA.find((d) => d.code === divCode);
  return canonDiv?.stages.find((s) => s.code === stageCode)?.gradeCodes || [];
}

export function resolveCanonicalGradeMeta(code: string): IGradeLevelMeta | undefined {
  return CANONICAL_CURRICULUM_TREE.find((c) => c.code === 'INTERNATIONAL')?.grades.find(
    (g) => g.code === code
  );
}

export function formatGradeDisplayLabel(code: string, titleEn?: string): string {
  if (titleEn?.trim()) return titleEn.trim();
  for (const track of CANONICAL_CURRICULUM_TREE) {
    const match = track.grades.find((g) => g.code === code);
    if (match) return match.titleEn || match.titleAr;
  }
  for (const country of GULF_COUNTRIES_DATA) {
    const match = country.grades.find((g) => g.code === code);
    if (match) return match.titleEn || match.titleAr;
  }
  return (code || '').replace(/_/g, ' ');
}

export function resolveFirstCanonicalGrade(
  curr: CurriculumCode,
  modalAddGradeCountry: AdminGulfCountryCode,
  modalAddGradeIntlDivision: AdminIntlDivisionCode
): { code: string; titleAr: string; titleEn?: string } | undefined {
  if (curr === 'GULF') return findGulfCountry(modalAddGradeCountry)?.grades[0];
  if (curr === 'INTERNATIONAL') {
    return findInternationalDivision(modalAddGradeIntlDivision)?.grades[0];
  }
  return CANONICAL_CURRICULUM_TREE.find((c) => c.code === curr)?.grades[0];
}

export function applyMoveGradeToTracks(
  tracks: readonly ICurriculumTrack[],
  trackCode: CurriculumCode,
  gradeCode: string,
  delta: -1 | 1,
  modalGulfCountry: AdminGulfCountryCode,
  viewGrades?: IGradeOption[]
): ICurriculumTrack[] | null {
  const track = tracks.find((t) => t.code === trackCode);
  if (!track) return null;

  const list = viewGrades || track.grades;
  const viewIdx = list.findIndex((g) => g.code === gradeCode);
  const neighbor = list[viewIdx + delta];
  if (viewIdx < 0 || !neighbor) return null;

  const gradesCopy = [...track.grades];
  const fromIdx = gradesCopy.findIndex((g) => g.code === gradeCode);
  const toIdx = gradesCopy.findIndex((g) => g.code === neighbor.code);
  if (fromIdx < 0 || toIdx < 0) return null;

  const tmp = gradesCopy[fromIdx]!;
  gradesCopy[fromIdx] = gradesCopy[toIdx]!;
  gradesCopy[toIdx] = tmp;
  const reindexedGrades = gradesCopy.map((g, i) => ({ ...g, order: i + 1 }));

  const swapInStages = (stages: ICurriculumStage[] = []) =>
    stages.map((s) => {
      if (!s.gradeCodes?.includes(gradeCode) || !s.gradeCodes.includes(neighbor.code)) return s;
      const codes = [...s.gradeCodes];
      const i1 = codes.indexOf(gradeCode);
      const i2 = codes.indexOf(neighbor.code);
      const t = codes[i1]!;
      codes[i1] = codes[i2]!;
      codes[i2] = t;
      return { ...s, gradeCodes: codes };
    });

  let updatedDivs = track.divisions;
  if (trackCode === 'INTERNATIONAL') {
    updatedDivs = resolveIntlDivisionsForModal(track).map((d) => ({
      ...d,
      stages: swapInStages(d.stages)
    }));
  } else if (trackCode === 'GULF') {
    const updatedStages = swapInStages(resolveGulfStagesForModal(tracks, modalGulfCountry, track));
    const existing = track.divisions || [];
    updatedDivs = existing.some((d) => d.code === modalGulfCountry)
      ? existing.map((d) => (d.code === modalGulfCountry ? { ...d, stages: updatedStages } : d))
      : [...existing, { code: modalGulfCountry, nameAr: modalGulfCountry, stages: updatedStages }];
  }

  return tracks.map((t) =>
    t.code === trackCode ? { ...t, grades: reindexedGrades, divisions: updatedDivs || t.divisions } : t
  );
}

export function applyMoveIntlStageToTracks(
  tracks: readonly ICurriculumTrack[],
  trackCode: CurriculumCode,
  divisionCode: string,
  stageCode: string,
  delta: -1 | 1
): ICurriculumTrack[] | null {
  const track = tracks.find((t) => t.code === trackCode);
  if (!track) return null;
  const currentDivs = resolveIntlDivisionsForModal(track);
  const div = currentDivs.find((d) => d.code === divisionCode);
  if (!div?.stages || div.stages.length <= 1) return null;

  const idx = div.stages.findIndex((s) => s.code === stageCode);
  const swapped = swapAdjacent(div.stages, idx, delta);
  if (!swapped) return null;

  const reindexed = swapped.map((s, i) => ({ ...s, order: i + 1 }));
  const updatedDivs = currentDivs.map((d) =>
    d.code === divisionCode ? { ...d, stages: reindexed } : d
  );
  return tracks.map((t) => (t.code === trackCode ? { ...t, divisions: updatedDivs } : t));
}

export function applyMoveGulfStageToTracks(
  tracks: readonly ICurriculumTrack[],
  trackCode: CurriculumCode,
  countryCode: string,
  stageCode: string,
  delta: -1 | 1,
  modalGulfCountry: AdminGulfCountryCode
): ICurriculumTrack[] | null {
  const track = tracks.find((t) => t.code === trackCode);
  if (!track) return null;
  const currentStages = resolveGulfStagesForModal(tracks, modalGulfCountry, track);
  const idx = currentStages.findIndex((s) => s.code === stageCode);
  const swapped = swapAdjacent(currentStages, idx, delta);
  if (!swapped) return null;

  const reindexed = swapped.map((s, i) => ({ ...s, order: i + 1 }));
  const existing = track.divisions || [];
  const updatedDivs = existing.some((d) => d.code === countryCode)
    ? existing.map((d) => (d.code === countryCode ? { ...d, stages: reindexed } : d))
    : [...existing, { code: countryCode, nameAr: countryCode, stages: reindexed }];

  return tracks.map((t) => (t.code === trackCode ? { ...t, divisions: updatedDivs } : t));
}
