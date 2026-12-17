import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ASSISTANT_GUEST_TOKEN_STORAGE_KEY } from './guest-chat-token';

export interface ChatProductVariant {
  variant_id: number | string;
  color: string;
  stock?: number | null;
}

export interface ChatProductCard {
  product_id: number | string;
  name: string;
  price: string | number;
  category?: string;
  variants: ChatProductVariant[];
}

export interface ChatResponse {
  response: string;
  intent?: string;
  confidence?: number;
  model_version?: string;
  products?: ChatProductCard[];
  related_products?: ChatProductCard[];
  guest_token?: string;
}

export interface WelcomeAction {
  label: string;
  message: string;
}

export interface WelcomeGroup {
  title: string;
  actions: WelcomeAction[];
}

export interface ChatWelcomeResponse {
  authenticated: boolean;
  session_expired: boolean;
  display_name: string | null;
  greeting: string;
  cart_status: 'not_checked' | 'not_applicable' | 'empty' | 'has_items' | 'unavailable';
  cart_item_count: number;
  cart_quantity: number;
  suggestions: WelcomeGroup[];
}

@Injectable({
  providedIn: 'root'
})
export class AssistantService {
  private readonly BASE_URL = environment.assistantApiBaseUrl;

  constructor(private http: HttpClient) {}

  private getStoredAuthToken(): string | null {
    const token = localStorage.getItem('token')?.trim();
    return token && token !== 'null' && token !== 'undefined' ? token : null;
  }

  private getAuthHeaders(): HttpHeaders {
    const token = this.getStoredAuthToken();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  private getOrCreateGuestToken(): string {
    const existing = localStorage.getItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY);
    if (existing && /^[A-Za-z0-9_-]{32,128}$/.test(existing)) {
      return existing;
    }

    // Use browser cryptographic randomness; never fall back to Math.random().
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY, token);
    return token;
  }

  getWelcome(): Observable<ChatWelcomeResponse> {
    return this.http.get<ChatWelcomeResponse>(
      `${this.BASE_URL}/welcome`,
      { headers: this.getAuthHeaders() }
    );
  }

  sendMessage(message: string): Observable<ChatResponse> {
    // Identity is derived by Assistant-Service from the verified JWT.
    // Never send a hard-coded or browser-derived user ID.
    const authToken = this.getStoredAuthToken();
    const guestToken = authToken ? null : this.getOrCreateGuestToken();
    const body: { message: string; guest_token?: string } = { message };
    if (guestToken) {
      body.guest_token = guestToken;
    }

    return this.http.post<ChatResponse>(
      `${this.BASE_URL}/chat`,
      body,
      { headers: authToken ? new HttpHeaders({ Authorization: `Bearer ${authToken}` }) : new HttpHeaders() }
    ).pipe(
      tap(response => {
        // Ignore late guest responses after an identity change or token rotation.
        if (
          guestToken &&
          !this.getStoredAuthToken() &&
          localStorage.getItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY) === guestToken &&
          response?.guest_token &&
          /^[A-Za-z0-9_-]{32,128}$/.test(response.guest_token)
        ) {
          localStorage.setItem(ASSISTANT_GUEST_TOKEN_STORAGE_KEY, response.guest_token);
        }
      })
    );
  }
}
