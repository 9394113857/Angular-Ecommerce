import { Component, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { CartServiceService } from '../services/cart-service.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { CartItem } from 'src/data.type';

@Component({
  selector: 'app-cart',
  templateUrl: './cart.component.html',
  styleUrls: ['./cart.component.css']
})
export class CartComponent implements OnInit {
  cartItems: CartItem[] = [];
  isLoading = true;
  isUserLoggedIn = false;
  updatingItemId: number | null = null;
  removingItemId: number | null = null;
  cartError = '';

  subtotal = 0;
  deliveryCharge = 100;
  total = 0;

  constructor(
    private cartService: CartServiceService,
    private router: Router,
    private titleService: Title,
    private eventTracking: EventTrackingService
  ) {}

  ngOnInit(): void {
    this.titleService.setTitle('E-Comm | Cart');
    this.isUserLoggedIn = !!localStorage.getItem('userLoggedIn');

    if (!this.isUserLoggedIn) {
      this.isLoading = false;
      return;
    }

    this.loadCart();
  }

  loadCart(): void {
    this.isLoading = true;
    this.cartError = '';
    this.eventTracking.trackEvent({ event_type: 'cart_view' });

    this.cartService.getCart().subscribe({
      next: (items) => {
        this.cartItems = items || [];
        this.calculateTotals();
        this.cartService.cartChanged.emit(this.cartItems.length);
        this.isLoading = false;
      },
      error: () => {
        this.cartError = 'We could not load your cart. Please try again.';
        this.isLoading = false;
      }
    });
  }

  changeQuantity(item: CartItem, delta: number): void {
    if (!item.cart_item_id || this.updatingItemId !== null || this.removingItemId !== null) {
      return;
    }

    const nextQuantity = item.quantity + delta;
    if (nextQuantity < 1) {
      return;
    }

    this.updatingItemId = item.cart_item_id;
    this.cartError = '';
    this.cartService.updateCartItem(item.cart_item_id, nextQuantity).subscribe({
      next: (response) => {
        item.quantity = response?.item?.quantity ?? nextQuantity;
        this.updatingItemId = null;
        this.calculateTotals();
        this.cartService.cartChanged.emit(this.cartItems.length);
      },
      error: (error) => {
        this.updatingItemId = null;
        this.cartError = error?.error?.error || 'Quantity could not be updated. Please try again.';
      }
    });
  }

  removeItem(item: CartItem): void {
    if (!item.cart_item_id || this.updatingItemId !== null || this.removingItemId !== null) {
      return;
    }
    if (!window.confirm(`Remove ${item.name} from your cart?`)) {
      return;
    }

    this.removingItemId = item.cart_item_id;
    this.cartError = '';
    this.cartService.removeCartItem(item.cart_item_id).subscribe({
      next: () => {
        this.cartItems = this.cartItems.filter(
          (cartItem) => cartItem.cart_item_id !== item.cart_item_id
        );
        this.removingItemId = null;
        this.calculateTotals();
        this.cartService.cartChanged.emit(this.cartItems.length);
      },
      error: (error) => {
        this.removingItemId = null;
        this.cartError = error?.error?.error || 'Item could not be removed. Please try again.';
      }
    });
  }

  calculateTotals(): void {
    this.subtotal = this.cartItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
    this.total = this.subtotal + (this.cartItems.length ? this.deliveryCharge : 0);
  }

  goToCheckout(): void {
    if (!this.cartItems.length || this.isLoading ||
        this.updatingItemId !== null || this.removingItemId !== null) {
      return;
    }

    this.eventTracking.trackEvent({
      event_type: 'checkout_started',
      event_metadata: {
        cart_size: this.cartItems.length,
        cart_value: this.total
      }
    });
    this.router.navigate(['/checkout']);
  }
}
