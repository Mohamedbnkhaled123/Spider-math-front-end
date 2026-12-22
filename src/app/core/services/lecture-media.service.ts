import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { buildPdfStreamUrl } from '../../shared/components/protected-pdf-canvas/protected-pdf-viewport.util';
import { IPlaybackHeartbeatResponse } from '../../shared/components/protected-youtube-player/protected-youtube-player.models';

export interface ISecurePlaybackPdfItem {
  readonly id?: string;
  readonly _id?: string;
  readonly fileId?: string;
  readonly title?: string;
  readonly titleAr?: string;
  readonly titleEn?: string;
  readonly allowPrint?: boolean;
  readonly isPrintAllowed?: boolean;
}

export interface ISecurePlaybackResponse {
  readonly success: boolean;
  readonly data?: {
    readonly videoId?: string;
    readonly sessionVideoToken?: string;
    readonly watchedChunksBitmap?: string;
    readonly pdfMaterials?: ReadonlyArray<ISecurePlaybackPdfItem>;
  };
}

export interface IPdfCompleteResponse {
  readonly success: boolean;
  readonly data?: {
    readonly recorded?: boolean;
    readonly completedPdfOnlyLecture?: boolean;
    readonly lectureId?: string;
    readonly isCompleted?: boolean;
    readonly xpAwarded?: boolean;
    readonly watchPercentage?: number;
  };
}

export interface IWatchHeartbeatRequest {
  readonly currentPlaybackSec: number;
  readonly isCompleted: boolean;
  readonly watchedChunks?: number[];
}

export interface IWatchHeartbeatEnvelope {
  readonly success: boolean;
  readonly data: IPlaybackHeartbeatResponse;
}

/**
 * Canonical HTTP gateway for protected lecture media (video playback tokens,
 * PDF binary streams, PDF-only completion acknowledgments, and 5-second watch heartbeats).
 */
@Injectable({ providedIn: 'root' })
export class LectureMediaService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = '/api/v1/lectures';

  getSecurePlayback(lectureId: string): Observable<ISecurePlaybackResponse> {
    return this.http.get<ISecurePlaybackResponse>(
      `${this.apiBase}/${encodeURIComponent(lectureId)}/secure-playback`
    );
  }

  fetchPdfBinary(lectureId: string, fileId: string): Observable<ArrayBuffer> {
    const url = buildPdfStreamUrl(lectureId, fileId || '');
    return this.http.get(url, { responseType: 'arraybuffer' });
  }

  /**
   * Explicit write-side acknowledgment for PDF open telemetry & PDF-only lecture completion.
   * Calls POST /api/v1/lectures/:id/pdf-complete (Student role only).
   */
  acknowledgePdfOpen(lectureId: string): Observable<IPdfCompleteResponse> {
    return this.http.post<IPdfCompleteResponse>(
      `${this.apiBase}/${encodeURIComponent(lectureId)}/pdf-complete`,
      {}
    );
  }

  sendWatchHeartbeat(
    lectureId: string,
    payload: IWatchHeartbeatRequest
  ): Observable<IWatchHeartbeatEnvelope> {
    return this.http.post<IWatchHeartbeatEnvelope>(
      `${this.apiBase}/${encodeURIComponent(lectureId)}/watch-heartbeat`,
      payload
    );
  }
}
