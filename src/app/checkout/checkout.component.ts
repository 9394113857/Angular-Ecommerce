import { Component, OnInit, ViewChild } from '@angular/core';
import { NgForm } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { CartServiceService } from '../services/cart-service.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { CartItem, CheckoutPayload } from 'src/data.type';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

@Component({
  selector: 'app-checkout',
  templateUrl: './checkout.component.html',
  styleUrls: ['./checkout.component.css']
})
export class CheckoutComponent implements OnInit {
  @ViewChild('checkoutForm') checkoutForm!: NgForm;
  contact = '';
  address = '';
  paymentMethod: 'cash_on_delivery' | 'demo_upi' = 'cash_on_delivery';
  cartItems: CartItem[] = [];
  selectedCartItemIds: number[] = [];
  totalPrice = 0;
  isLoading = false;
  loadError = '';
  private checkoutRequestId: string | null = null;
  private checkoutFingerprint = '';

  constructor(
    private cartService: CartServiceService,
    private route: ActivatedRoute,
    private router: Router,
    private titleService: Title,
    private eventTracking: EventTrackingService,
    private feedbackPrompt: FeedbackPromptService
  ) {}

  ngOnInit(): void {
    this.titleService.setTitle('E-Comm | Checkout');
    const rawIds = this.route.snapshot.queryParamMap.get('cart_item_ids');
    if (rawIds) {
      this.selectedCartItemIds = rawIds.split(',').map(value => Number(value)).filter(value => Number.isInteger(value) && value > 0);
    }
    this.loadCart();
  }

  loadCart(): void {
    this.isLoading = true;
    this.cartService.getCart().subscribe({
      next: items => {
        const allItems = items || [];
        this.cartItems = this.selectedCartItemIds.length
          ? allItems.filter(item => this.selectedCartItemIds.indexOf(item.cart_item_id || 0) >= 0)
          : allItems;
        this.selectedCartItemIds = this.cartItems
          .map(item => item.cart_item_id)
          .filter((id): id is number => !!id);
        this.totalPrice = this.cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
        this.loadError = this.cartItems.length ? '' : 'No selected cart items were found. Return to your cart and select items to checkout.';
        this.isLoading = false;
      },
      error: () => {
        this.loadError = 'Your cart could not be loaded. Please return to the cart and try again.';
        this.isLoading = false;
      }
    });
  }

  private getCheckoutRequestId(): string {
    const cartSnapshot = this.cartItems.map(item => [
      item.cart_item_id, item.product_id, item.variant_id, item.quantity, item.price
    ]).sort((left, right) => Number(left[0] || 0) - Number(right[0] || 0));
    const fingerprint = JSON.stringify({
      contact: this.contact.trim(),
      address: this.address.trim(),
      paymentMethod: this.paymentMethod,
      selectedIds: this.selectedCartItemIds.slice().sort((a, b) => a - b),
      cart: cartSnapshot
    });
    if (!this.checkoutRequestId || fingerprint !== this.checkoutFingerprint) {
      this.checkoutRequestId = this.createRequestId();
      this.checkoutFingerprint = fingerprint;
    }
    return this.checkoutRequestId;
  }

  private createRequestId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
      const random = Math.floor(Math.random() * 16);
      const value = character === 'x' ? random : (random & 0x3) | 0x8;
      return value.toString(16);
    });
  }

  placeOrder(): void {
    if (this.checkoutForm.invalid || !this.cartItems.length || this.isLoading) return;
    const payload: CheckoutPayload = {
      contact: this.contact.trim(),
      address: this.address.trim(),
      checkout_request_id: this.getCheckoutRequestId(),
      selected_cart_item_ids: this.selectedCartItemIds,
      payment_method: this.paymentMethod
    };

    this.isLoading = true;
    this.cartService.checkout(payload).subscribe({
      next: response => {
        this.cartItems.forEach(item => this.eventTracking.trackEvent({
          event_type: 'checkout_completed',
          object_id: item.product_id,
          event_metadata: {
            quantity: item.quantity,
            price: item.price,
            total_order_value: this.totalPrice,
            payment_method: this.paymentMethod,
            order_id: response?.order_id
          }
        }));
        this.feedbackPrompt.requestPrompt('website', 'checkout_completed');
        this.checkoutRequestId = null;
        this.checkoutFingerprint = '';
        this.cartService.getCart().subscribe(items => this.cartService.cartChanged.emit(items.length));
        if (response?.order_id != null) {
          try {
            sessionStorage.setItem('assistant_recent_order_created', JSON.stringify({
              orderId: response.order_id,
              createdAt: Date.now()
            }));
          } catch { /* the Orders page still receives navigation state */ }
        }
        this.router.navigate(['/orders'], { state: { createdOrderId: response?.order_id } });
      },
      error: error => {
        this.loadError = error?.error?.error || 'Checkout failed. Please review selected items and try again.';
        this.isLoading = false;
      }
    });
  }

  backToCart(): void { this.router.navigate(['/cart']); }
}
