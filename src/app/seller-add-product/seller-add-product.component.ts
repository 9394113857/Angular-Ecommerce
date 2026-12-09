// =====================================================
// SELLER ADD PRODUCT COMPONENT
// =====================================================

import { Component } from '@angular/core';
import { ProductService } from '../services/product.service';
import { Router } from '@angular/router';
import { Title } from '@angular/platform-browser';

@Component({
  selector: 'app-seller-add-product',
  templateUrl: './seller-add-product.component.html',
  styleUrls: ['./seller-add-product.component.css']
})
export class SellerAddProductComponent {
  isLoading = false;
  imageUrl = '';

  constructor(
    private productService: ProductService,
    private router: Router,
    private titleService: Title
  ) {
    this.titleService.setTitle('E-Comm | Add Product');
  }

  onImageUrlChange(value: string): void {
    this.imageUrl = value || '';
  }

  onPreviewImageError(event: Event): void {
    const image = event.target as HTMLImageElement;
    if (image && !image.dataset['fallbackApplied']) {
      image.dataset['fallbackApplied'] = 'true';
      image.src = 'assets/product-placeholder.svg';
    }
  }

  submit(form: any): void {
    if (!form.name || !form.price) {
      alert('Name and price are required');
      return;
    }

    const payload = {
      name: form.name,
      price: Number(form.price),
      category: form.category || '',
      description: form.description || '',
      image: form.image || ''
    };

    this.isLoading = true;
    this.productService.addProduct(payload).subscribe({
      next: (res) => {
        this.router.navigate(['/seller-add-stock', res.id]);
      },
      error: (err) => {
        console.error('ADD PRODUCT ERROR:', err);
        alert('Failed to add product');
        this.isLoading = false;
      }
    });
  }
}
