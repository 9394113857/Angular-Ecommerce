import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { FeedbackPromptComponent } from './feedback-prompt.component';
import { FeedbackPromptService } from './feedback-prompt.service';
import { FeedbackService } from './feedback.service';

describe('FeedbackPromptComponent', () => {
  let component: FeedbackPromptComponent;
  let fixture: ComponentFixture<FeedbackPromptComponent>;
  let feedbackService: jasmine.SpyObj<FeedbackService>;

  beforeEach(() => {
    Object.keys(localStorage)
      .filter(key => key.startsWith('feedback_submitted_user_'))
      .forEach(key => localStorage.removeItem(key));
    localStorage.removeItem('sellerLoggedIn');
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 42 }));
    feedbackService = jasmine.createSpyObj<FeedbackService>(
      'FeedbackService', ['submitFeedback', 'getSessionId', 'getMyFeedbackStatus']
    );
    feedbackService.getSessionId.and.returnValue('test-session');
    feedbackService.getMyFeedbackStatus.and.returnValue(of({ success: true, data: { user_id: 42, flow_stage: 'cart', has_submitted: false } }));
    feedbackService.submitFeedback.and.returnValue(of({ success: true }));

    TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule],
      declarations: [FeedbackPromptComponent],
      providers: [
        { provide: FeedbackService, useValue: feedbackService },
        { provide: Router, useValue: { url: '/cart' } }
      ]
    });

    fixture = TestBed.createComponent(FeedbackPromptComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('allows the shopper to skip without sending feedback or marking the flow submitted', () => {
    component.openPrompt();
    component.skipFeedback();

    expect(component.isOpen).toBeFalse();
    expect(feedbackService.submitFeedback).not.toHaveBeenCalled();
  });

  it('closes when the active feedback flow is dismissed from chat', () => {
    const promptService = TestBed.inject(FeedbackPromptService);
    promptService.requestPrompt('chatbot', 'recommendation_feedback');
    fixture.detectChanges();
    expect(component.isOpen).toBeTrue();

    promptService.dismissPrompt('recommendation_feedback');
    fixture.detectChanges();

    expect(component.isOpen).toBeFalse();
    expect(component.rating).toBeNull();
    expect(component.comments).toBe('');
  });

  it('renders a separate optional trigger when configured as the homepage widget', () => {
    component.showTrigger = true;
    component.autoTrigger = false;
    component.cornerWidget = true;
    component.flowStage = 'homepage_optional_feedback';
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector('.feedback-trigger') as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    expect(trigger.textContent).toContain('Feedback');
    expect(trigger.textContent).not.toContain('Optional');
    trigger.click();
    fixture.detectChanges();
    expect(component.isOpen).toBeTrue();
  });

  it('hides the homepage widget when the signed-in user already submitted that flow', () => {
    feedbackService.getMyFeedbackStatus.and.returnValue(of({
      success: true,
      data: { user_id: 42, flow_stage: 'homepage_optional_feedback', has_submitted: true }
    }));

    const homepageFixture = TestBed.createComponent(FeedbackPromptComponent);
    const homepageComponent = homepageFixture.componentInstance;
    homepageComponent.autoTrigger = false;
    homepageComponent.cornerWidget = true;
    homepageComponent.flowStage = 'homepage_optional_feedback';
    homepageFixture.detectChanges();

    expect(feedbackService.getMyFeedbackStatus).toHaveBeenCalledWith('homepage_optional_feedback');
    expect(homepageComponent.showTrigger).toBeFalse();
    expect(homepageFixture.nativeElement.querySelector('.feedback-trigger')).toBeNull();
    homepageFixture.destroy();
  });

  it('submits optional website feedback with the current flow stage', () => {
    component.openPrompt();
    component.selectRating(4);
    component.comments = 'Cart was easy to use.';
    component.submitFeedback();

    expect(feedbackService.submitFeedback).toHaveBeenCalledWith(jasmine.objectContaining({
      session_id: 'test-session',
      source_channel: 'website',
      source_service: 'Angular-Ecommerce',
      flow_stage: 'cart',
      feedback_type: 'experience',
      category: 'general',
      rating: 4,
      sentiment: 'positive',
      comments: 'Cart was easy to use.'
    }));
    expect(component.submitted).toBeTrue();
    expect(component.isOpen).toBeFalse();
  });

  it('submits optional guest feedback without requiring an authenticated account', () => {
    localStorage.removeItem('userLoggedIn');
    localStorage.removeItem('sellerLoggedIn');
    component.sourceChannel = 'chatbot';
    component.flowStage = 'order_tracking_completed';
    component.selectRating(5);
    component.submitFeedback();

    expect(feedbackService.submitFeedback).toHaveBeenCalledWith(jasmine.objectContaining({
      session_id: 'test-session',
      source_channel: 'chatbot',
      flow_stage: 'order_tracking_completed',
      feedback_type: 'experience',
      sentiment: 'positive'
    }));
    expect(component.submitted).toBeTrue();
  });

  it('includes the chatbot conversation ID when submitting chatbot feedback', () => {
    const promptService = TestBed.inject(FeedbackPromptService);
    promptService.requestPrompt('chatbot', 'chat_conversation', 'conversation-123');
    component.selectRating(5);
    component.submitFeedback();

    expect(feedbackService.submitFeedback).toHaveBeenCalledWith(jasmine.objectContaining({
      source_channel: 'chatbot',
      flow_stage: 'chat_conversation',
      conversation_id: 'conversation-123'
    }));
  });

  it('labels chatbot feedback with the chatbot source channel', () => {
    component.sourceChannel = 'chatbot';
    component.flowStage = 'chat_conversation';
    component.selectRating(2);
    component.submitFeedback();

    expect(feedbackService.submitFeedback).toHaveBeenCalledWith(jasmine.objectContaining({
      source_channel: 'chatbot',
      flow_stage: 'chat_conversation',
      sentiment: 'negative'
    }));
  });
});
