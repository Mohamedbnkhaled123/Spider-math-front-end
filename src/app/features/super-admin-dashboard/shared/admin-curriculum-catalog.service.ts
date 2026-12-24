import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import {
  AcademicTermCode,
  CurriculumCode,
  ICurriculumTrack,
  IGradeOption
} from '@core/models';
import {
  CANONICAL_CURRICULUM_TREE,
  IGulfStageDefinition,
  GULF_COUNTRIES_DATA,
  INTERNATIONAL_DIVISIONS_DATA,
  curriculumHasTerms,
  findGulfCountry,
  findInternationalDivision,
  formatCurriculumTermLabel,
  normalizeAcademicTermCode,
  normalizeDynamicTrackGrades,
  resolveTrackHasTermsFlag,
  sortGradesDescending
} from '../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';
import { PublicDiscoveryService } from '../../../core/services/public-discovery.service';

export { normalizeAcademicTermCode };

export type AdminGulfCountryCode = 'SA' | 'QA' | 'AE' | 'KW';
export type AdminIntlDivisionCode = 'AMERICAN_CURRICULUM' | 'BRITISH_CURRICULUM';

export interface AdminGulfCountryOption {
  readonly code: AdminGulfCountryCode;
  readonly nameAr: string;
  readonly shortNameAr: string;
  readonly nameEn: string;
  readonly shortNameEn: string;
}

export interface AdminIntlStageGroup {
  readonly divCode: string;
  readonly code: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly gradeCodes: readonly string[];
}

export interface AdminTrackGradeGroup {
  readonly code: CurriculumCode;
  readonly label: string;
  readonly grades: IGradeOption[];
}

export interface ActiveGradesApiResponse {
  success?: boolean;
  data?: {
    activeGrades?: string[];
    curriculaTracks?: any[];
  };
}

export const ADMIN_GULF_COUNTRIES: readonly AdminGulfCountryOption[] = [
  { code: 'SA', nameAr: 'المملكة العربية السعودية', shortNameAr: 'السعودية', nameEn: 'Saudi Arabia', shortNameEn: 'Saudi' },
  { code: 'QA', nameAr: 'دولة قطر', shortNameAr: 'قطر', nameEn: 'Qatar', shortNameEn: 'Qatar' },
  { code: 'AE', nameAr: 'الإمارات العربية المتحدة', shortNameAr: 'الإمارات', nameEn: 'United Arab Emirates', shortNameEn: 'UAE' },
  { code: 'KW', nameAr: 'دولة الكويت', shortNameAr: 'الكويت', nameEn: 'Kuwait', shortNameEn: 'Kuwait' }
];

export function normalizeCurriculumCode(raw?: string | null): CurriculumCode | '' {
  const val = (raw || '').trim().toUpperCase();
  if (!val) return '';
  if (val === 'EGYPTIAN' || val.includes('مصري')) return 'EGYPTIAN';
  if (val === 'GULF' || val.includes('خليج')) return 'GULF';
  if (val === 'INTERNATIONAL' || val.includes('دولي') || val.includes('بريطاني')) return 'INTERNATIONAL';
  if (val === 'AMERICAN' || val.includes('دبلوم') || val.includes('أمريك') || val.includes('امريك')) {
    return 'AMERICAN';
  }
  return '';
}

export function normalizeCountryCode(raw?: string | null): string {
  const val = (raw || '').trim().toUpperCase();
  if (!val) return '';
  if (val === 'SA' || val === 'KSA' || val === 'SAUDI' || val === 'SAUDI ARABIA' || val.includes('سعود')) {
    return 'SA';
  }
  if (val === 'QA' || val === 'QAT' || val === 'QATAR' || val.includes('قطر')) return 'QA';
  if (
    val === 'AE' ||
    val === 'UAE' ||
    val.includes('EMIRATES') ||
    val.includes('إمارات') ||
    val.includes('امارات')
  ) {
    return 'AE';
  }
  if (val === 'KW' || val === 'KWT' || val === 'KUWAIT' || val.includes('كويت')) return 'KW';
  if (val === 'EG' || val === 'EGY' || val === 'EGYPT' || val.includes('مصر')) return 'EG';
  return val;
}

export function buildCanonicalCurriculumTracks(): ICurriculumTrack[] {
  return CANONICAL_CURRICULUM_TREE.map((c) => ({
    code: c.code as CurriculumCode,
    nameAr: c.titleAr,
    nameEn: c.titleEn,
    hasTerms: c.hasTerms,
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
      c.grades.map((g) => ({
        code: g.code,
        titleAr: g.titleAr,
        titleEn: g.titleEn
      }))
    )
  }));
}

/**
 * Merges remote `/api/v1/public/active-grades` tracks with the canonical hierarchy tree
 * while preserving the teacher's custom dynamic grade ordering (`normalizeDynamicTrackGrades`).
 */
export function mergeRemoteCurriculumTracks(remoteTracks: any[]): ICurriculumTrack[] {
  if (!Array.isArray(remoteTracks) || remoteTracks.length === 0) {
    return buildCanonicalCurriculumTracks();
  }

  return CANONICAL_CURRICULUM_TREE.map((node) => {
    const t = remoteTracks.find((rt: any) => rt.code === node.code);
    let divisions = t?.divisions;
    let nameAr = t?.nameAr || node.titleAr || node.code;
    let nameEn = t?.nameEn || node.titleEn || nameAr;
    let grades =
      Array.isArray(t?.grades) && t.grades.length > 0
        ? t.grades
        : node.grades.map((g) => ({ code: g.code, titleAr: g.titleAr, titleEn: g.titleEn }));

    if (node.code === 'INTERNATIONAL') {
      const isLegacy = !t?.nameAr || t.nameAr.includes('البريطانية');
      if (isLegacy) {
        nameAr = 'المناهج الدولية';
        nameEn = 'International Curriculum';
      }
      if (!divisions || divisions.length === 0) {
        divisions = INTERNATIONAL_DIVISIONS_DATA.map((d) => ({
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
        }));
      }
      if (!grades || grades.length <= 4) {
        grades = node.grades.map((g) => ({ code: g.code, titleAr: g.titleAr, titleEn: g.titleEn }));
      }
    }

    const hasRemoteGrades =
      Array.isArray(t?.grades) &&
      t.grades.length > 0 &&
      !(node.code === 'INTERNATIONAL' && t.grades.length <= 4);

    const hasTerms = resolveTrackHasTermsFlag(t, node.hasTerms);
    return {
      code: node.code as CurriculumCode,
      nameAr,
      nameEn,
      ...(typeof hasTerms === 'boolean' ? { hasTerms } : {}),
      ...(typeof t?.has_terms === 'boolean' ? { has_terms: t.has_terms } : {}),
      divisions,
      grades: hasRemoteGrades ? normalizeDynamicTrackGrades(grades) : sortGradesDescending(grades)
    };
  });
}

export function isCanonicalGulfGradeCode(code: string): boolean {
  const clean = (code || '').trim().toUpperCase();
  if (!clean) return false;
  return GULF_COUNTRIES_DATA.some((c) => c.grades.some((g) => g.code === clean));
}

/**
 * Resolves Gulf grades for a given country from the live configured track.
 * Canonical shared Gulf codes (GRADE_1..GRADE_12) present in `track.grades` are ALWAYS
 * visible across all four Gulf countries — even if an entry has `isCustom: true` and a
 * `countryCode` (which only scopes its custom display title to that country).
 * If a canonical grade was deleted from `track.grades`, it stays omitted everywhere.
 */
export function resolveGulfGradesFromTrack(
  track: ICurriculumTrack | undefined,
  countryCode: AdminGulfCountryCode
): IGradeOption[] {
  const countryData = findGulfCountry(countryCode);
  if (!countryData) return track?.grades ? [...track.grades] : [];
  if (!track) {
    return countryData.grades.map((g) => ({
      code: g.code,
      titleAr: g.titleAr,
      titleEn: g.titleEn,
      shortLabelAr: g.shortLabelAr,
      shortLabelEn: g.shortLabelEn,
      stageAr: g.stageAr,
      stageEn: g.stageEn,
      isCustom: false
    }));
  }

  const countryGradeMap = new Map(countryData.grades.map((cg) => [cg.code, cg]));
  const countryStageByGrade = new Map(
    countryData.stages.flatMap((s) => s.gradeCodes.map((c) => [c, s.code] as const))
  );
  return (track.grades || [])
    .filter((g) => countryGradeMap.has(g.code) || !g.countryCode || g.countryCode === countryData.code)
    .map((g) => {
      const cg = countryGradeMap.get(g.code);
      if (!cg) return g;
      const stageCode = countryStageByGrade.get(g.code) || g.stageCode;
      const mappedOverride = g.countryTitles?.[countryData.code];
      const hasLegacyOverride =
        !g.countryTitles &&
        Boolean(g.isCustom) &&
        (!g.countryCode || g.countryCode === countryData.code);
      const overrideTitleAr = mappedOverride?.titleAr || (hasLegacyOverride ? g.titleAr : '');
      const overrideTitleEn = mappedOverride
        ? mappedOverride.titleEn || mappedOverride.titleAr
        : hasLegacyOverride
          ? g.titleEn || g.titleAr
          : '';
      const hasOverride = Boolean(overrideTitleAr);
      return {
        ...g,
        code: g.code,
        titleAr: hasOverride ? overrideTitleAr : cg.titleAr,
        titleEn: hasOverride ? overrideTitleEn : cg.titleEn || cg.titleAr,
        shortLabelAr: cg.shortLabelAr,
        shortLabelEn: cg.shortLabelEn,
        stageCode,
        stageAr: cg.stageAr,
        stageEn: cg.stageEn,
        countryCode: hasOverride ? countryData.code : undefined,
        order: g.order,
        isCustom: hasOverride
      };
    });
}

@Injectable({ providedIn: 'root' })
export class AdminCurriculumCatalogService {
  private readonly http = inject(HttpClient);
  private readonly discoveryService = inject(PublicDiscoveryService);
  private readonly langService = inject(LangService);

  readonly gulfCountries = ADMIN_GULF_COUNTRIES;
  readonly curriculaTracks = signal<ICurriculumTrack[]>(buildCanonicalCurriculumTracks());
  readonly activeGrades = signal<string[]>(['SEC_3']);

  loadTracksMetadata(): Observable<ActiveGradesApiResponse | null> {
    return (this.discoveryService.fetchActiveGradesRaw() as Observable<ActiveGradesApiResponse>).pipe(
      tap((res) => {
        const active = res?.data?.activeGrades;
        if (Array.isArray(active) && active.length > 0) {
          this.activeGrades.set(active);
        }
        const remoteTracks = res?.data?.curriculaTracks;
        if (Array.isArray(remoteTracks) && remoteTracks.length > 0) {
          this.curriculaTracks.set(mergeRemoteCurriculumTracks(remoteTracks));
        }
      }),
      catchError(() => of(null))
    );
  }

  syncActiveGradesAndTracks(
    activeGrades: readonly string[],
    curriculaTracks: readonly ICurriculumTrack[]
  ): void {
    this.activeGrades.set([...activeGrades]);
    if (Array.isArray(curriculaTracks) && curriculaTracks.length > 0) {
      this.curriculaTracks.set(
        curriculaTracks.map((t) => ({
          ...t,
          ...(typeof resolveTrackHasTermsFlag(t) === 'boolean' ? { hasTerms: resolveTrackHasTermsFlag(t) } : {}),
          grades: normalizeDynamicTrackGrades(t.grades || [])
        }))
      );
    }
  }

  curriculumHasTerms(curr: 'ALL' | CurriculumCode | string | null | undefined, gradeLevel?: string | null): boolean {
    return Boolean(curr && curr !== 'ALL' && curriculumHasTerms(curr, gradeLevel, this.curriculaTracks()));
  }

  getCurriculumTrackName(
    code: CurriculumCode,
    tracks: ICurriculumTrack[] = this.curriculaTracks(),
    isArabic: boolean = this.langService.isArabic()
  ): string {
    const track = tracks.find((t) => t.code === code);
    if (code === 'INTERNATIONAL') {
      const isLegacy = !track?.nameAr || track.nameAr.includes('البريطانية');
      if (isArabic) {
        return !isLegacy ? track!.nameAr : 'المناهج الدولية';
      }
      return !isLegacy && track?.nameEn ? track.nameEn : 'International Curriculum';
    }
    if (isArabic) {
      return track?.nameAr || code;
    }
    return track?.nameEn || track?.nameAr || code;
  }

  getIntlDivisions(
    tracks: ICurriculumTrack[] = this.curriculaTracks()
  ): { code: AdminIntlDivisionCode; nameAr: string; nameEn: string }[] {
    const track = tracks.find((t) => t.code === 'INTERNATIONAL');
    const configuredDivs = track?.divisions || [];
    return [
      {
        code: 'AMERICAN_CURRICULUM',
        nameAr:
          configuredDivs.find((d) => d.code === 'AMERICAN_CURRICULUM')?.nameAr || 'المنهج الأمريكي',
        nameEn:
          configuredDivs.find((d) => d.code === 'AMERICAN_CURRICULUM')?.nameEn ||
          'American Curriculum'
      },
      {
        code: 'BRITISH_CURRICULUM',
        nameAr:
          configuredDivs.find((d) => d.code === 'BRITISH_CURRICULUM')?.nameAr || 'المنهج البريطاني',
        nameEn:
          configuredDivs.find((d) => d.code === 'BRITISH_CURRICULUM')?.nameEn ||
          'British Curriculum'
      }
    ];
  }

  resolveGradesForCurriculum(
    curr: CurriculumCode,
    gulfCountry: 'ALL' | AdminGulfCountryCode,
    intlDiv: 'ALL' | AdminIntlDivisionCode,
    tracks: ICurriculumTrack[] = this.curriculaTracks()
  ): IGradeOption[] {
    const track = tracks.find((t) => t.code === curr);
    if (curr === 'GULF') {
      if (gulfCountry !== 'ALL') {
        return resolveGulfGradesFromTrack(track, gulfCountry);
      }
      return track ? track.grades : [];
    }

    if (curr === 'INTERNATIONAL') {
      if (intlDiv !== 'ALL') {
        const divData = findInternationalDivision(intlDiv);
        if (divData) {
          const divCodes = new Set(divData.stages.flatMap((s) => s.gradeCodes));
          const customForDiv = (track?.grades || []).filter(
            (g) =>
              g.isCustom &&
              !divCodes.has(g.code) &&
              (!g.divisionCode || g.divisionCode === intlDiv)
          );
          if (track && (track.grades || []).length > 0) {
            const filtered = track.grades.filter((g) => divCodes.has(g.code));
            return [...filtered, ...customForDiv];
          }
          return [
            ...divData.grades.map((g) => ({
              code: g.code,
              titleAr: g.titleAr,
              titleEn: g.titleEn,
              isCustom: false
            })),
            ...customForDiv
          ];
        }
      }
      return track ? track.grades : [];
    }

    return track ? track.grades : [];
  }

  buildAllTrackGradeGroups(
    tracks: ICurriculumTrack[] = this.curriculaTracks(),
    isArabic: boolean = this.langService.isArabic()
  ): AdminTrackGradeGroup[] {
    const seenCodes = new Set<string>();
    return tracks
      .map((track) => {
        const seenTitlesInTrack = new Set<string>();
        const uniqueGrades = (track.grades || []).filter((g) => {
          const codeKey = (g.code || '').trim().toUpperCase();
          const titleKey = (g.titleAr || g.titleEn || g.code || '').trim();
          if (!codeKey || seenCodes.has(codeKey) || seenTitlesInTrack.has(titleKey)) {
            return false;
          }
          seenCodes.add(codeKey);
          seenTitlesInTrack.add(titleKey);
          return true;
        });
        return {
          code: track.code,
          label: this.getCurriculumTrackName(track.code, tracks, isArabic),
          grades: uniqueGrades
        };
      })
      .filter((group) => group.grades.length > 0);
  }

  getGulfStagesForCountry(
    gulfCountry: 'ALL' | AdminGulfCountryCode
  ): readonly IGulfStageDefinition[] {
    const countryCode = gulfCountry === 'ALL' ? 'SA' : gulfCountry;
    return findGulfCountry(countryCode)?.stages || [];
  }

  getIntlStages(
    selectedDiv: 'ALL' | AdminIntlDivisionCode,
    tracks: ICurriculumTrack[] = this.curriculaTracks(),
    isArabic: boolean = this.langService.isArabic()
  ): AdminIntlStageGroup[] {
    const targetDivs =
      selectedDiv === 'ALL'
        ? INTERNATIONAL_DIVISIONS_DATA
        : INTERNATIONAL_DIVISIONS_DATA.filter((d) => d.code === selectedDiv);
    const track = tracks.find((t) => t.code === 'INTERNATIONAL');

    return targetDivs.flatMap((canonDiv) => {
      const configuredDiv = track?.divisions?.find((d) => d.code === canonDiv.code);
      return canonDiv.stages.map((s) => {
        const configuredStage = configuredDiv?.stages?.find((cs) => cs.code === s.code);
        const divPrefix =
          selectedDiv === 'ALL'
            ? isArabic
              ? `${canonDiv.nameAr} - `
              : `${canonDiv.nameEn} - `
            : '';
        return {
          divCode: canonDiv.code,
          code: `${canonDiv.code}_${s.code}`,
          nameAr: `${divPrefix}${configuredStage?.nameAr || s.nameAr}`,
          nameEn: `${divPrefix}${configuredStage?.nameEn || s.nameEn}`,
          gradeCodes: s.gradeCodes
        };
      });
    });
  }

  detectIntlDivisionForGrade(
    gradeCode: string,
    tracks: ICurriculumTrack[] = this.curriculaTracks()
  ): AdminIntlDivisionCode | null {
    const clean = (gradeCode || '').trim();
    if (!clean) return null;
    for (const div of INTERNATIONAL_DIVISIONS_DATA) {
      if (div.stages.some((s) => s.gradeCodes.includes(clean))) {
        return div.code;
      }
    }
    const track = tracks.find((t) => t.code === 'INTERNATIONAL');
    const customGrade = track?.grades.find((g) => g.code === clean);
    if (
      customGrade?.divisionCode === 'AMERICAN_CURRICULUM' ||
      customGrade?.divisionCode === 'BRITISH_CURRICULUM'
    ) {
      return customGrade.divisionCode;
    }
    return null;
  }

  getCurriculumLabel(
    raw?: string,
    tracks: ICurriculumTrack[] = this.curriculaTracks(),
    isArabic: boolean = this.langService.isArabic()
  ): string {
    const code = normalizeCurriculumCode(raw);
    if (code) return this.getCurriculumTrackName(code, tracks, isArabic);
    return raw || '';
  }

  getCountryLabel(
    countryRaw?: string,
    isArabic: boolean = this.langService.isArabic()
  ): string {
    const code = normalizeCountryCode(countryRaw);
    const match = this.gulfCountries.find((c) => c.code === code);
    if (match) return isArabic ? match.shortNameAr : match.shortNameEn;
    if (code === 'EG') return isArabic ? 'مصر' : 'Egypt';
    return countryRaw || '';
  }

  getGradeLabel(
    gradeCode?: string,
    curriculumRaw?: string,
    countryRaw?: string,
    tracks: ICurriculumTrack[] = this.curriculaTracks(),
    isArabic: boolean = this.langService.isArabic()
  ): string {
    const clean = (gradeCode || '').trim();
    if (!clean) return '';
    const upperClean = clean.toUpperCase();
    const normCurr = normalizeCurriculumCode(curriculumRaw);
    const normCountry = normalizeCountryCode(countryRaw);
    if (
      normCurr === 'GULF' &&
      (normCountry === 'SA' || normCountry === 'QA' || normCountry === 'AE' || normCountry === 'KW')
    ) {
      const gulfTrack = tracks.find((t) => t.code === 'GULF');
      const liveGulfMatch = resolveGulfGradesFromTrack(gulfTrack, normCountry).find(
        (g) => g.code.trim().toUpperCase() === upperClean
      );
      if (liveGulfMatch) {
        return isArabic ? liveGulfMatch.titleAr : liveGulfMatch.titleEn || liveGulfMatch.titleAr;
      }
      const countryData = findGulfCountry(normCountry);
      const found = countryData?.grades.find((g) => g.code.trim().toUpperCase() === upperClean);
      if (found) return isArabic ? found.titleAr : found.titleEn;
    }
    for (const track of tracks) {
      if (normCurr && track.code !== normCurr) continue;
      const found = track.grades.find((g) => g.code.trim().toUpperCase() === upperClean);
      if (found) return isArabic ? found.titleAr : found.titleEn || found.titleAr;
    }
    for (const track of tracks) {
      const found = track.grades.find((g) => g.code.trim().toUpperCase() === upperClean);
      if (found) return isArabic ? found.titleAr : found.titleEn || found.titleAr;
    }
    if (upperClean === 'GRADE_CUSTOM' || upperClean.startsWith('CUSTOM_')) {
      return isArabic ? 'صف مخصص' : 'Custom Grade';
    }
    return clean;
  }

  getTermLabel(
    termRaw?: string | null,
    curriculumOrIsArabic?: string | boolean | null,
    gradeLevel?: string | null,
    isArabic: boolean = this.langService.isArabic()
  ): string {
    if (typeof curriculumOrIsArabic === 'boolean' || !curriculumOrIsArabic) return '';
    return formatCurriculumTermLabel({ curriculum: curriculumOrIsArabic, gradeLevel, term: termRaw, isArabic, tracks: this.curriculaTracks() });
  }
}
