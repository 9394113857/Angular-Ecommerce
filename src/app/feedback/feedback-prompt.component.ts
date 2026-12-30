import { Component, HostBinding, Input, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { Router } from '@angular/router';
import { FeedbackChannel, FeedbackService } from './feedback.service';
import { FeedbackPromptService } from './feedback-prompt.service';

@Component({
  selector: 'app-feedback-prompt',
  templateUrl: './feedback-prompt.component.html',
  styleUrls: ['./feedback-prompt.component.css']
})
export class FeedbackPromptComponent implements OnInit, OnDestroy {
  @Input() sourceChannel: FeedbackChannel = 'website';
  @Input() flowStage = '';
  private conversationId?: string;
  @Input() compact = false;
  @Input() autoTrigger = true;
  @Input() showTrigger = true;
  @Input() cornerWidget = false;

  private static nextCommentId = 0;
  readonly commentInputId = `optional-feedback-comment-${FeedbackPromptComponent.nextCommentId++}`;

  @HostBinding('class.feedback-compact')
  get compactHostClass(): boolean {
    return this.compact;
  }

  @HostBinding('class.feedback-homepage-corner')
  get cornerWidgetHostClass(): boolean {
    return this.cornerWidget;
  }

  isOpen = false;
  rating: number | null = null;
  comments = '';
  submitting = false;
  submitted = false;
  errorMessage = '';

  private promptSubscription?: Subscription;
  private dismissSubscription?: Subscription;

  constructor(
    private feedbackService: FeedbackService,
    private feedbackPrompt: FeedbackPromptService,
    private router: Router
  ) {}

  ngOnInit(): void {
    if (this.cornerWidget && this.feedbackPrompt.hasAuthenticatedUser() && this.flowStage.trim()) {
      // Keep the homepage entry point out of the way when this signed-in
      // customer has already submitted for its flow. A status outage must
      // never block shopping, so the small entry point remains available.
      this.feedbackService.getMyFeedbackStatus(this.flowStage.trim()).subscribe({
        next: response => {
          if (response?.data?.has_submitted) {
            this.showTrigger = false;
          }
        }
      });
    }

    if (!this.autoTrigger) return;
    this.promptSubscription = this.feedbackPrompt.prompt$.subscribe(request => {
      this.sourceChannel = request.sourceChannel;
      this.flowStage = request.flowStage;
      this.conversationId = request.conversationId;
      this.submitted = false;
      this.errorMessage = '';
      this.isOpen = true;
    });
    this.dismissSubscription = this.feedbackPrompt.dismiss$.subscribe(flowStage => {
      if (!flowStage || flowStage === this.flowStage) {
        this.isOpen = false;
        this.rating = null;
        this.comments = '';
        this.errorMessage = '';
      }
    });
  }

  ngOnDestroy(): void {
    this.promptSubscription?.unsubscribe();
    this.dismissSubscription?.unsubscribe();
  }

  get canSubmit(): boolean {
    return !this.submitting && (
      this.rating !== null || this.comments.trim().length > 0
    );
  }

  openPrompt(): void {
    this.submitted = false;
    this.errorMessage = '';
    this.conversationId = undefined;
    this.isOpen = true;
  }

  skipFeedback(): void {
    this.feedbackPrompt.dismissPrompt(this.flowStage);
    this.isOpen = false;
    this.rating = null;
    this.comments = '';
    this.errorMessage = '';
  }

  selectRating(value: number): void {
    if (value >= 1 && value <= 5) this.rating = value;
  }

  submitFeedback(): void {
    if (!this.canSubmit) return;

    const comments = this.comments.trim();
    const payload: any = {
      session_id: this.feedbackService.getSessionId(),
      source_channel: this.sourceChannel,
      source_service: 'Angular-Ecommerce',
      flow_stage: this.resolveFlowStage(),
      feedback_type: 'experience',
      category: 'general',
      metadata: {
        page: this.router.url.split('?')[0].split('#')[0],
        prompt_version: 1
      }
    };

    if (this.sourceChannel === 'chatbot' && this.conversationId) {
      payload.conversation_id = this.conversationId;
    }

    if (this.rating !== null) {
      payload.rating = this.rating;
      payload.sentiment = this.rating >= 4
        ? 'positive'
        : this.rating <= 2 ? 'negative' : 'neutral';
    }
    if (comments) payload.comments = comments;

    this.submitting = true;
    this.errorMessage = '';
    this.feedbackService.submitFeedback(payload).subscribe({
      next: () => {
        this.submitting = false;
        this.submitted = true;
        this.isOpen = false;
        this.rating = null;
        this.comments = '';
        if (this.cornerWidget) this.showTrigger = false;
        this.feedbackPrompt.markSubmitted(payload.flow_stage);
      },
      error: error => {
        this.submitting = false;
        if (error?.status === 409 && error?.error?.code === 'FEEDBACK_ALREADY_SUBMITTED') {
          this.feedbackPrompt.markSubmitted(payload.flow_stage);
          this.submitted = true;
          this.isOpen = false;
          if (this.cornerWidget) this.showTrigger = false;
          return;
        }
        this.errorMessage = 'Feedback could not be sent right now. You can keep going and try again later.';
      }
    });
  }

  private resolveFlowStage(): string {
    if (this.flowStage.trim()) return this.flowStage.trim();

    const path = this.router.url.split('?')[0].split('#')[0];
    if (path.startsWith('/product/details/')) return 'product_details';
    if (path === '/cart') return 'cart';
    if (path === '/checkout') return 'checkout';
    if (path.startsWith('/orders/')) return 'order_details';
    if (path === '/orders') return 'orders';
    if (path === '/login') return 'login';
    if (path.startsWith('/seller-')) return 'seller';
    return 'home_browse';
  }
}
