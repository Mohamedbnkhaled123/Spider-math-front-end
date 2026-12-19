import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

export interface IMathTopicItem {
  id: string;
  key: string;
  nameAr: string;
  nameEn: string;
  orderIndex: number;
  isSystem: boolean;
  isActive: boolean;
}

export const DEFAULT_CLIENT_MATH_TOPICS: readonly IMathTopicItem[] = [
  { id: 'default_numbers_operations', key: 'numbers_operations', nameAr: 'الأعداد والعمليات', nameEn: 'Numbers & Operations', orderIndex: 1, isSystem: true, isActive: true },
  { id: 'default_algebra', key: 'algebra', nameAr: 'الجبر', nameEn: 'Algebra', orderIndex: 2, isSystem: true, isActive: true },
  { id: 'default_advanced_math', key: 'advanced_math', nameAr: 'الرياضيات المتقدمة', nameEn: 'Advanced Math', orderIndex: 3, isSystem: true, isActive: true },
  { id: 'default_precalculus_matrices', key: 'precalculus_matrices', nameAr: 'ما قبل التفاضل والمصفوفات', nameEn: 'Precalculus & Matrices', orderIndex: 4, isSystem: true, isActive: true },
  { id: 'default_geometry', key: 'geometry', nameAr: 'الهندسة', nameEn: 'Geometry', orderIndex: 5, isSystem: true, isActive: true },
  { id: 'default_coordinate_geometry_vectors', key: 'coordinate_geometry_vectors', nameAr: 'الهندسة الإحداثية والمتجهات', nameEn: 'Coordinate Geometry & Vectors', orderIndex: 6, isSystem: true, isActive: true },
  { id: 'default_trigonometry', key: 'trigonometry', nameAr: 'حساب المثلثات', nameEn: 'Trigonometry', orderIndex: 7, isSystem: true, isActive: true },
  { id: 'default_statistics_probability', key: 'statistics_probability', nameAr: 'الإحصاء والاحتمالات', nameEn: 'Statistics & Probability', orderIndex: 8, isSystem: true, isActive: true },
  { id: 'default_calculus', key: 'calculus', nameAr: 'التفاضل والتكامل', nameEn: 'Calculus', orderIndex: 9, isSystem: true, isActive: true },
  { id: 'default_statics_dynamics', key: 'statics_dynamics', nameAr: 'الاستاتيكا والديناميكا', nameEn: 'Statics & Dynamics', orderIndex: 10, isSystem: true, isActive: true },
  { id: 'default_problem_solving_word_problems', key: 'problem_solving_word_problems', nameAr: 'المسائل الكلامية وحل المشكلات', nameEn: 'Problem Solving & Word Problems', orderIndex: 11, isSystem: true, isActive: true }
];

@Injectable({ providedIn: 'root' })
export class MathTopicsService {
  private readonly http = inject(HttpClient);
  private loaded = false;

  readonly topics = signal<IMathTopicItem[]>([...DEFAULT_CLIENT_MATH_TOPICS]);
  readonly isLoading = signal<boolean>(false);

  loadTopics(force = false): void {
    if (this.loaded && !force) return;
    if (this.isLoading() && !force) return;
    this.isLoading.set(true);
    this.http.get<{ success: boolean; data: IMathTopicItem[] }>('/api/v1/topics').subscribe({
      next: (res) => {
        const list = Array.isArray(res?.data) && res.data.length > 0 ? res.data : [...DEFAULT_CLIENT_MATH_TOPICS];
        this.topics.set(list);
        this.loaded = true;
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  fetchAdminTopics(): Observable<{ success: boolean; data: IMathTopicItem[] }> {
    return this.http
      .get<{ success: boolean; data: IMathTopicItem[] }>('/api/v1/admin/topics?includeInactive=true')
      .pipe(
        tap((res) => {
          if (Array.isArray(res?.data)) {
            this.topics.set(res.data.filter((t) => t.isActive !== false));
            this.loaded = true;
          }
        })
      );
  }

  createTopic(payload: {
    name_ar: string;
    name_en: string;
    order_index?: number;
  }): Observable<{ success: boolean; data: IMathTopicItem }> {
    return this.http
      .post<{ success: boolean; data: IMathTopicItem }>('/api/v1/admin/topics', payload)
      .pipe(
        tap((res) => {
          if (res?.data) {
            this.topics.update((prev) =>
              [...prev, res.data].sort((a, b) => a.orderIndex - b.orderIndex)
            );
          }
        })
      );
  }

  updateTopic(
    id: string,
    payload: { name_ar?: string; name_en?: string; order_index?: number; is_active?: boolean }
  ): Observable<{ success: boolean; data: IMathTopicItem }> {
    return this.http
      .patch<{ success: boolean; data: IMathTopicItem }>(`/api/v1/admin/topics/${id}`, payload)
      .pipe(
        tap((res) => {
          if (res?.data) {
            this.topics.update((prev) =>
              prev
                .map((t) => (t.id === id ? res.data : t))
                .filter((t) => t.isActive !== false)
                .sort((a, b) => a.orderIndex - b.orderIndex)
            );
          }
        })
      );
  }

  deleteTopic(id: string): Observable<{ success: boolean }> {
    return this.http.delete<{ success: boolean }>(`/api/v1/admin/topics/${id}`).pipe(
      tap(() => {
        this.topics.update((prev) => prev.filter((t) => t.id !== id));
      })
    );
  }

  resolveTopicLabel(topicKey: string | null | undefined, isArabic: boolean): string {
    if (!topicKey) return '';
    const match = this.topics().find((t) => t.key === topicKey);
    if (!match) return topicKey;
    return isArabic ? match.nameAr : match.nameEn;
  }
}
