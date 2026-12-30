import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';
import { FeedbackChannel, FeedbackService } from './feedback.service';

export interface FeedbackPromptRequest {
  sourceChannel: FeedbackChannel;
  flowStage: string;
  conversationId?: string;
}

@Injectable({ providedIn: 'root' })
export class FeedbackPromptService {
  private readonly promptSubject = new Subject<FeedbackPromptRequest>();
  readonly prompt$ = this.promptSubject.asObservable();
  private readonly dismissSubject = new Subject<string>();
  readonly dismiss$ = this.dismissSubject.asObservable();
  private readonly checkedFlows = new Set<string>();
  private readonly checkingFlows = new Set<string>();
  private readonly pendingRequests = new Map<string, FeedbackPromptRequest>();
  private activePromptKey: string | null = null;

  constructor(private feedbackService: FeedbackService) {}

  initialize(): void {
    // Status is checked lazily for the exact flow that just completed.
  }

  requestPrompt(sourceChannel: FeedbackChannel, flowStage: string, conversationId?: string): void {
    const normalizedFlow = (flowStage || '').trim();
    if (!normalizedFlow) return;

    const request: FeedbackPromptRequest = { sourceChannel, flowStage: normalizedFlow };
    if (conversationId) {
      request.conversationId = conversationId;
    }
    const userId = this.getCurrentUserId();

    // Guest submissions are intentionally not eligibility-limited. Use the
    // browser session only to serialize prompts, while allowing every flow
    // completion (including a repeated flow) to create another feedback row.
    if (!userId) {
      const key = this.guestFlowKey(normalizedFlow);
      if (this.activePromptKey === key) return;
      if (this.activePromptKey) {
        this.pendingRequests.set(key, request);
        return;
      }
      this.activePromptKey = key;
      this.promptSubject.next(request);
      return;
    }

    const key = this.flowKey(userId, normalizedFlow);
    if (this.activePromptKey === key || this.isLocallySubmitted(userId, normalizedFlow)) return;

    if (this.activePromptKey && this.activePromptKey !== key) {
      this.pendingRequests.set(key, request);
    }

    if (this.checkedFlows.has(key)) {
      this.emitIfEligible(request, userId);
      return;
    }

    this.pendingRequests.set(key, request);
    this.checkServerStatus(userId, normalizedFlow);
  }

  dismissPrompt(flowStage?: string): void {
    if (!this.activePromptKey) return;
    const userId = this.getCurrentUserId();
    if (flowStage) {
      const expectedKey = userId
        ? this.flowKey(userId, flowStage)
        : this.guestFlowKey(flowStage);
      if (this.activePromptKey !== expectedKey) return;
    }
    this.activePromptKey = null;
    this.dismissSubject.next(flowStage || '');
    this.flushPendingRequests();
  }

  markSubmitted(flowStage: string): void {
    const normalizedFlow = (flowStage || '').trim();
    if (!normalizedFlow) return;

    const userId = this.getCurrentUserId();
    if (!userId) {
      // Guest feedback can be submitted repeatedly, including for the same
      // flow. Clear only the active prompt; do not persist an eligibility flag.
      const key = this.guestFlowKey(normalizedFlow);
      this.pendingRequests.delete(key);
      if (this.activePromptKey === key) this.activePromptKey = null;
      this.flushPendingRequests();
      return;
    }

    const key = this.flowKey(userId, normalizedFlow);
    try {
      localStorage.setItem(this.submittedKey(userId, normalizedFlow), 'true');
    } catch {
      // Server-side eligibility remains authoritative if browser storage is unavailable.
    }
    this.checkedFlows.add(key);
    this.pendingRequests.delete(key);
    if (this.activePromptKey === key) this.activePromptKey = null;
    this.flushPendingRequests();
  }

  hasAuthenticatedUser(): boolean {
    return this.getCurrentUserId() !== null;
  }

  private checkServerStatus(userId: string, flowStage: string): void {
    const key = this.flowKey(userId, flowStage);
    if (this.checkedFlows.has(key) || this.checkingFlows.has(key)) return;

    if (this.isLocallySubmitted(userId, flowStage)) {
      this.checkedFlows.add(key);
      this.pendingRequests.delete(key);
      return;
    }

    this.checkingFlows.add(key);
    this.feedbackService.getMyFeedbackStatus(flowStage).subscribe({
      next: response => {
        this.checkingFlows.delete(key);
        this.checkedFlows.add(key);
        if (response?.data?.has_submitted) {
          try {
            localStorage.setItem(this.submittedKey(userId, flowStage), 'true');
          } catch {
            // The server remains the source of truth.
          }
          this.pendingRequests.delete(key);
          return;
        }

        const pending = this.pendingRequests.get(key);
        this.pendingRequests.delete(key);
        if (pending) this.emitIfEligible(pending, userId);
      },
      error: () => {
        // Keep feedback optional and available during a temporary status outage.
        // The submission endpoint still enforces the per-user/per-flow uniqueness.
        this.checkingFlows.delete(key);
        this.checkedFlows.add(key);
        const pending = this.pendingRequests.get(key);
        this.pendingRequests.delete(key);
        if (pending) this.emitIfEligible(pending, userId);
      }
    });
  }

  private emitIfEligible(request: FeedbackPromptRequest, userId: string): void {
    const key = this.flowKey(userId, request.flowStage);
    if (this.isLocallySubmitted(userId, request.flowStage)) return;

    if (this.activePromptKey) {
      if (this.activePromptKey !== key) this.pendingRequests.set(key, request);
      return;
    }

    this.activePromptKey = key;
    this.promptSubject.next(request);
  }

  private flushPendingRequests(): void {
    const userId = this.getCurrentUserId();
    const prefix = userId ? `${userId}::` : `guest::${this.feedbackService.getSessionId()}::`;
    if (this.activePromptKey) return;

    for (const [key, request] of this.pendingRequests.entries()) {
      if (!key.startsWith(prefix)) continue;
      if (userId && this.isLocallySubmitted(userId, request.flowStage)) {
        this.pendingRequests.delete(key);
        continue;
      }
      if (!userId) {
        this.pendingRequests.delete(key);
        this.activePromptKey = key;
        this.promptSubject.next(request);
        return;
      }
      if (this.checkedFlows.has(key)) {
        this.pendingRequests.delete(key);
        this.emitIfEligible(request, userId);
        return;
      }
      this.checkServerStatus(userId, request.flowStage);
      return;
    }
  }

  private flowKey(userId: string, flowStage: string): string {
    return `${userId}::${flowStage}`;
  }

  private guestFlowKey(flowStage: string): string {
    return `guest::${this.feedbackService.getSessionId()}::${flowStage}`;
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

  private submittedKey(userId: string, flowStage: string): string {
    return `feedback_submitted_user_${userId}_flow_${encodeURIComponent(flowStage)}`;
  }

  private isLocallySubmitted(userId: string, flowStage: string): boolean {
    try {
      return localStorage.getItem(this.submittedKey(userId, flowStage)) === 'true';
    } catch {
      return false;
    }
  }
}
