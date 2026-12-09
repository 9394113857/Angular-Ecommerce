import { Component, OnInit, Input } from '@angular/core';
import { Router } from '@angular/router';
import { faEye, faEdit } from '@fortawesome/free-solid-svg-icons';
import { SharedService } from '../services/shared.service';
import { EventTrackingService } from '../services/event-tracking.service';

@Component({
  selector: 'app-product-card',
  templateUrl: './product-card.component.html',
  styleUrls: ['./product-card.component.css']
})
export class ProductCardComponent implements OnInit {
  @Input() productData: any;
  viewdet = faEye;
  faEditIcon = faEdit;
  isSellerLoggedIn = false;

  constructor(
    private route: Router,
    private sharedService: SharedService,
    private eventTracking: EventTrackingService
  ) {}

  ngOnInit(): void {
    this.sharedService.isSellerLoggedIn$.subscribe((val: boolean) => {
      this.isSellerLoggedIn = val;
    });

    if (this.productData?.id) {
      this.eventTracking.trackEvent({
        event_type: 'view_product',
        object_type: 'product',
        object_id: this.productData.id.toString()
      });
    }
  }

  onProductImageError(event: Event): void {
    const image = event.target as HTMLImageElement;
    if (image && !image.dataset['fallbackApplied']) {
      image.dataset['fallbackApplied'] = 'true';
      image.src = 'assets/product-placeholder.svg';
    }
  }

  redirectProductDetails(id: number | undefined): void {
    if (!id) {
      console.error('Product ID missing');
      return;
    }

    this.route.navigate(['/product/details', id]);
    this.eventTracking.trackEvent({
      event_type: 'product_clicked',
      object_type: 'product',
      object_id: id.toString()
    });
  }

  EditRedirect(id: number | undefined): void {
    if (!id) {
      console.error('Product ID missing');
      return;
    }

    this.route.navigate(['/seller-update-product', id]);
    this.eventTracking.trackEvent({
      event_type: 'seller_edit_product_click',
      object_type: 'product',
      object_id: id.toString()
    });
  }
}
