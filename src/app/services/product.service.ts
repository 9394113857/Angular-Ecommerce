// =====================================================
// PRODUCT SERVICE – ANGULAR STOREFRONT + SELLER APIs
// =====================================================

import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { Product } from 'src/data.type';

@Injectable({
  providedIn: 'root'
})
export class ProductService {
  private readonly BASE_URL = 'https://backend-product-service-ncl2.onrender.com';
  private readonly ANGULAR_BASE_URL = `${this.BASE_URL}/api/angularProduct`;
  private readonly SELLER_BASE_URL = `${this.BASE_URL}/api/v1/products`;

  constructor(private http: HttpClient) {}

  getProductList(): Observable<Product[]> {
    return this.http.get<Product[]>(`${this.ANGULAR_BASE_URL}/get`);
  }

  getSingleProduct(id: string): Observable<Product> {
    return this.http.get<Product>(`${this.ANGULAR_BASE_URL}/get/${encodeURIComponent(id)}`);
  }

  /**
   * The Product Service currently exposes the public list endpoint, not a
   * dedicated search endpoint. Filter its canonical product response here
   * so search results and product details use the same product IDs/data.
   */
  searchProducts(query: string): Observable<Product[]> {
    const normalizedQuery = this.normalizeSearchText(query);
    if (!normalizedQuery) {
      return new Observable<Product[]>(subscriber => {
        subscriber.next([]);
        subscriber.complete();
      });
    }

    return this.getProductList().pipe(
      map(products => (products || []).filter(product => {
        const searchableText = this.normalizeSearchText([
          product.name,
          product.category,
          product.description
        ].filter(Boolean).join(' '));
        return searchableText.includes(normalizedQuery);
      }))
    );
  }

  private normalizeSearchText(value: string): string {
    return (value || '')
      .replace(/&#x20;|&#32;|&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase();
  }

  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('jwt_token');
    return new HttpHeaders({
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    });
  }

  addProduct(payload: any): Observable<any> {
    const fixedPayload = {
      name: payload.name,
      price: payload.price,
      description: payload.description,
      category: payload.category,
      image: payload.image || payload.image_url || ''
    };

    return this.http.post(
      `${this.SELLER_BASE_URL}/add`,
      fixedPayload,
      { headers: this.getAuthHeaders() }
    );
  }

  addVariant(productId: number, payload: any): Observable<any> {
    const fixedPayload = {
      color: payload.color,
      stock: payload.stock
    };

    return this.http.post(
      `${this.SELLER_BASE_URL}/${productId}/variants`,
      fixedPayload,
      { headers: this.getAuthHeaders() }
    );
  }
}
