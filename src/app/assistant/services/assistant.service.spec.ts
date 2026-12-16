import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { AssistantService } from './assistant.service';
import { ASSISTANT_GUEST_TOKEN_STORAGE_KEY } from './guest-chat-token';

describe('AssistantService', () => {
  let service: AssistantService;
  let httpMock: HttpTestingController;
  const chatUrl = 'https://assistant-service-g24j.onrender.com/api/v1/assistant/chat';

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [AssistantService]
    });

    service = TestBed.inject(AssistantService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('sends the shared login token with authenticated welcome requests', () => {
    localStorage.setItem('token', 'test-session-token');
    service.getWelcome().subscribe();

    const request = httpMock.expectOne(
      'https://assistant-service-g24j.onrender.com/api/v1/assistant/welcome'
    );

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

  it('creates and persists a cryptographically generated guest token with each guest chat request', () => {
    service.sendMessage('Hello').subscribe();

    const first = httpMock.expectOne(chatUrl);
    const token = first.request.body.guest_token as string;

    expect(first.request.method).toBe('POST');
    expect(first.request.body.message).toBe('Hello');
    expect(token).toMatch(/^[A-Za-z0-9_-]{32,128}$/);
    expect(localStorage.getItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY)).toBe(token);
    expect(first.request.headers.has('Authorization')).toBeFalse();
    first.flush({ response: 'Hello guest', guest_token: token });

    service.sendMessage('Continue our conversation').subscribe();
    const second = httpMock.expectOne(chatUrl);
    expect(second.request.body.guest_token).toBe(token);
    second.flush({ response: 'Welcome back', guest_token: token });
  });

  it('captures a valid guest token returned by Assistant-Service', () => {
    service.sendMessage('Hello').subscribe();
    const request = httpMock.expectOne(chatUrl);
    const issuedToken = 'A'.repeat(48);

    request.flush({ response: 'Hello', guest_token: issuedToken });

    expect(localStorage.getItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY)).toBe(issuedToken);
  });

  it('does not send or retain a guest token for authenticated chat requests', () => {
    localStorage.setItem('token', 'test-session-token');
    localStorage.setItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY, 'B'.repeat(48));

    service.sendMessage('Show my orders').subscribe();
    const request = httpMock.expectOne(chatUrl);

    expect(request.request.body).toEqual({ message: 'Show my orders' });
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-session-token');
    request.flush({ response: 'Here are your orders.', guest_token: 'C'.repeat(48) });

    expect(localStorage.getItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY)).toBe('B'.repeat(48));
  });

  it('does not restore a guest token from a late response after login begins', () => {
    service.sendMessage('Hello guest').subscribe();
    const request = httpMock.expectOne(chatUrl);

    localStorage.removeItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY);
    localStorage.setItem('token', 'new-account-token');
    request.flush({ response: 'Hello', guest_token: 'D'.repeat(48) });

    expect(localStorage.getItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY)).toBeNull();
  });
});
