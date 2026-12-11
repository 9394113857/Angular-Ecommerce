import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export type FeedbackChannel = 'website' | 'chatbot';

export interface FeedbackSubmissionStatus {
  success: boolean;
  data: { user_id: number; flow_stage?: string; has_submitted: boolean };
}

export interface FeedbackSubmissionPayload {
  session_id: string;
  source_channel: FeedbackChannel;
  source_service: string;
  flow_stage: string;
  feedback_type: string;
  category: string;
  rating?: number;
  sentiment?: 'positive' | 'neutral' | 'negative';
  comments?: string;
  metadata: Record<string, unknown>;
}

@Injectable({ providedIn: 'root' })
export class FeedbackService {
  // Same-origin path is forwarded by Vercel and the Angular dev proxy.
  private readonly API_URL = '/feedback-api/api/v1/feedback';

  constructor(private http: HttpClient) {}

  getMyFeedbackStatus(flowStage: string): Observable<FeedbackSubmissionStatus> {
    return this.http.get<FeedbackSubmissionStatus>(
      `${this.API_URL}/status?flow_stage=${encodeURIComponent(flowStage)}`
    );
  }

  submitFeedback(payload: FeedbackSubmissionPayload): Observable<unknown> {
    return this.http.post(this.API_URL, payload);
  }

  getSessionId(): string {
    let sessionId = localStorage.getItem('session_id');
    if (!sessionId) {
      sessionId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `feedback-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem('session_id', sessionId);
    }
    return sessionId;
  }
}
