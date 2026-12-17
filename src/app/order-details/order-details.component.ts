import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { OrderService } from '../services/order.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

@Component({
  selector: 'app-order-details',
  templateUrl: './order-details.component.html',
  styleUrls: ['./order-details.component.css']
})
export class OrderDetailsComponent implements OnInit {
  order: any = null;
  isLoading = true;
  cancelStage = 0;
  errorMessage = '';

  constructor(private route: ActivatedRoute, private router: Router, private orderService: OrderService, private eventTracking: EventTrackingService, private feedbackPrompt: FeedbackPromptService) {}

  ngOnInit(): void {
    const orderId = Number(this.route.snapshot.paramMap.get('orderId'));
    if (!orderId) { this.router.navigate(['/orders']); return; }
    this.loadOrder(orderId);
  }

  loadOrder(orderId: number): void {
    this.isLoading = true;
    this.orderService.getOrderDetails(orderId).subscribe({
      next: data => {
        this.order = data; this.isLoading = false;
        if (this.isTrackableOrderStatus(data?.status)) {
          this.feedbackPrompt.requestPrompt('website', 'order_tracking_completed');
        }
        this.eventTracking.trackEvent({ event_type: 'order_details_view', object_id: orderId, event_metadata: { source: 'order_details_page' } });
      },
      error: () => { this.isLoading = false; this.router.navigate(['/orders']); }
    });
  }

  private isTrackableOrderStatus(status: unknown): boolean {
    const normalized = String(status || '').trim().toLowerCase().replace(/[\\s-]+/g, '_');
    return ['shipped', 'dispatched', 'out_for_delivery', 'delivered', 'in_transit', 'processing'].includes(normalized);
  }

  startCancel(): void { if (this.order?.status === 'placed') this.cancelStage = 1; }
  continueCancel(): void { if (this.cancelStage === 1) this.cancelStage = 2; }
  keepOrder(): void { this.cancelStage = 0; }

  confirmCancel(): void {
    if (!this.order || this.order.status !== 'placed' || this.cancelStage !== 2 || this.isLoading) return;
    this.isLoading = true;
    this.errorMessage = '';
    this.eventTracking.trackEvent({ event_type: 'order_cancel_attempt', object_id: this.order.order_id, event_metadata: { status_before: this.order.status } });
    this.orderService.cancelOrder(this.order.order_id).subscribe({
      next: () => {
        this.eventTracking.trackEvent({ event_type: 'order_cancelled', object_id: this.order.order_id, event_metadata: { order_id: this.order.order_id } });
        this.feedbackPrompt.requestPrompt('website', 'order_cancelled');
        this.router.navigate(['/orders']);
      },
      error: error => { this.errorMessage = error?.error?.error || 'Unable to cancel order. Please retry.'; this.isLoading = false; }
    });
  }

  goBack(): void { this.router.navigate(['/orders']); }
  goHome(): void { this.router.navigate(['/']); }
  goCart(): void { this.router.navigate(['/cart']); }
}
