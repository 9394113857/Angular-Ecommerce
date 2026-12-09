import { of } from 'rxjs';
import { FeedbackPromptService } from './feedback-prompt.service';
import { FeedbackService } from './feedback.service';

describe('FeedbackPromptService', () => {
  let feedbackService: jasmine.SpyObj<FeedbackService>;

  beforeEach(() => {
    ['guest', '42', '99'].forEach(id => sessionStorage.removeItem(`feedback_prompted_stages_${id}`));
    sessionStorage.removeItem('feedback_prompted_stages');
    localStorage.removeItem('userLoggedIn');
    localStorage.removeItem('sellerLoggedIn');
    Object.keys(localStorage).filter(key => key.startsWith('feedback_submitted_user_'))
      .forEach(key => localStorage.removeItem(key));
    feedbackService = jasmine.createSpyObj<FeedbackService>(
      'FeedbackService', ['getMyFeedbackStatus']
    );
    feedbackService.getMyFeedbackStatus.and.returnValue(of({
      success: true,
      data: { user_id: 42, has_submitted: false }
    }));
  });

  it('requests an optional prompt for a completed guest flow stage', () => {
    const service = new FeedbackPromptService(feedbackService);
    let received: any;
    service.prompt$.subscribe(request => received = request);

    service.requestPrompt('website', 'login_success');

    expect(received).toEqual({
      sourceChannel: 'website',
      flowStage: 'login_success'
    });
  });

  it('does not ask again in any flow after a logged-in customer submits feedback', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 42 }));
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'cart_item_removed');
    expect(requests.length).toBe(1);
    service.markSubmitted();
    service.requestPrompt('chatbot', 'checkout_completed');
    service.requestPrompt('website', 'order_cancelled');

    expect(requests.length).toBe(1);
    expect(localStorage.getItem('feedback_submitted_user_42')).toBe('true');
  });

  it('checks the backend and suppresses prompts for customers who already submitted', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 42 }));
    feedbackService.getMyFeedbackStatus.and.returnValue(of({
      success: true,
      data: { user_id: 42, has_submitted: true }
    }));
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'checkout_completed');

    expect(feedbackService.getMyFeedbackStatus).toHaveBeenCalled();
    expect(requests.length).toBe(0);
    expect(service.submitted$.value).toBeTrue();
  });

  it('checks feedback status for logged-in seller accounts too', () => {
    localStorage.setItem('sellerLoggedIn', '99');
    feedbackService.getMyFeedbackStatus.and.returnValue(of({
      success: true,
      data: { user_id: 99, has_submitted: true }
    }));
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'seller_dashboard');

    expect(feedbackService.getMyFeedbackStatus).toHaveBeenCalled();
    expect(requests.length).toBe(0);
  });

  it('allows different stages before feedback has been submitted', () => {
    const service = new FeedbackPromptService(feedbackService);
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'login_success');
    service.requestPrompt('website', 'checkout_completed');

    expect(requests.length).toBe(2);
  });
});
