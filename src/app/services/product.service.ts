// =====================================================
// PRODUCT SERVICE – ANGULAR STOREFRONT + SELLER APIs
// =====================================================

import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, map, of } from 'rxjs';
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
   * Search the canonical Product Service catalogue.
   * Matching is token-based and normalizes common English plurals so
   * searches such as "laptops" also match "Laptop" product names.
   */
  searchProducts(query: string): Observable<Product[]> {
    const queryTokens = this.normalizeSearchTokens(query);
    if (!queryTokens.length) {
      return of([]);
    }

    return this.getProductList().pipe(
      map(products => (products || []).filter(product => {
        const searchableTokens = new Set(this.normalizeSearchTokens([
          product.name,
          product.category,
          product.description
        ].filter(Boolean).join(' ')));

        // Every query word must match a product word. Prefix matching
        // also supports useful partial searches such as "lap" -> "laptop".
        return queryTokens.every(queryToken =>
          Array.from(searchableTokens).some(productToken =>
            productToken === queryToken || productToken.startsWith(queryToken)
          )
        );
      }))
    );
  }

  private normalizeSearchTokens(value: string): string[] {
    return (value || '')
      .replace(/&#x20;|&#32;|&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .map(token => {
        // Basic English plural normalization: categories such as
        // "phones" become "phone", while words ending in "ss" stay intact.
        if (token.length > 4 && token.endsWith('ies')) {
          return token.slice(0, -3) + 'y';
        }
        if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) {
          return token.slice(0, -1);
        }
        return token;
      });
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
