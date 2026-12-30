import { of } from 'rxjs';
import { FeedbackPromptService } from './feedback-prompt.service';
import { FeedbackService } from './feedback.service';

describe('FeedbackPromptService', () => {
  let feedbackService: jasmine.SpyObj<FeedbackService>;

  beforeEach(() => {
    localStorage.removeItem('userLoggedIn');
    localStorage.removeItem('sellerLoggedIn');
    Object.keys(localStorage)
      .filter(key => key.startsWith('feedback_submitted_user_'))
      .forEach(key => localStorage.removeItem(key));
    feedbackService = jasmine.createSpyObj<FeedbackService>(
      'FeedbackService', ['getMyFeedbackStatus', 'getSessionId']
    );
    feedbackService.getSessionId.and.returnValue('guest-session-1');
    feedbackService.getMyFeedbackStatus.and.callFake((flowStage: string) => of({
      success: true,
      data: { user_id: 42, flow_stage: flowStage, has_submitted: false }
    }));
  });

  it('allows guests to receive prompts for multiple completed flows without an account status check', () => {
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'product_details_viewed');
    service.requestPrompt('chatbot', 'order_tracking_completed');

    expect(requests.map(request => request.flowStage)).toEqual(['product_details_viewed']);
    expect(feedbackService.getMyFeedbackStatus).not.toHaveBeenCalled();

    service.dismissPrompt('product_details_viewed');

    expect(requests.map(request => request.flowStage)).toEqual([
      'product_details_viewed',
      'order_tracking_completed'
    ]);
  });

  it('allows a guest to submit feedback repeatedly for the same flow on later completions', () => {
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'cart_item_removed');
    service.markSubmitted('cart_item_removed');
    service.requestPrompt('chatbot', 'cart_item_removed');

    expect(requests.map(request => request.sourceChannel)).toEqual(['website', 'chatbot']);
    expect(requests.length).toBe(2);
    expect(feedbackService.getMyFeedbackStatus).not.toHaveBeenCalled();
  });

  it('publishes the flow dismissal so an active feedback component can close', () => {
    const service = new FeedbackPromptService(feedbackService);
    const dismissals: string[] = [];
    service.dismiss$.subscribe(flowStage => dismissals.push(flowStage));

    service.requestPrompt('chatbot', 'recommendation_feedback');
    service.dismissPrompt('recommendation_feedback');

    expect(dismissals).toEqual(['recommendation_feedback']);
  });

  it('allows a guest to see the same flow again after skipping a prompt', () => {
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'product_details_viewed');
    service.dismissPrompt('product_details_viewed');
    service.requestPrompt('website', 'product_details_viewed');

    expect(requests.map(request => request.flowStage)).toEqual([
      'product_details_viewed',
      'product_details_viewed'
    ]);
  });

  it('checks and prompts for the exact completed authenticated user flow', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 42 }));
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'product_added_to_cart');

    expect(feedbackService.getMyFeedbackStatus).toHaveBeenCalledWith('product_added_to_cart');
    expect(requests).toEqual([{
      sourceChannel: 'website',
      flowStage: 'product_added_to_cart'
    }]);
  });

  it('allows different authenticated flows but suppresses a submitted flow for the same user', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 42 }));
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'product_added_to_cart');
    service.markSubmitted('product_added_to_cart');
    service.requestPrompt('chatbot', 'product_added_to_cart');
    service.requestPrompt('chatbot', 'checkout_completed');

    expect(requests.map(request => request.flowStage)).toEqual([
      'product_added_to_cart',
      'checkout_completed'
    ]);
    expect(localStorage.getItem('feedback_submitted_user_42_flow_product_added_to_cart')).toBe('true');
    expect(localStorage.getItem('feedback_submitted_user_42')).toBeNull();
  });

  it('suppresses a flow already submitted on the server without blocking another flow', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 42 }));
    feedbackService.getMyFeedbackStatus.and.callFake((flowStage: string) => of({
      success: true,
      data: { user_id: 42, flow_stage: flowStage, has_submitted: flowStage === 'checkout_completed' }
    }));
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'checkout_completed');
    service.requestPrompt('website', 'order_cancelled');

    expect(requests.map(request => request.flowStage)).toEqual(['order_cancelled']);
    expect(feedbackService.getMyFeedbackStatus).toHaveBeenCalledWith('checkout_completed');
    expect(feedbackService.getMyFeedbackStatus).toHaveBeenCalledWith('order_cancelled');
  });

  it('allows the same authenticated flow to be prompted again after Skip on its next completion', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 42 }));
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'cart_item_removed');
    service.dismissPrompt();
    service.requestPrompt('chatbot', 'cart_item_removed');

    expect(requests.map(request => request.sourceChannel)).toEqual(['website', 'chatbot']);
    expect(requests.length).toBe(2);
  });

  it('checks feedback status for logged-in seller accounts too', () => {
    localStorage.setItem('sellerLoggedIn', '99');
    feedbackService.getMyFeedbackStatus.and.returnValue(of({
      success: true,
      data: { user_id: 99, flow_stage: 'seller_dashboard', has_submitted: true }
    }));
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'seller_dashboard');

    expect(feedbackService.getMyFeedbackStatus).toHaveBeenCalledWith('seller_dashboard');
    expect(requests.length).toBe(0);
  });

  it('ignores the legacy global marker so one old submission does not block every new flow', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 42 }));
    localStorage.setItem('feedback_submitted_user_42', 'true');
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'checkout_completed');

    expect(requests.length).toBe(1);
  });
});
