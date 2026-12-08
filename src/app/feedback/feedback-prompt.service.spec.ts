import { FeedbackPromptService } from './feedback-prompt.service';

describe('FeedbackPromptService', () => {
  beforeEach(() => sessionStorage.removeItem('feedback_prompted_stages'));

  it('requests an optional prompt for a completed flow stage', () => {
    const service = new FeedbackPromptService();
    let received: any;
    service.prompt$.subscribe(request => received = request);

    service.requestPrompt('website', 'login_success');

    expect(received).toEqual({
      sourceChannel: 'website',
      flowStage: 'login_success'
    });
  });

  it('asks only once for the same action stage during a browser session', () => {
    const service = new FeedbackPromptService();
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'cart_item_removed');
    service.requestPrompt('website', 'cart_item_removed');

    expect(requests.length).toBe(1);
  });

  it('keeps different action stages independently eligible', () => {
    const service = new FeedbackPromptService();
    const requests: any[] = [];
    service.prompt$.subscribe(request => requests.push(request));

    service.requestPrompt('website', 'login_success');
    service.requestPrompt('website', 'checkout_completed');

    expect(requests.length).toBe(2);
  });
});
