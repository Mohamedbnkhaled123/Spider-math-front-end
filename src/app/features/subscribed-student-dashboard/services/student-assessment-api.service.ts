import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ISyncSubmissionResponse {
  readonly success: boolean;
  readonly data?: {
    readonly submissionId?: string;
    readonly [key: string]: unknown;
  };
}

export interface ISubmissionFeedbackApiResponse {
  readonly success?: boolean;
  readonly data?: Record<string, unknown>;
}

/**
 * Canonical HTTP gateway for student assessment sync, feedback retrieval, and question issue reporting.
 */
@Injectable({ providedIn: 'root' })
export class StudentAssessmentApiService {
  private readonly http = inject(HttpClient);

  syncSubmissionOnline(
    assessmentId: string,
    payload: unknown
  ): Observable<ISyncSubmissionResponse> {
    return this.http.post<ISyncSubmissionResponse>(
      `/api/v1/assessments/${assessmentId}/sync-submission`,
      payload
    );
  }

  getSubmissionFeedback(submissionId: string): Observable<ISubmissionFeedbackApiResponse> {
    return this.http.get<ISubmissionFeedbackApiResponse>(
      `/api/v1/assessments/submissions/${submissionId}/feedback`
    );
  }

  reportQuestionIssue(
    assessmentId: string,
    payload: {
      readonly question_id: string;
      readonly submission_id?: string;
      readonly note: string;
    }
  ): Observable<unknown> {
    return this.http.post(`/api/v1/assessments/${assessmentId}/report-issue`, payload);
  }
}
