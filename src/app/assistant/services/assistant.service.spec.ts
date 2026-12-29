import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { AssistantService } from './assistant.service';

describe('AssistantService', () => {
  let service: AssistantService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [AssistantService]
    });

    service = TestBed.inject(AssistantService);
    httpMock = TestBed.inject(HttpTestingController);
    spyOn(localStorage, 'getItem').and.returnValue('test-session-token');
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('sends the shared login token with authenticated welcome requests', () => {
    service.getWelcome().subscribe();

    const request = httpMock.expectOne(
      'https://assistant-service-g24j.onrender.com/api/v1/assistant/welcome'
    );

    expect(localStorage.getItem).toHaveBeenCalledWith('token');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-session-token');
    request.flush({
      authenticated: true,
      session_expired: false,
      display_name: 'Test User',
      greeting: 'Welcome back',
      cart_status: 'empty',
      cart_item_count: 0,
      cart_quantity: 0,
      suggestions: []
    });
  });

  it('sends the guest ownership credential separately from the conversation UUID', () => {
    service.sendMessage('Hello', '123e4567-e89b-42d3-a456-426614174000', 'opaque-guest-token').subscribe();

    const request = httpMock.expectOne(
      'https://assistant-service-g24j.onrender.com/api/v1/assistant/chat'
    );
    expect(request.request.headers.get('X-Guest-Conversation-Token')).toBe('opaque-guest-token');
    expect(request.request.body.conversation_id).toBe('123e4567-e89b-42d3-a456-426614174000');
    request.flush({ response: 'Hello' });
  });

  it('loads authenticated conversation history with the access token', () => {
    service.getConversations().subscribe();

    const request = httpMock.expectOne((req) =>
      req.url === 'https://assistant-service-g24j.onrender.com/api/v1/assistant/conversations' &&
      req.params.get('limit') === '20'
    );
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-session-token');
    request.flush({ conversations: [], next_cursor: null, has_more: false });
  });

  it('requests a one-time guest conversation credential', () => {
    service.createGuestConversationOwner().subscribe();

    const request = httpMock.expectOne(
      'https://assistant-service-g24j.onrender.com/api/v1/assistant/guest-owner'
    );
    expect(request.request.method).toBe('POST');
    request.flush({ guest_token: 'opaque-guest-token', expires_at: '2027-01-28T00:00:00' });
  });

  it('sends the conversation UUID and shared login token with chat requests', () => {
    const conversationId = '123e4567-e89b-42d3-a456-426614174000';
    service.sendMessage('Show my orders', conversationId).subscribe();

    const request = httpMock.expectOne(
      'https://assistant-service-g24j.onrender.com/api/v1/assistant/chat'
    );

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      message: 'Show my orders',
      conversation_id: conversationId
    });
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-session-token');
    request.flush({ response: 'Here are your orders.', conversation_id: conversationId });
  });
});
