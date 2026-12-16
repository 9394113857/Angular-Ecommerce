import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';

import { AuthenticationService } from './authentication.service';
import { ASSISTANT_GUEST_TOKEN_STORAGE_KEY } from '../assistant/services/guest-chat-token';

describe('AuthenticationService', () => {
  let service: AuthenticationService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, RouterTestingModule]
    });
    service = TestBed.inject(AuthenticationService);
  });

  afterEach(() => localStorage.clear());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('clears the guest conversation identity when an account signs in', () => {
    localStorage.setItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY, 'G'.repeat(48));

    service.storeAuthSession({
      access_token: 'account-access-token',
      refresh_token: 'account-refresh-token',
      userId: 25,
      role: 'user'
    });

    expect(localStorage.getItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem('token')).toBe('account-access-token');
    expect(service.authState$.value).toBe('user');
  });

  it('clears the account and guest identity on logout', () => {
    localStorage.setItem('token', 'account-access-token');
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 25 }));
    localStorage.setItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY, 'H'.repeat(48));

    service.clearAuthSession();

    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('userLoggedIn')).toBeNull();
    expect(localStorage.getItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY)).toBeNull();
    expect(service.authState$.value).toBe('default');
  });
});
