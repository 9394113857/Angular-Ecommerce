import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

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
  conversation_id?: string;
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
  private BASE_URL = 'https://assistant-service-g24j.onrender.com/api/v1/assistant';

  constructor(private http: HttpClient) {}

  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('token')?.trim();
    if (token && token !== 'null' && token !== 'undefined') {
      return new HttpHeaders({ Authorization: `Bearer ${token}` });
    }
    return new HttpHeaders();
  }

  getWelcome(): Observable<ChatWelcomeResponse> {
    return this.http.get<ChatWelcomeResponse>(
      `${this.BASE_URL}/welcome`,
      { headers: this.getAuthHeaders() }
    );
  }

  sendMessage(message: string, conversationId?: string): Observable<ChatResponse> {
    // Identity is derived by Assistant-Service from the verified JWT.
    // Never send a hard-coded or browser-derived user ID.
    return this.http.post<ChatResponse>(
      `${this.BASE_URL}/chat`,
      { message, ...(conversationId ? { conversation_id: conversationId } : {}) },
      { headers: this.getAuthHeaders() }
    );
  }
}
