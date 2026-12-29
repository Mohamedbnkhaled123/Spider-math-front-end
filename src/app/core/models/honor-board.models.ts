/**
 * Spider Math Educational Platform
 * Core Domain Models — Honor Board (Hall of Fame)
 * Single Source of Truth shared between Public Discovery and Admin CMS.
 */

export interface IHonorBoardEntry {
  id?: string;
  rank: number;
  nameAr: string;
  nameEn?: string;
  systemAr: string;
  systemEn?: string;
  achievementAr: string;
  achievementEn?: string;
  locationAr?: string;
  locationEn?: string;
  xp?: number;
  accuracy?: number;
  badgeAr?: string;
  badgeEn?: string;
  avatarUrl?: string;
  is_active?: boolean;
  isAutoTop?: boolean;
}
