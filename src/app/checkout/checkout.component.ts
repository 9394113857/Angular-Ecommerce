import { Component, OnInit, ViewChild } from '@angular/core';
import { NgForm } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { CartServiceService } from '../services/cart-service.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { CartItem, CheckoutPayload } from 'src/data.type';

@Component({
  selector: 'app-checkout',
  templateUrl: './checkout.component.html',
  styleUrls: ['./checkout.component.css']
})
export class CheckoutComponent implements OnInit {
  @ViewChild('checkoutForm') checkoutForm!: NgForm;

  contact!: number;
  address!: string;
  cartItems: CartItem[] = [];
  totalPrice = 0;
  isLoading = false;

  private checkoutRequestId: string | null = null;
  private checkoutFingerprint = '';

  constructor(
    private cartService: CartServiceService,
    private router: Router,
    private titleService: Title,
    private eventTracking: EventTrackingService
  ) {}

  ngOnInit(): void {
    this.titleService.setTitle('E-Comm | Checkout');
    this.loadCart();
  }

  loadCart(): void {
    this.isLoading = true;
    this.cartService.getCart().subscribe({
      next: (items) => {
        this.cartItems = items || [];
        this.totalPrice = this.cartItems.reduce(
          (sum, item) => sum + item.price * item.quantity,
          0
        );
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
      }
    });
  }

  private getCheckoutRequestId(): string {
    const cartSnapshot = this.cartItems
      .map((item) => [
        item.cart_item_id,
        item.product_id,
        item.variant_id,
        item.quantity,
        item.price
      ])
      .sort((left, right) => Number(left[0] || 0) - Number(right[0] || 0));
    const fingerprint = JSON.stringify({
      contact: this.contact,
      address: this.address.trim(),
      cart: cartSnapshot
    });

    if (!this.checkoutRequestId || fingerprint !== this.checkoutFingerprint) {
      this.checkoutRequestId = this.createRequestId();
      this.checkoutFingerprint = fingerprint;
    }

    return this.checkoutRequestId;
  }

  private createRequestId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }

    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
      const random = Math.floor(Math.random() * 16);
      const value = character === 'x' ? random : (random & 0x3) | 0x8;
      return value.toString(16);
    });
  }

  placeOrder(): void {
    if (this.checkoutForm.invalid || this.cartItems.length === 0 || this.isLoading) {
      return;
    }

    const payload: CheckoutPayload = {
      contact: this.contact,
      address: this.address.trim(),
      checkout_request_id: this.getCheckoutRequestId()
    };

    this.isLoading = true;
    this.cartService.checkout(payload).subscribe({
      next: () => {
        this.cartItems.forEach((item) => {
          this.eventTracking.trackEvent({
            event_type: 'checkout_completed',
            object_id: item.product_id,
            event_metadata: {
              quantity: item.quantity,
              price: item.price,
              total_order_value: this.totalPrice
            }
          });
        });

        this.checkoutRequestId = null;
        this.checkoutFingerprint = '';
        this.cartService.cartChanged.emit(0);
        this.router.navigate(['/orders']);
      },
      error: () => {
        alert('Checkout failed. Please review your cart and try again.');
        this.isLoading = false;
      }
    });
  }
}
