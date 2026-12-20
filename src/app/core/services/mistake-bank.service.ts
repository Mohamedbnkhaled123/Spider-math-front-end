import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import {
  IMistakeBankResponse,
  IMistakePracticeSessionResponse,
  IMistakeRetakeSubmitResponse,
  IRetakeAnswerSubmission,
  MistakeFilterStatus
} from './mistake-bank.models';

interface IApiEnvelope<T> {
  success: boolean;
  data: T;
}

@Injectable({
  providedIn: 'root'
})
export class MistakeBankService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/v1/student/mistake-bank';

  getMistakeBank(filters?: {
    assessmentIds?: ReadonlyArray<string>;
    topicKeys?: ReadonlyArray<string>;
    status?: MistakeFilterStatus;
  }): Observable<IMistakeBankResponse> {
    let params = new HttpParams();
    if (filters?.status) {
      params = params.set('status', filters.status);
    }
    if (filters?.assessmentIds && filters.assessmentIds.length > 0) {
      params = params.set('assessmentId', filters.assessmentIds.join(','));
    }
    if (filters?.topicKeys && filters.topicKeys.length > 0) {
      params = params.set('topicKey', filters.topicKeys.join(','));
    }

    return this.http
      .get<IApiEnvelope<IMistakeBankResponse>>(this.baseUrl, { params })
      .pipe(map((res) => res.data));
  }

  createPracticeSession(payload: {
    assessmentIds?: ReadonlyArray<string>;
    topicKeys?: ReadonlyArray<string>;
    status?: MistakeFilterStatus;
    limit?: number;
  }): Observable<IMistakePracticeSessionResponse> {
    return this.http
      .post<IApiEnvelope<IMistakePracticeSessionResponse>>(`${this.baseUrl}/practice-session`, {
        assessmentIds: payload.assessmentIds ?? [],
        topicKeys: payload.topicKeys ?? [],
        status: payload.status ?? 'ACTIVE',
        limit: payload.limit ?? 50
      })
      .pipe(map((res) => res.data));
  }

  submitRetake(
    answers: ReadonlyArray<IRetakeAnswerSubmission>
  ): Observable<IMistakeRetakeSubmitResponse> {
    return this.http
      .post<IApiEnvelope<IMistakeRetakeSubmitResponse>>(`${this.baseUrl}/submit-retake`, {
        answers
      })
      .pipe(map((res) => res.data));
  }
}
