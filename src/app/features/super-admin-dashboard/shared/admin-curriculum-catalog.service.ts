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
  INTERNATIONAL_DIVISIONS_DATA,
  curriculumHasTerms,
  findGulfCountry,
  findInternationalDivision,
  normalizeDynamicTrackGrades,
  sortGradesDescending
} from '../../../core/constants/curriculum-tree.constant';
import { LangService } from '../../../core/seo-theme-i18n/lang.service';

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
  {
    code: 'SA',
    nameAr: 'المملكة العربية السعودية',
    shortNameAr: 'السعودية',
    nameEn: 'Saudi Arabia',
    shortNameEn: 'Saudi'
  },
  {
    code: 'QA',
    nameAr: 'دولة قطر',
    shortNameAr: 'قطر',
    nameEn: 'Qatar',
    shortNameEn: 'Qatar'
  },
  {
    code: 'AE',
    nameAr: 'الإمارات العربية المتحدة',
    shortNameAr: 'الإمارات',
    nameEn: 'United Arab Emirates',
    shortNameEn: 'UAE'
  },
  {
    code: 'KW',
    nameAr: 'دولة الكويت',
    shortNameAr: 'الكويت',
    nameEn: 'Kuwait',
    shortNameEn: 'Kuwait'
  }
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

export function normalizeAcademicTermCode(raw?: string | null): AcademicTermCode | '' {
  const val = (raw || '').trim().toUpperCase();
  if (!val) return '';
  if (val === 'TERM_1' || val === 'TERM 1' || val.includes('أول') || val.includes('اول')) return 'TERM_1';
  if (val === 'TERM_2' || val === 'TERM 2' || val.includes('ثان')) return 'TERM_2';
  return '';
}

export function buildCanonicalCurriculumTracks(): ICurriculumTrack[] {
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

    return {
      code: node.code as CurriculumCode,
      nameAr,
      nameEn,
      divisions,
      grades: hasRemoteGrades ? normalizeDynamicTrackGrades(grades) : sortGradesDescending(grades)
    };
  });
}

@Injectable({ providedIn: 'root' })
export class AdminCurriculumCatalogService {
  private readonly http = inject(HttpClient);
  private readonly langService = inject(LangService);

  readonly gulfCountries = ADMIN_GULF_COUNTRIES;
  readonly curriculaTracks = signal<ICurriculumTrack[]>(buildCanonicalCurriculumTracks());
  readonly activeGrades = signal<string[]>(['SEC_3']);

  loadTracksMetadata(): Observable<ActiveGradesApiResponse | null> {
    return this.http.get<ActiveGradesApiResponse>('/api/v1/public/active-grades').pipe(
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

  curriculumHasTerms(curr: 'ALL' | CurriculumCode): boolean {
    return curr !== 'ALL' && curriculumHasTerms(curr);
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
        const countryData = findGulfCountry(gulfCountry);
        if (countryData) {
          const standardCodes = new Set(countryData.grades.map((g) => g.code));
          const customForCountry = (track?.grades || []).filter(
            (g) =>
              g.isCustom &&
              !standardCodes.has(g.code) &&
              g.countryCode === countryData.code
          );
          return [
            ...countryData.grades.map((g) => ({
              code: g.code,
              titleAr: g.titleAr,
              titleEn: g.titleEn,
              isCustom: false
            })),
            ...customForCountry
          ];
        }
      }
      return track ? track.grades : [];
    }

    if (curr === 'INTERNATIONAL') {
      if (intlDiv !== 'ALL') {
        const divData = findInternationalDivision(intlDiv);
        if (divData) {
          const divCodes = new Set(divData.stages.flatMap((s) => s.gradeCodes));
          const customForDiv = (track?.grades || []).filter(
            (g) => g.isCustom && !divCodes.has(g.code) && g.divisionCode === intlDiv
          );
          if (track) {
            const filtered = track.grades.filter((g) => divCodes.has(g.code));
            if (filtered.length > 0) return [...filtered, ...customForDiv];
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
    const normCurr = normalizeCurriculumCode(curriculumRaw);
    const normCountry = normalizeCountryCode(countryRaw);
    if (
      normCurr === 'GULF' &&
      (normCountry === 'SA' || normCountry === 'QA' || normCountry === 'AE' || normCountry === 'KW')
    ) {
      const countryData = findGulfCountry(normCountry);
      const found = countryData?.grades.find((g) => g.code === clean);
      if (found) return isArabic ? found.titleAr : found.titleEn;
    }
    for (const track of tracks) {
      if (normCurr && track.code !== normCurr) continue;
      const found = track.grades.find((g) => g.code === clean);
      if (found) return isArabic ? found.titleAr : found.titleEn || found.titleAr;
    }
    for (const track of tracks) {
      const found = track.grades.find((g) => g.code === clean);
      if (found) return isArabic ? found.titleAr : found.titleEn || found.titleAr;
    }
    return clean;
  }

  getTermLabel(termRaw?: string, isArabic: boolean = this.langService.isArabic()): string {
    const code = normalizeAcademicTermCode(termRaw);
    if (code === 'TERM_1') return isArabic ? 'الترم الأول' : 'Term 1';
    if (code === 'TERM_2') return isArabic ? 'الترم الثاني' : 'Term 2';
    return '';
  }
}
