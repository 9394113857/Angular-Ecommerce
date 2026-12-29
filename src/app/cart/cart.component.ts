import { Component, OnDestroy, OnInit } from '@angular/core';
import { interval, Subscription } from 'rxjs';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { CartServiceService } from '../services/cart-service.service';
import { ProductService } from '../services/product.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { CartItem, Product } from 'src/data.type';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

@Component({
  selector: 'app-cart',
  templateUrl: './cart.component.html',
  styleUrls: ['./cart.component.css']
})
export class CartComponent implements OnInit, OnDestroy {
  cartItems: CartItem[] = [];
  selectedCartItemIds = new Set<number>();
  stockByVariant: { [key: string]: number } = {};
  stockLoadFailedByVariant: { [key: string]: boolean } = {};
  isLoading = true;
  isUserLoggedIn = false;
  updatingItemId: number | null = null;
  removingItemId: number | null = null;
  cartError = '';
  subtotal = 0;
  selectedSubtotal = 0;
  total = 0;
  showDiscountCalculator = false;
  discountType: 'percentage' | 'fixed' = 'percentage';
  discountInput = '';
  private cartSyncSubscription?: Subscription;

  get estimatedDiscount(): number {
    const entered = Math.max(0, Number(this.discountInput) || 0);
    const requested = this.discountType === 'percentage'
      ? this.subtotal * Math.min(entered, 100) / 100
      : entered;
    return Math.min(this.subtotal, requested);
  }

  get estimatedPayable(): number {
    return Math.max(0, this.subtotal - this.estimatedDiscount);
  }

  openDiscountCalculator(): void {
    this.showDiscountCalculator = true;
  }

  closeDiscountCalculator(): void {
    this.showDiscountCalculator = false;
    this.discountType = 'percentage';
    this.discountInput = '';
  }

  setDiscountType(value: string): void {
    this.discountType = value === 'fixed' ? 'fixed' : 'percentage';
  }

  setDiscountInput(value: string): void {
    this.discountInput = value;
  }

  constructor(
    private cartService: CartServiceService,
    private productService: ProductService,
    private router: Router,
    private titleService: Title,
    private eventTracking: EventTrackingService,
    private feedbackPrompt: FeedbackPromptService
  ) {}

  ngOnInit(): void {
    this.titleService.setTitle('E-Comm | Cart');
    this.isUserLoggedIn = !!localStorage.getItem('userLoggedIn');
    if (!this.isUserLoggedIn) { this.isLoading = false; return; }
    this.loadCart();
    // Keep an already-open website cart in sync with chatbot/backend mutations.
    this.cartSyncSubscription = interval(10000).subscribe(() => this.refreshCartFromBackend());
  }

  ngOnDestroy(): void {
    this.cartSyncSubscription?.unsubscribe();
  }

  private refreshCartFromBackend(): void {
    if (!this.isUserLoggedIn || this.isLoading || this.updatingItemId !== null || this.removingItemId !== null) return;
    this.cartService.getCart().subscribe({
      next: items => {
        const latest = (items || []).map(item => ({ ...item }));
        if (JSON.stringify(latest) === JSON.stringify(this.cartItems)) return;
        this.cartItems = latest;
        const validIds = new Set(latest.map(item => item.cart_item_id).filter((id): id is number => !!id));
        this.selectedCartItemIds = new Set([...this.selectedCartItemIds].filter(id => validIds.has(id)));
        this.calculateTotals();
        this.cartService.cartChanged.emit(this.cartItems.length);
      }
    });
  }

  loadCart(): void {
    this.isLoading = true;
    this.cartError = '';
    this.eventTracking.trackEvent({ event_type: 'cart_view' });
    this.cartService.getCart().subscribe({
      next: (items) => {
        this.cartItems = (items || []).map(item => ({ ...item }));
        this.selectedCartItemIds = new Set(
          this.cartItems.map(item => item.cart_item_id).filter((id): id is number => !!id)
        );
        this.calculateTotals();
        this.loadVariantStocks();
        this.cartService.cartChanged.emit(this.cartItems.length);
        this.isLoading = false;
      },
      error: () => {
        this.cartError = 'We could not load your cart. Please try again.';
        this.isLoading = false;
      }
    });
  }

  private loadVariantStocks(): void {
    this.stockByVariant = {};
    this.stockLoadFailedByVariant = {};
    const productIds = Array.from(new Set(this.cartItems.map(item => item.product_id)));
    productIds.forEach(productId => {
      this.productService.getSingleProduct(String(productId)).subscribe({
        next: (product: Product) => {
          (product.variants || []).forEach(variant => {
            this.stockByVariant[this.stockKey(productId, variant.variant_id)] = variant.stock;
          });
        },
        error: () => {
          this.cartItems
            .filter(item => item.product_id === productId)
            .forEach(item => {
              this.stockLoadFailedByVariant[this.stockKey(item.product_id, item.variant_id)] = true;
            });
        }
      });
    });
  }

  private stockKey(productId: number, variantId: number): string {
    return productId + ':' + variantId;
  }

  totalVariantQuantity(item: CartItem): number {
    return this.cartItems
      .filter(row => row.product_id === item.product_id && row.variant_id === item.variant_id)
      .reduce((sum, row) => sum + row.quantity, 0);
  }

  availableStock(item: CartItem): number | null {
    const stock = this.stockByVariant[this.stockKey(item.product_id, item.variant_id)];
    return stock === undefined ? null : Math.max(0, stock - this.totalVariantQuantity(item));
  }

  canIncrease(item: CartItem): boolean {
    const stock = this.stockByVariant[this.stockKey(item.product_id, item.variant_id)];
    return stock !== undefined && this.totalVariantQuantity(item) < stock;
  }

  isSelected(item: CartItem): boolean {
    return !!item.cart_item_id && this.selectedCartItemIds.has(item.cart_item_id);
  }

  toggleSelection(item: CartItem, checked: boolean): void {
    if (!item.cart_item_id) return;
    if (checked) this.selectedCartItemIds.add(item.cart_item_id);
    else this.selectedCartItemIds.delete(item.cart_item_id);
    this.calculateTotals();
  }

  toggleAll(checked: boolean): void {
    this.selectedCartItemIds.clear();
    if (checked) {
      this.cartItems.forEach(item => {
        if (item.cart_item_id) this.selectedCartItemIds.add(item.cart_item_id);
      });
    }
    this.calculateTotals();
  }

  get selectedCount(): number { return this.selectedCartItemIds.size; }

  changeQuantity(item: CartItem, delta: number): void {
    if (!item.cart_item_id || this.updatingItemId !== null || this.removingItemId !== null) return;
    const nextQuantity = item.quantity + delta;
    if (nextQuantity < 0) return;
    if (delta > 0 && !this.canIncrease(item)) {
      this.cartError = 'This colour has reached its available stock limit.';
      return;
    }
    if (nextQuantity === 0) {
      this.removeItem(item, false);
      return;
    }

    this.updatingItemId = item.cart_item_id;
    this.cartError = '';
    this.cartService.updateCartItem(item.cart_item_id, nextQuantity).subscribe({
      next: response => {
        this.updatingItemId = null;
        this.feedbackPrompt.requestPrompt('website', 'cart_quantity_updated');
        // Re-read the persisted cart so website and chatbot always display backend state.
        this.loadCart();
      },
      error: error => {
        this.updatingItemId = null;
        const message = error?.error?.error || 'Quantity could not be updated. Please try again.';
        // Reload persisted cart state without erasing the mutation failure shown to the shopper.
        this.loadCart();
        this.cartError = message;
      }
    });
  }

  removeItem(item: CartItem, askConfirmation = true): void {
    if (!item.cart_item_id || this.updatingItemId !== null || this.removingItemId !== null) return;
    if (askConfirmation && !window.confirm('Remove ' + item.name + ' (' + item.color + ') from your cart?')) return;

    this.removingItemId = item.cart_item_id;
    this.cartError = '';
    this.cartService.removeCartItem(item.cart_item_id).subscribe({
      next: () => {
        const removedId = item.cart_item_id as number;
        this.removingItemId = null;
        this.feedbackPrompt.requestPrompt('website', 'cart_item_removed');
        this.selectedCartItemIds.delete(removedId);
        // Re-read the persisted cart after deletion instead of trusting local state.
        this.loadCart();
      },
      error: error => {
        this.removingItemId = null;
        this.cartError = error?.error?.error || 'Item could not be removed. Please try again.';
      }
    });
  }

  calculateTotals(): void {
    this.subtotal = this.cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const selected = this.cartItems.filter(item => this.isSelected(item));
    this.selectedSubtotal = selected.reduce((sum, item) => sum + item.price * item.quantity, 0);
    this.total = this.subtotal;
  }

  goToCheckout(): void {
    const selectedIds = this.cartItems
      .filter(item => this.isSelected(item))
      .map(item => item.cart_item_id)
      .filter((id): id is number => !!id);
    if (!selectedIds.length || this.isLoading || this.updatingItemId !== null || this.removingItemId !== null) return;
    this.eventTracking.trackEvent({
      event_type: 'checkout_started',
      event_metadata: { cart_size: selectedIds.length, cart_value: this.selectedSubtotal }
    });
    this.router.navigate(['/checkout'], { queryParams: { cart_item_ids: selectedIds.join(',') } });
  }
}
