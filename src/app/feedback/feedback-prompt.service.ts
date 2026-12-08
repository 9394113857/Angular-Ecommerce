import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { FeedbackChannel } from './feedback.service';

export interface FeedbackPromptRequest {
  sourceChannel: FeedbackChannel;
  flowStage: string;
}

@Injectable({ providedIn: 'root' })
export class FeedbackPromptService {
  private readonly promptSubject = new Subject<FeedbackPromptRequest>();
  readonly prompt$ = this.promptSubject.asObservable();
  private readonly sessionKey = 'feedback_prompted_stages';

  requestPrompt(sourceChannel: FeedbackChannel, flowStage: string): void {
    if (!flowStage || this.wasPrompted(flowStage)) return;
    this.markPrompted(flowStage);
    this.promptSubject.next({ sourceChannel, flowStage });
  }

  private wasPrompted(flowStage: string): boolean {
    try {
      const stages = JSON.parse(sessionStorage.getItem(this.sessionKey) || '[]');
      return Array.isArray(stages) && stages.includes(flowStage);
    } catch { return false; }
  }

  private markPrompted(flowStage: string): void {
    try {
      const stages = JSON.parse(sessionStorage.getItem(this.sessionKey) || '[]');
      const next = Array.isArray(stages) ? stages : [];
      if (!next.includes(flowStage)) next.push(flowStage);
      sessionStorage.setItem(this.sessionKey, JSON.stringify(next));
    } catch {
      // Feedback is optional; unavailable browser storage must not interrupt the user.
    }
  }
}
