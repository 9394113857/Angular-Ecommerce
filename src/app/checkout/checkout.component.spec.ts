import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { EventEmitter } from '@angular/core';
import { NgForm } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';

import { CheckoutComponent } from './checkout.component';
import { CartServiceService } from '../services/cart-service.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';
import { CartItem } from 'src/data.type';

describe('CheckoutComponent', () => {
  let component: CheckoutComponent;
  let fixture: ComponentFixture<CheckoutComponent>;
  let cartService: jasmine.SpyObj<CartServiceService>;
  let cartChanged: EventEmitter<number>;
  let router: jasmine.SpyObj<Router>;
  const item: CartItem = {
    cart_item_id: 22,
    product_id: 7,
    variant_id: 9,
    name: 'Test product',
    color: 'Black',
    price: 125,
    quantity: 2
  };

  beforeEach(() => {
    cartChanged = new EventEmitter<number>();
    cartService = jasmine.createSpyObj<CartServiceService>(
      'CartServiceService',
      ['getCart', 'checkout', 'addToCart', 'updateCartItem', 'removeCartItem'],
      { cartChanged }
    );
    cartService.getCart.and.returnValue(of([{ ...item }]));
    cartService.checkout.and.returnValue(throwError(() => new Error('temporary failure')));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);

    TestBed.configureTestingModule({
      declarations: [CheckoutComponent],
      providers: [
        { provide: CartServiceService, useValue: cartService },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } },
        { provide: Router, useValue: router },
        { provide: Title, useValue: jasmine.createSpyObj('Title', ['setTitle']) },
        { provide: EventTrackingService, useValue: jasmine.createSpyObj('EventTrackingService', ['trackEvent']) },
        { provide: FeedbackPromptService, useValue: jasmine.createSpyObj('FeedbackPromptService', ['requestPrompt']) }
      ]
    });
    TestBed.overrideComponent(CheckoutComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(CheckoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    sessionStorage.removeItem('assistant_recent_order_created');
    component.checkoutForm = { invalid: false } as NgForm;
    component.contact = '9876543210';
    component.address = '12 Test Street, Hyderabad';
    spyOn(window, 'alert');
  });

  it('loads the cart before checkout', () => {
    expect(cartService.getCart).toHaveBeenCalled();
    expect(component.totalPrice).toBe(250);
  });

  it('sends a UUID checkout_request_id and reuses it for a safe retry', () => {
    component.placeOrder();
    const firstPayload = cartService.checkout.calls.argsFor(0)[0];

    expect(firstPayload.contact).toBe('9876543210');
    expect(firstPayload.address).toBe('12 Test Street, Hyderabad');
    expect(firstPayload.checkout_request_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );

    component.placeOrder();
    const retryPayload = cartService.checkout.calls.argsFor(1)[0];
    expect(retryPayload.checkout_request_id).toBe(firstPayload.checkout_request_id);
  });

  it('creates a new checkout request ID if the cart changes after a failed attempt', () => {
    component.placeOrder();
    const firstId = cartService.checkout.calls.argsFor(0)[0].checkout_request_id;

    component.cartItems[0].quantity = 3;
    component.placeOrder();
    const secondId = cartService.checkout.calls.argsFor(1)[0].checkout_request_id;

    expect(secondId).not.toBe(firstId);
  });

  it('navigates to My Orders and clears the cart badge only after checkout succeeds', () => {
    cartService.checkout.and.returnValue(of({
      order_id: 501,
      status: 'placed',
      total_price: 250
    }));

    component.placeOrder();

    expect(router.navigate).toHaveBeenCalledWith(['/orders'], { state: { createdOrderId: 501 } });
    expect(JSON.parse(sessionStorage.getItem('assistant_recent_order_created') || '{}').orderId).toBe(501);
  });

  it('does not submit when the cart is empty', () => {
    component.cartItems = [];
    component.placeOrder();

    expect(cartService.checkout).not.toHaveBeenCalled();
  });

  it('prevents duplicate checkout submissions while the first request is pending', () => {
    const pendingCheckout = new Subject<any>();
    cartService.checkout.and.returnValue(pendingCheckout);

    component.placeOrder();
    expect(component.isLoading).toBeTrue();

    component.placeOrder();

    expect(cartService.checkout).toHaveBeenCalledTimes(1);
    pendingCheckout.next({ order_id: 501, status: 'placed', total_price: 250 });
    pendingCheckout.complete();

    expect(router.navigate).toHaveBeenCalledWith(['/orders'], { state: { createdOrderId: 501 } });
  });

  it('does not navigate or report checkout completion when the request fails', () => {
    component.placeOrder();

    expect(router.navigate).not.toHaveBeenCalled();
    expect(component.loadError).toBe('Checkout failed. Please review selected items and try again.');
    expect(component.isLoading).toBeFalse();
  });
});
