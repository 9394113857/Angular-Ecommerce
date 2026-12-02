import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Order } from 'src/data.type';

@Injectable({
  providedIn: 'root'
})
export class OrderService {

  // =====================================
  // 🌱 LOCAL BACKEND (COMMENTED)
  // =====================================
  // private readonly LOCAL_BASE_URL =
  //   'http://127.0.0.1:5003/api/orders';

  // =====================================
  // 🚀 RENDER BACKEND (ACTIVE)
  // =====================================
  private readonly RENDER_BASE_URL =
    'https://backend-cart-order-service-q6qh.onrender.com/api/orders';

  private readonly baseUrl = this.RENDER_BASE_URL;

  constructor(private http: HttpClient) {}

  // ==========================
  // 🔐 AUTH HEADERS
  // ==========================
  private headers(): HttpHeaders {
    const token = localStorage.getItem('token');

    return new HttpHeaders({
      Authorization: `Bearer ${token}`
    });
  }

  // ==========================
  // 📦 GET ALL MY ORDERS
  // PAGINATION + FILTER READY ✅
  // ==========================
  getMyOrders(
    page: number = 1,
    size: number = 10,
    status: string = '',
    orderId: string = ''
  ): Observable<any> {

    let url =
      `${this.baseUrl}?page=${page}&size=${size}`;

    if (status) {
      url += `&status=${status}`;
    }

    if (orderId) {
      url += `&order_id=${orderId}`;
    }

    return this.http.get<any>(
      url,
      {
        headers: this.headers()
      }
    );
  }

  // ==========================
  // 🔍 GET ORDER DETAILS
  // ==========================
  getOrderDetails(orderId: number): Observable<any> {
    return this.http.get<any>(
      `${this.baseUrl}/${orderId}`,
      {
        headers: this.headers()
      }
    );
  }

  // ==========================
  // ❌ CANCEL ORDER
  // ==========================
  cancelOrder(orderId: number): Observable<any> {
    return this.http.patch(
      `${this.baseUrl}/${orderId}/cancel`,
      {},
      {
        headers: this.headers()
      }
    );
  }

  // ==========================
  // 📄 EXPORT ORDERS CSV
  // ==========================
  exportOrdersCsv(): Observable<Blob> {
    return this.http.get(
      `${this.baseUrl}/export/csv`,
      {
        headers: this.headers(),
        responseType: 'blob'
      }
    );
  }

}