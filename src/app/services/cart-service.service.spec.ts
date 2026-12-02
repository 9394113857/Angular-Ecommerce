import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { CartServiceService } from './cart-service.service';

describe('CartServiceService', () => {
  let service: CartServiceService;
  let httpMock: HttpTestingController;
  const baseUrl = 'https://backend-cart-order-service-q6qh.onrender.com/api';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [CartServiceService]
    });
    service = TestBed.inject(CartServiceService);
    httpMock = TestBed.inject(HttpTestingController);
    spyOn(localStorage, 'getItem').and.returnValue('test-session-token');
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('sends authenticated PATCH requests for quantity updates', () => {
    service.updateCartItem(12, 4).subscribe();

    const request = httpMock.expectOne(`${baseUrl}/cart/12`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ quantity: 4 });
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-session-token');
    request.flush({ message: 'Cart quantity updated' });
  });

  it('sends authenticated DELETE requests to remove cart items', () => {
    service.removeCartItem(12).subscribe();

    const request = httpMock.expectOne(`${baseUrl}/cart/12`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-session-token');
    request.flush({ message: 'Cart item removed' });
  });
});
