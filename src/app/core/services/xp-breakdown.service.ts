import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

export type XpSourceCategoryKey = 'quiz' | 'lecture' | 'homework' | 'teacher' | 'regrade' | 'legacy';

export interface IXpSourceBucket {
  key: XpSourceCategoryKey;
  labelAr: string;
  labelEn: string;
  xp: number;
  percentage: number;
  eventsCount: number;
}

export interface IXpRecentLog {
  id: string;
  xpDelta: number;
  actionType: string;
  sourceCategory: XpSourceCategoryKey;
  sourceLabelAr: string;
  sourceLabelEn: string;
  reasonNote: string;
  createdAt: string;
}

export interface IStudentXpBreakdown {
  studentId: string;
  totalXp: number;
  trackedSum: number;
  sources: {
    quiz: IXpSourceBucket;
    lecture: IXpSourceBucket;
    homework: IXpSourceBucket;
    teacher: IXpSourceBucket;
    regrade: IXpSourceBucket;
    legacy: IXpSourceBucket;
  };
  orderedSources: IXpSourceBucket[];
  recentLogs: IXpRecentLog[];
}

@Injectable({ providedIn: 'root' })
export class XpBreakdownService {
  private readonly http = inject(HttpClient);

  getMyXpBreakdown(): Observable<IStudentXpBreakdown | null> {
    return this.http
      .get<{ success: boolean; data: IStudentXpBreakdown }>('/api/v1/gamification/my-xp-breakdown')
      .pipe(map((res) => res?.data ?? null));
  }

  getStudentXpBreakdown(studentId: string): Observable<IStudentXpBreakdown | null> {
    return this.http
      .get<{ success: boolean; data: IStudentXpBreakdown }>(
        `/api/v1/gamification/student/${studentId}/xp-breakdown`
      )
      .pipe(map((res) => res?.data ?? null));
  }
}
