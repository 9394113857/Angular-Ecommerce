import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { EventEmitter } from '@angular/core';
import { of, throwError } from 'rxjs';

import { CartComponent } from './cart.component';
import { CartServiceService } from '../services/cart-service.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { ProductService } from '../services/product.service';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';
import { CartItem } from 'src/data.type';

describe('CartComponent', () => {
  let component: CartComponent;
  let fixture: ComponentFixture<CartComponent>;
  let cartService: jasmine.SpyObj<CartServiceService>;
  let cartChanged: EventEmitter<number>;
  let router: jasmine.SpyObj<Router>;
  let productService: jasmine.SpyObj<ProductService>;
  let item: CartItem;

  beforeEach(() => {
    item = {
      cart_item_id: 12,
      product_id: 7,
      variant_id: 9,
      name: 'Test product',
      color: 'Black',
      price: 125,
      quantity: 2
    };
    cartChanged = new EventEmitter<number>();
    cartService = jasmine.createSpyObj<CartServiceService>(
      'CartServiceService',
      ['getCart', 'updateCartItem', 'removeCartItem', 'checkout'],
      { cartChanged }
    );
    cartService.getCart.and.returnValue(of([item]));
    cartService.updateCartItem.and.returnValue(of({ item: { ...item, quantity: 3 } }));
    cartService.removeCartItem.and.returnValue(of({ message: 'Cart item removed' }));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    productService = jasmine.createSpyObj<ProductService>('ProductService', ['getSingleProduct']);
    productService.getSingleProduct.and.returnValue(of({ id: 7, name: 'Test product', price: 125, variants: [{ variant_id: 9, color: 'Black', stock: 10 }] }));

    TestBed.configureTestingModule({
      declarations: [CartComponent],
      providers: [
        { provide: CartServiceService, useValue: cartService },
        { provide: Router, useValue: router },
        { provide: ProductService, useValue: productService },
        { provide: FeedbackPromptService, useValue: jasmine.createSpyObj('FeedbackPromptService', ['requestPrompt']) },
        { provide: Title, useValue: jasmine.createSpyObj('Title', ['setTitle']) },
        { provide: EventTrackingService, useValue: jasmine.createSpyObj('EventTrackingService', ['trackEvent']) }
      ]
    });
    TestBed.overrideComponent(CartComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(CartComponent);
    component = fixture.componentInstance;
    spyOn(localStorage, 'getItem').and.returnValue(JSON.stringify({ id: 123 }));
    fixture.detectChanges();
  });

  it('loads the authenticated cart and calculates totals', () => {
    expect(cartService.getCart).toHaveBeenCalled();
    expect(component.subtotal).toBe(250);
    expect(component.total).toBe(250);
  });

  it('updates quantity and totals only after the API confirms', () => {
    cartService.getCart.and.returnValue(of([{ ...item, quantity: 3 }]));
    component.changeQuantity(item, 1);

    expect(cartService.updateCartItem).toHaveBeenCalledWith(12, 3);
    expect(component.cartItems[0].quantity).toBe(3);
    expect(component.subtotal).toBe(375);
    expect(component.total).toBe(375);
  });

  it('removes an item only after confirmation and API success', () => {
    spyOn(window, 'confirm').and.returnValue(true);

    cartService.getCart.and.returnValue(of([]));
    component.removeItem(item);

    expect(cartService.removeCartItem).toHaveBeenCalledWith(12);
    expect(component.cartItems.length).toBe(0);
    expect(component.subtotal).toBe(0);
    expect(component.total).toBe(0);
  });

  it('keeps the cart unchanged and shows the API error when quantity update fails', () => {
    cartService.updateCartItem.and.returnValue(
      throwError(() => ({ error: { error: 'Quantity exceeds stock' } }))
    );

    component.changeQuantity(item, 1);

    expect(item.quantity).toBe(2);
    expect(component.cartError).toBe('Quantity exceeds stock');
  });

  it('does not load the cart for a guest', () => {
    (localStorage.getItem as jasmine.Spy).and.returnValue(null);
    const guestFixture = TestBed.createComponent(CartComponent);
    guestFixture.detectChanges();

    expect(cartService.getCart).toHaveBeenCalledTimes(1);
    expect(guestFixture.componentInstance.isUserLoggedIn).toBeFalse();
  });
});
