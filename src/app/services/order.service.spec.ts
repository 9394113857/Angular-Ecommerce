import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { OrderService } from './order.service';

describe('OrderService', () => {
  let service: OrderService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [OrderService]
    });

    service = TestBed.inject(OrderService);
    httpMock = TestBed.inject(HttpTestingController);
    spyOn(localStorage, 'getItem').and.returnValue('test-session-token');
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('uses the shared token key for authenticated order requests', () => {
    service.getMyOrders().subscribe();

    const request = httpMock.expectOne(
      'https://backend-cart-order-service-q6qh.onrender.com/api/orders?page=1&size=10'
    );

    expect(localStorage.getItem).toHaveBeenCalledWith('token');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-session-token');
    request.flush({ orders: [] });
  });
});
