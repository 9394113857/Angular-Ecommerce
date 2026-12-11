import { Component, OnInit } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { CartServiceService } from '../services/cart-service.service';
import { ProductService } from '../services/product.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { CartItem, Product, ProductVariant } from 'src/data.type';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

@Component({
  selector: 'app-product-details',
  templateUrl: './product-details.component.html',
  styleUrls: ['./product-details.component.css']
})
export class ProductDetailsComponent implements OnInit {
  product!: Product;
  isLoading = true;
  isSeller = false;
  selectedQuantities: { [variantId: number]: number } = {};
  cartQuantities: { [variantId: number]: number } = {};
  cartCount = 0;
  isAddingToCart = false;
  feedbackMessage = '';
  errorMessage = '';

  constructor(
    private route: ActivatedRoute,
    private productService: ProductService,
    private cartService: CartServiceService,
    private router: Router,
    private titleService: Title,
    private eventTracking: EventTrackingService,
    private location: Location,
    private feedbackPrompt: FeedbackPromptService
  ) {}

  ngOnInit(): void {
    this.isSeller = !!localStorage.getItem('sellerLoggedIn');
    const productId = Number(this.route.snapshot.paramMap.get('productId'));
    if (!productId) {
      this.isLoading = false;
      return;
    }

    this.productService.getSingleProduct(productId.toString()).subscribe({
      next: (data) => {
        this.product = data;
        this.titleService.setTitle(`E-Comm | ${data.name}`);
        (this.product.variants || []).forEach(variant => {
          this.selectedQuantities[variant.variant_id] = 0;
          this.cartQuantities[variant.variant_id] = 0;
        });
        this.eventTracking.trackEvent({ event_type: 'view_product', object_id: data.id });
        this.feedbackPrompt.requestPrompt('website', 'product_details_viewed');
        this.isLoading = false;
        if (localStorage.getItem('userLoggedIn')) {
          this.refreshCart();
        }
      },
      error: () => { this.isLoading = false; }
    });
  }

  onProductImageError(event: Event): void {
    const image = event.target as HTMLImageElement;
    if (image && !image.dataset['fallbackApplied']) {
      image.dataset['fallbackApplied'] = 'true';
      image.src = 'assets/product-placeholder.svg';
    }
  }

  refreshCart(): void {
    this.cartService.getCart().subscribe({
      next: (items: CartItem[]) => {
        this.cartCount = items.length;
        this.cartQuantities = {};
        items.filter(item => item.product_id === this.product.id).forEach(item => {
          this.cartQuantities[item.variant_id] =
            (this.cartQuantities[item.variant_id] || 0) + item.quantity;
        });
        this.cartService.cartChanged.emit(items.length);
      }
    });
  }

  availableStock(variant: ProductVariant): number {
    return Math.max(0, variant.stock - (this.cartQuantities[variant.variant_id] || 0));
  }

  selectedQuantity(variant: ProductVariant): number {
    return this.selectedQuantities[variant.variant_id] || 0;
  }

  remainingAfterSelection(variant: ProductVariant): number {
    return Math.max(0, this.availableStock(variant) - this.selectedQuantity(variant));
  }

  hasSelectedQuantity(): boolean {
    return (this.product?.variants || []).some(variant => this.selectedQuantity(variant) > 0);
  }

  increaseQty(variant: ProductVariant): void {
    if (this.isAddingToCart || this.selectedQuantity(variant) >= this.availableStock(variant)) return;
    this.selectedQuantities[variant.variant_id] = this.selectedQuantity(variant) + 1;
    this.errorMessage = '';
  }

  decreaseQty(variant: ProductVariant): void {
    if (this.isAddingToCart || this.selectedQuantity(variant) <= 0) return;
    this.selectedQuantities[variant.variant_id] = this.selectedQuantity(variant) - 1;
    this.errorMessage = '';
  }

  addSelectedToCart(): void {
    const selected = (this.product.variants || []).filter(v => this.selectedQuantity(v) > 0);
    if (!selected.length || this.isAddingToCart) return;
    if (!localStorage.getItem('userLoggedIn')) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.isAddingToCart = true;
    this.feedbackMessage = '';
    this.errorMessage = '';
    this.addVariantSequentially(selected, 0);
  }

  private addVariantSequentially(variants: ProductVariant[], index: number): void {
    if (index >= variants.length) {
      this.isAddingToCart = false;
      this.feedbackMessage = 'Selected colour quantities were added to your cart. Stock is rechecked at checkout.';
      this.feedbackPrompt.requestPrompt('website', 'product_added_to_cart');
      this.refreshCart();
      return;
    }

    const variant = variants[index];
    const quantity = this.selectedQuantity(variant);
    this.cartService.addToCart({
      product_id: this.product.id,
      variant_id: variant.variant_id,
      name: this.product.name,
      color: variant.color,
      price: this.product.price,
      quantity
    }).subscribe({
      next: () => {
        this.cartQuantities[variant.variant_id] =
          (this.cartQuantities[variant.variant_id] || 0) + quantity;
        this.selectedQuantities[variant.variant_id] = 0;
        this.eventTracking.trackEvent({
          event_type: 'add_to_cart',
          object_id: this.product.id,
          event_metadata: { variant_id: variant.variant_id, color: variant.color, quantity }
        });
        this.addVariantSequentially(variants, index + 1);
      },
      error: (error) => {
        this.isAddingToCart = false;
        this.errorMessage = error?.error?.error ||
          `Could not add ${variant.color}. Available stock may have changed; please review the quantity.`;
        this.refreshCart();
      }
    });
  }

  goToCart(): void { this.router.navigate(['/cart']); }
  goBack(): void { this.location.back(); }
  editProduct(): void { this.router.navigate([`/seller-update-product/${this.product.id}`]); }
}
