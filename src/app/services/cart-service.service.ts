import { Injectable, EventEmitter } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface CartItemPayload {
  product_id: number;
  variant_id: number;
  name: string;
  color: string;
  price: number;
  quantity: number;
}

export interface CheckoutPayload {
  contact: number;
  address: string;
}

@Injectable({
  providedIn: 'root'
})
export class CartServiceService {

  cartChanged = new EventEmitter<number>();

  private readonly RENDER_BASE_URL =
    'https://backend-cart-order-service-q6qh.onrender.com/api';

  private readonly baseUrl = this.RENDER_BASE_URL;

  constructor(private http: HttpClient) {}

  private headers(): HttpHeaders {
    const token = localStorage.getItem('token');
    return new HttpHeaders({
      Authorization: `Bearer ${token}`
    });
  }

  addToCart(payload: CartItemPayload): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/cart/`,
      payload,
      { headers: this.headers() }
    );
  }

  getCart(): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.baseUrl}/cart/`,
      { headers: this.headers() }
    );
  }

  updateCartItem(cartItemId: number, quantity: number): Observable<any> {
    return this.http.patch(
      `${this.baseUrl}/cart/${cartItemId}`,
      { quantity },
      { headers: this.headers() }
    );
  }

  removeCartItem(cartItemId: number): Observable<any> {
    return this.http.delete(
      `${this.baseUrl}/cart/${cartItemId}`,
      { headers: this.headers() }
    );
  }

  checkout(payload: CheckoutPayload): Observable<any> {
    return this.http.post(
      `${this.baseUrl}/checkout/`,
      payload,
      { headers: this.headers() }
    );
  }
}
