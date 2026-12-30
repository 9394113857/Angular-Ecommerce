import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { OrderService } from '../services/order.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { Order } from 'src/data.type';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

@Component({
  selector: 'app-orders',
  templateUrl: './orders.component.html',
  styleUrls: ['./orders.component.css']
})
export class OrdersComponent implements OnInit {
  orders: Order[] = [];
  currentPage = 1;
  totalPages = 1;
  hasNext = false;
  hasPrev = false;
  isLoading = true;
  selectedStatus = '';
  searchOrderId = '';
  cancelStageByOrder: { [orderId: number]: number } = {};
  cancelLoadingId: number | null = null;
  pageError = '';
  highlightedOrderId: number | null = null;

  constructor(private orderService: OrderService, private router: Router, private eventTracking: EventTrackingService, private feedbackPrompt: FeedbackPromptService) {}

  ngOnInit(): void {
    const createdOrderId = Number(history.state?.createdOrderId);
    if (Number.isInteger(createdOrderId) && createdOrderId > 0) this.highlightOrder(createdOrderId);
    this.loadOrders();
    this.eventTracking.trackEvent({ event_type: 'orders_page_view' });
  }

  highlightOrder(orderId: number): void {
    this.highlightedOrderId = orderId;
    window.setTimeout(() => {
      if (this.highlightedOrderId === orderId) this.highlightedOrderId = null;
    }, 8000);
  }

  loadOrders(): void {
    this.isLoading = true;
    this.pageError = '';
    this.orderService.getMyOrders(this.currentPage, 10, this.selectedStatus, this.searchOrderId).subscribe({
      next: response => {
        this.orders = response.orders || [];
        this.currentPage = response.pagination?.page || 1;
        this.totalPages = response.pagination?.total_pages || 1;
        this.hasNext = response.pagination?.has_next || false;
        this.hasPrev = response.pagination?.has_prev || false;
        this.isLoading = false;
      },
      error: () => { this.pageError = 'Orders could not be loaded. Please retry.'; this.isLoading = false; }
    });
  }

  onStatusChange(): void { this.currentPage = 1; this.loadOrders(); }
  searchOrder(): void { this.currentPage = 1; this.loadOrders(); }
  nextPage(): void { if (this.hasNext) { this.currentPage++; this.loadOrders(); } }
  prevPage(): void { if (this.hasPrev) { this.currentPage--; this.loadOrders(); } }
  firstPage(): void { if (this.currentPage !== 1) { this.currentPage = 1; this.loadOrders(); } }
  lastPage(): void { if (this.currentPage !== this.totalPages) { this.currentPage = this.totalPages; this.loadOrders(); } }

  viewOrder(order: Order): void {
    this.router.navigate(['/orders', order.order_id], { state: { order } });
    this.eventTracking.trackEvent({ event_type: 'order_view', object_id: order.order_id, event_metadata: { order_id: order.order_id } });
  }

  startCancel(order: Order): void {
    if (order.status === 'placed' && this.cancelLoadingId === null) this.cancelStageByOrder[order.order_id] = 1;
  }
  continueCancel(order: Order): void {
    if (this.cancelStageByOrder[order.order_id] === 1) this.cancelStageByOrder[order.order_id] = 2;
  }
  keepOrder(order: Order): void { delete this.cancelStageByOrder[order.order_id]; }

  confirmCancel(order: Order): void {
    if (order.status !== 'placed' || this.cancelStageByOrder[order.order_id] !== 2 || this.cancelLoadingId !== null) return;
    this.cancelLoadingId = order.order_id;
    this.orderService.cancelOrder(order.order_id).subscribe({
      next: () => {
        this.eventTracking.trackEvent({ event_type: 'order_cancelled', object_id: order.order_id, event_metadata: { order_id: order.order_id } });
        this.cancelLoadingId = null;
        this.feedbackPrompt.requestPrompt('website', 'order_cancelled');
        delete this.cancelStageByOrder[order.order_id];
        this.loadOrders();
      },
      error: error => {
        this.cancelLoadingId = null;
        this.pageError = error?.error?.error || 'Cancellation failed. The order status has not been changed.';
      }
    });
  }

  exportCsv(): void {
    this.orderService.exportOrdersCsv().subscribe({
      next: blob => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = 'orders.csv';
        document.body.appendChild(link); link.click(); document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      },
      error: () => { this.pageError = 'CSV export failed.'; }
    });
  }

  goHome(): void { this.router.navigate(['/']); }
  goCart(): void { this.router.navigate(['/cart']); }
}
