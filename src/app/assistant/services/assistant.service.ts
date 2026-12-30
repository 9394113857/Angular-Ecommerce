import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ChatProductVariant { variant_id: number | string; color: string; stock?: number | null; }
export interface ChatProductCard { product_id: number | string; name: string; price: string | number; category?: string; variants: ChatProductVariant[]; }
export interface ChatResponse {
  response: string; intent?: string; confidence?: number; model_version?: string; detection_source?: string;
  products?: ChatProductCard[]; related_products?: ChatProductCard[]; conversation_id?: string;
  follow_up_suggestions?: Array<{ label: string; message: string }>;
}
export interface WelcomeAction { label: string; message: string; }
export interface WelcomeGroup { title: string; actions: WelcomeAction[]; }
export interface ChatWelcomeResponse {
  authenticated: boolean; session_expired: boolean; display_name: string | null; greeting: string;
  cart_status: 'not_checked' | 'not_applicable' | 'empty' | 'has_items' | 'unavailable';
  cart_item_count: number; cart_quantity: number; suggestions: WelcomeGroup[];
}
export interface ConversationSummary {
  conversation_id: string; title: string; created_at: string | null; updated_at: string | null;
  archived: boolean; message_count: number;
}
export interface ConversationMessage { id: number; role: 'user' | 'assistant'; message: string; created_at: string | null; }
export interface ConversationHistoryResponse {
  conversations: ConversationSummary[]; next_cursor: string | null; has_more: boolean;
}
export interface ConversationMessagesResponse {
  conversation_id: string; title: string; messages: ConversationMessage[];
  next_cursor: string | null; has_more: boolean;
}

@Injectable({ providedIn: 'root' })
export class AssistantService {
  private BASE_URL = 'https://assistant-service-g24j.onrender.com/api/v1/assistant';
  constructor(private http: HttpClient) {}

  private getAuthHeaders(guestToken?: string): HttpHeaders {
    let headers = new HttpHeaders();
    const token = localStorage.getItem('token')?.trim();
    if (token && token !== 'null' && token !== 'undefined') headers = headers.set('Authorization', 'Bearer ' + token);
    if (guestToken) headers = headers.set('X-Guest-Conversation-Token', guestToken);
    return headers;
  }

  getWelcome(): Observable<ChatWelcomeResponse> {
    return this.http.get<ChatWelcomeResponse>(this.BASE_URL + '/welcome', { headers: this.getAuthHeaders() });
  }

  createGuestConversationOwner(): Observable<{ guest_token: string; expires_at: string }> {
    return this.http.post<{ guest_token: string; expires_at: string }>(
      this.BASE_URL + '/guest-owner', {}, { headers: this.getAuthHeaders() }
    );
  }

  sendMessage(message: string, conversationId: string, guestToken?: string): Observable<ChatResponse> {
    return this.http.post<ChatResponse>(
      this.BASE_URL + '/chat', { message, conversation_id: conversationId },
      { headers: this.getAuthHeaders(guestToken) }
    );
  }

  getConversations(guestToken?: string, limit = 20, cursor?: string | null): Observable<ConversationHistoryResponse> {
    let params = new HttpParams().set('limit', String(limit));
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<ConversationHistoryResponse>(
      this.BASE_URL + '/conversations', { headers: this.getAuthHeaders(guestToken), params }
    );
  }

  getConversationMessages(conversationId: string, guestToken?: string, cursor?: string | null): Observable<ConversationMessagesResponse> {
    let params = new HttpParams().set('limit', '100');
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<ConversationMessagesResponse>(
      this.BASE_URL + '/conversations/' + encodeURIComponent(conversationId) + '/messages',
      { headers: this.getAuthHeaders(guestToken), params }
    );
  }

  renameConversation(conversationId: string, title: string, guestToken?: string): Observable<{ conversation_id: string; title: string }> {
    return this.http.patch<{ conversation_id: string; title: string }>(
      this.BASE_URL + '/conversations/' + encodeURIComponent(conversationId), { title },
      { headers: this.getAuthHeaders(guestToken) }
    );
  }

  archiveConversation(conversationId: string, guestToken?: string): Observable<{ conversation_id: string; archived: boolean }> {
    return this.http.post<{ conversation_id: string; archived: boolean }>(
      this.BASE_URL + '/conversations/' + encodeURIComponent(conversationId) + '/archive', {},
      { headers: this.getAuthHeaders(guestToken) }
    );
  }

  restoreConversation(conversationId: string, guestToken?: string): Observable<{ conversation_id: string; archived: boolean }> {
    return this.http.post<{ conversation_id: string; archived: boolean }>(
      this.BASE_URL + '/conversations/' + encodeURIComponent(conversationId) + '/restore', {},
      { headers: this.getAuthHeaders(guestToken) }
    );
  }

  deleteConversation(conversationId: string, guestToken?: string): Observable<{ conversation_id: string; deleted: boolean }> {
    return this.http.delete<{ conversation_id: string; deleted: boolean }>(
      this.BASE_URL + '/conversations/' + encodeURIComponent(conversationId),
      { headers: this.getAuthHeaders(guestToken) }
    );
  }
}
