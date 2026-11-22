/**
 * Spider Math Educational Platform
 * Core Domain Models — Notifications (API DTO vs. UI ViewModel)
 */

export type StudentNotificationType =
  | 'HOMEWORK_GRADED'
  | 'NEW_LECTURE'
  | 'XP_AWARD'
  | 'ANNOUNCEMENT';

/**
 * Raw API transport DTO returned by `/api/v1/notifications`.
 */
export interface INotificationApiDto {
  readonly _id: string;
  readonly recipient_id?: string;
  readonly recipient_role?: string;
  readonly alert_category: string;
  readonly title_ar: string;
  readonly title_en: string;
  readonly body_ar: string;
  readonly body_en: string;
  readonly action_url?: string | null;
  readonly youtube_solution_url?: string | null;
  readonly is_read: boolean;
  readonly created_at: string;
}

/**
 * UI presentation model consumed by student dashboard views.
 */
export interface INotificationViewModel {
  id: string;
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
  type: StudentNotificationType;
  timestamp: string;
  createdAtIso?: string;
  isRead: boolean;
  actionUrl?: string;
}

export interface INotificationsPagination {
  readonly page: number;
  readonly limit: number;
  readonly total: number;
  readonly totalPages: number;
}

export interface INotificationsResponse {
  readonly notifications: INotificationApiDto[];
  readonly unreadCount: number;
  readonly pagination?: INotificationsPagination;
}
