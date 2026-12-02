import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ChatResponse {
  response: string;
  intent?: string;
  confidence?: number;
  model_version?: string;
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
  private readonly BASE_URL =
    'https://assistant-service-g24j.onrender.com/api/v1/assistant';

  constructor(private http: HttpClient) {}

  getWelcome(): Observable<ChatWelcomeResponse> {
    // AuthInterceptor attaches the current "token" and handles refresh.
    return this.http.get<ChatWelcomeResponse>(`${this.BASE_URL}/welcome`);
  }

  sendMessage(message: string): Observable<ChatResponse> {
    // The backend derives the account identity only from the verified JWT.
    return this.http.post<ChatResponse>(`${this.BASE_URL}/chat`, { message });
  }
}
