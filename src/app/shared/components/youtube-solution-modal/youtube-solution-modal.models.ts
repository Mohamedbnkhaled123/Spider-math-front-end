import type { SafeResourceUrl } from '@angular/platform-browser';

export type YoutubeSolutionType = 'VIDEO' | 'POST';

export interface IResolvedYoutubeSolution {
  readonly rawUrl: string;
  readonly embedUrl: SafeResourceUrl | null;
  readonly type: YoutubeSolutionType;
  readonly title: string;
}
