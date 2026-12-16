import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { timeout } from 'rxjs/operators';
import { Login, SignUp } from 'src/data.type';
import { ASSISTANT_GUEST_TOKEN_STORAGE_KEY } from '../assistant/services/guest-chat-token';

export type AuthRole = 'default' | 'user' | 'seller' | 'admin';

@Injectable({
  providedIn: 'root'
})
export class AuthenticationService {
  private readonly LOCAL_BASE_URL =
    'http://127.0.0.1:5001/api/v1/auth/angularUser';

  private readonly RENDER_BASE_URL =
    'https://backend-auth-service-ks6f.onrender.com/api/v1/auth/angularUser';

  private readonly AI_MODEL_LAB_BASE_URL =
    'https://assistant-service-g24j.onrender.com/api/v1/ml-lab';

  private readonly GKE_BASE_URL =
    'http://8.228.229.55/api/v1/auth/angularUser';

  // Keep the currently selected environment unchanged.
  private readonly baseUrl = this.RENDER_BASE_URL;

  private readonly authStorageKeys = [
    'token',
    'refresh_token',
    'sellerLoggedIn',
    'userLoggedIn',
    'adminLoggedIn',
    'user'
  ];

  authState$ = new BehaviorSubject<AuthRole>('default');

  private readonly handleStorageChange = (event: StorageEvent): void => {
    if (event.key === null || this.authStorageKeys.includes(event.key)) {
      this.syncAuthStateFromStorage();
    }
  };

  constructor(
    private http: HttpClient,
    private router: Router
  ) {
    this.syncAuthStateFromStorage();

    // The storage event synchronizes other tabs. Same-tab changes are
    // published through authState$ by the methods in this service.
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', this.handleStorageChange);
    }
  }

  private syncAuthStateFromStorage(): void {
    const token = localStorage.getItem('token');
    const admin = localStorage.getItem('adminLoggedIn');
    const seller = localStorage.getItem('sellerLoggedIn');
    const user = localStorage.getItem('userLoggedIn');

    if (!token || (!admin && !seller && !user)) {
      this.authState$.next('default');
    } else if (admin) {
      this.authState$.next('admin');
    } else if (seller) {
      this.authState$.next('seller');
    } else {
      this.authState$.next('user');
    }
  }

  storeAuthSession(response: any): void {
    if (!response?.access_token) {
      throw new Error('Authentication response did not contain an access token.');
    }

    // A guest conversation must never be carried into an authenticated account.
    localStorage.removeItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY);
    localStorage.setItem('token', response.access_token);

    if (response.refresh_token) {
      localStorage.setItem('refresh_token', response.refresh_token);
    } else {
      localStorage.removeItem('refresh_token');
    }

    const role: 'user' | 'seller' | 'admin' =
      response.role === 'admin'
        ? 'admin'
        : response.role === 'seller'
          ? 'seller'
          : 'user';

    // Keep role markers mutually exclusive so a previous account type
    // cannot accidentally survive a subsequent login in the same browser.
    localStorage.removeItem('adminLoggedIn');
    localStorage.removeItem('sellerLoggedIn');
    localStorage.removeItem('userLoggedIn');

    if (role === 'admin') {
      localStorage.setItem('adminLoggedIn', String(response.userId ?? true));
    } else if (role === 'seller') {
      localStorage.setItem('sellerLoggedIn', String(response.userId));
    } else {
      localStorage.setItem(
        'userLoggedIn',
        JSON.stringify({ id: response.userId })
      );
    }

    this.authState$.next(role);
  }

  clearAuthSession(): void {
    // The next guest session receives a fresh opaque identity after logout.
    localStorage.removeItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY);
    this.authStorageKeys.forEach((key) => localStorage.removeItem(key));
    this.authState$.next('default');
  }

  notAllowedAuth(): void {
    this.syncAuthStateFromStorage();

    if (this.authState$.value !== 'default') {
      this.router.navigate(['/']);
    }
  }

  userSignup(data: SignUp) {
    return this.http.post(`${this.baseUrl}/register`, {
      email: data.email,
      password: data.password,
      role: data.role_type
    });
  }

  loginUser(data: Login) {
    return this.http.post<any>(`${this.baseUrl}/login`, data);
  }

  setAuthState(role: Exclude<AuthRole, 'default'>): void {
    this.authState$.next(role);
  }

  logout(redirectToLogin = true, cleanupAiWorkspace = true): void {
    const accessToken = localStorage.getItem('token');
    const refreshToken = localStorage.getItem('refresh_token');
    const isCustomer = !!localStorage.getItem('userLoggedIn');

    const revokeAuthSession = (): void => {
      const finishLogout = (): void => {
        this.clearAuthSession();
        if (redirectToLogin) this.router.navigate(['/login']);
      };

      if (!accessToken) {
        finishLogout();
        return;
      }

      this.http.post(
        this.baseUrl.replace('/angularUser', '') + '/logout',
        { refresh_token: refreshToken },
        { headers: { Authorization: 'Bearer ' + accessToken } }
      ).subscribe({ next: finishLogout, error: finishLogout });
    };

    // Remove temporary AI Lab data before revoking the access token.
    // If the ML service is unavailable, logout still proceeds and the
    // backend session expiry is the fallback cleanup mechanism.
    if (accessToken && isCustomer && cleanupAiWorkspace) {
      this.http.delete(this.AI_MODEL_LAB_BASE_URL + '/session/current').pipe(timeout(5000)).subscribe({
        next: revokeAuthSession,
        error: revokeAuthSession
      });
      return;
    }

    revokeAuthSession();
  }

  refreshToken() {
    const refreshToken = localStorage.getItem('refresh_token');

    return this.http.post<any>(
      `${this.baseUrl.replace('/angularUser', '')}/refresh`,
      {},
      {
        headers: {
          Authorization: `Bearer ${refreshToken}`
        }
      }
    );
  }
}
