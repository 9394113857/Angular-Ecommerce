import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { FeedbackChannel, FeedbackService } from './feedback.service';

export interface FeedbackPromptRequest {
  sourceChannel: FeedbackChannel;
  flowStage: string;
}

@Injectable({ providedIn: 'root' })
export class FeedbackPromptService {
  private readonly promptSubject = new Subject<FeedbackPromptRequest>();
  readonly prompt$ = this.promptSubject.asObservable();
  readonly submitted$ = new BehaviorSubject<boolean>(false);
  private readonly checkedUsers = new Set<string>();
  private readonly checkingUsers = new Set<string>();
  private readonly pendingRequests = new Map<string, FeedbackPromptRequest>();
  private activeUserId: string | null = null;

  constructor(private feedbackService: FeedbackService) {}

  initialize(): void {
    const userId = this.getCurrentUserId();
    if (userId) this.checkServerStatus(userId);
  }

  requestPrompt(sourceChannel: FeedbackChannel, flowStage: string): void {
    if (!flowStage) return;
    const request = { sourceChannel, flowStage };
    const userId = this.getCurrentUserId();

    if (!userId) {
      if (!this.wasPrompted(flowStage, null)) {
        this.markPrompted(flowStage, null);
        this.promptSubject.next(request);
      }
      return;
    }

    this.activateUser(userId);
    if (this.isLocallySubmitted(userId)) {
      this.submitted$.next(true);
      return;
    }

    if (this.checkedUsers.has(userId)) {
      this.emitIfEligible(request, userId);
      return;
    }

    if (!this.pendingRequests.has(userId)) this.pendingRequests.set(userId, request);
    this.checkServerStatus(userId);
  }

  markSubmitted(): void {
    const userId = this.getCurrentUserId();
    if (userId) {
      localStorage.setItem(this.submittedKey(userId), 'true');
      this.checkedUsers.add(userId);
      this.pendingRequests.delete(userId);
      this.submitted$.next(true);
    }
  }

  private checkServerStatus(userId: string): void {
    if (this.checkedUsers.has(userId) || this.checkingUsers.has(userId)) return;
    if (this.isLocallySubmitted(userId)) {
      this.checkedUsers.add(userId);
      this.activateUser(userId);
      this.submitted$.next(true);
      return;
    }

    this.checkingUsers.add(userId);
    this.feedbackService.getMyFeedbackStatus().subscribe({
      next: response => {
        this.checkingUsers.delete(userId);
        this.checkedUsers.add(userId);
        this.activateUser(userId);
        if (response?.data?.has_submitted) {
          localStorage.setItem(this.submittedKey(userId), 'true');
          this.pendingRequests.delete(userId);
          this.submitted$.next(true);
          return;
        }
        this.submitted$.next(false);
        const pending = this.pendingRequests.get(userId);
        this.pendingRequests.delete(userId);
        if (pending) this.emitIfEligible(pending, userId);
      },
      error: () => {
        // Keep the optional feedback experience available if the status API is
        // temporarily unavailable. The backend still rejects duplicate submissions.
        this.checkingUsers.delete(userId);
        this.checkedUsers.add(userId);
        const pending = this.pendingRequests.get(userId);
        this.pendingRequests.delete(userId);
        if (pending) this.emitIfEligible(pending, userId);
      }
    });
  }

  private emitIfEligible(request: FeedbackPromptRequest, userId: string): void {
    if (this.wasPrompted(request.flowStage, userId)) return;
    this.markPrompted(request.flowStage, userId);
    this.promptSubject.next(request);
  }

  private activateUser(userId: string): void {
    if (this.activeUserId !== userId) {
      this.activeUserId = userId;
      this.submitted$.next(this.isLocallySubmitted(userId));
    }
  }

  private getCurrentUserId(): string | null {
    try {
      const user = JSON.parse(localStorage.getItem('userLoggedIn') || 'null');
      if (user?.id !== undefined && user?.id !== null) return String(user.id);
      const sellerId = localStorage.getItem('sellerLoggedIn');
      return sellerId ? String(sellerId) : null;
    } catch {
      return null;
    }
  }

  private submittedKey(userId: string): string {
    return `feedback_submitted_user_${userId}`;
  }

  private isLocallySubmitted(userId: string): boolean {
    return localStorage.getItem(this.submittedKey(userId)) === 'true';
  }

  private promptedKey(userId: string | null): string {
    return userId ? `feedback_prompted_stages_${userId}` : 'feedback_prompted_stages_guest';
  }

  private wasPrompted(flowStage: string, userId: string | null): boolean {
    try {
      const stages = JSON.parse(sessionStorage.getItem(this.promptedKey(userId)) || '[]');
      return Array.isArray(stages) && stages.includes(flowStage);
    } catch { return false; }
  }

  private markPrompted(flowStage: string, userId: string | null): void {
    try {
      const key = this.promptedKey(userId);
      const stages = JSON.parse(sessionStorage.getItem(key) || '[]');
      const next = Array.isArray(stages) ? stages : [];
      if (!next.includes(flowStage)) next.push(flowStage);
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Feedback is optional; unavailable browser storage must not interrupt the user.
    }
  }
}
