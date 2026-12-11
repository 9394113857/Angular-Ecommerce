import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FeedbackService } from './feedback.service';

describe('FeedbackService', () => {
  let service: FeedbackService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(FeedbackService);
    httpMock = TestBed.inject(HttpTestingController);
    localStorage.removeItem('session_id');
  });

  afterEach(() => httpMock.verify());

  it('posts feedback through the same-origin feedback API route', () => {
    const payload = {
      session_id: 'test-session',
      source_channel: 'website' as const,
      source_service: 'Angular-Ecommerce',
      flow_stage: 'cart',
      feedback_type: 'experience',
      category: 'general',
      rating: 5,
      sentiment: 'positive' as const,
      metadata: { page: '/cart', prompt_version: 1 }
    };

    service.submitFeedback(payload).subscribe();

    const request = httpMock.expectOne('/feedback-api/api/v1/feedback');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush({ success: true });
  });

  it('gets the authenticated customer feedback status', () => {
    service.getMyFeedbackStatus('checkout_completed').subscribe(response => {
      expect(response.data.has_submitted).toBeTrue();
      expect(response.data.flow_stage).toBe('checkout_completed');
    });

    const request = httpMock.expectOne(
      '/feedback-api/api/v1/feedback/status?flow_stage=checkout_completed'
    );
    expect(request.request.method).toBe('GET');
    request.flush({
      success: true,
      data: { user_id: 42, flow_stage: 'checkout_completed', has_submitted: true }
    });
  });

  it('reuses a browser session ID across feedback submissions', () => {
    const first = service.getSessionId();
    const second = service.getSessionId();

    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(localStorage.getItem('session_id')).toBe(first);
  });
});
