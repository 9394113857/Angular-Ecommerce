import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { OrdersComponent } from './orders.component';
import { OrderService } from '../services/order.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';
import { Order } from 'src/data.type';

describe('OrdersComponent', () => {
  let component: OrdersComponent;
  let fixture: ComponentFixture<OrdersComponent>;
  let orderService: jasmine.SpyObj<OrderService>;
  let router: jasmine.SpyObj<Router>;
  let eventTracking: jasmine.SpyObj<EventTrackingService>;
  let feedbackPrompt: jasmine.SpyObj<FeedbackPromptService>;

  const order: Order = {
    order_id: 2031,
    status: 'placed',
    total_price: 21000,
    payment_method: 'cash_on_delivery',
    created_at: '2026-12-29T10:00:00Z'
  };

  beforeEach(() => {
    orderService = jasmine.createSpyObj<OrderService>(
      'OrderService', ['getMyOrders', 'cancelOrder', 'exportOrdersCsv', 'getOrderDetails']
    );
    orderService.getMyOrders.and.returnValue(of({
      orders: [{ ...order }],
      pagination: { page: 1, total_pages: 1, has_next: false, has_prev: false }
    }));
    orderService.cancelOrder.and.returnValue(of({ order_id: order.order_id, status: 'cancelled' }));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    eventTracking = jasmine.createSpyObj<EventTrackingService>('EventTrackingService', ['trackEvent']);
    feedbackPrompt = jasmine.createSpyObj<FeedbackPromptService>('FeedbackPromptService', ['requestPrompt']);

    TestBed.configureTestingModule({
      declarations: [OrdersComponent],
      providers: [
        { provide: OrderService, useValue: orderService },
        { provide: Router, useValue: router },
        { provide: EventTrackingService, useValue: eventTracking },
        { provide: FeedbackPromptService, useValue: feedbackPrompt }
      ]
    });
    TestBed.overrideComponent(OrdersComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(OrdersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the signed-in customer order list and pagination state', () => {
    expect(orderService.getMyOrders).toHaveBeenCalledWith(1, 10, '', '');
    expect(component.orders).toEqual([{ ...order }]);
    expect(component.isLoading).toBeFalse();
    expect(component.pageError).toBe('');
  });

  it('requires the two-step confirmation before sending a cancellation request', () => {
    component.startCancel(order);
    expect(component.cancelStageByOrder[order.order_id]).toBe(1);
    expect(orderService.cancelOrder).not.toHaveBeenCalled();

    component.continueCancel(order);
    expect(component.cancelStageByOrder[order.order_id]).toBe(2);
    expect(orderService.cancelOrder).not.toHaveBeenCalled();

    component.confirmCancel(order);

    expect(orderService.cancelOrder).toHaveBeenCalledOnceWith(order.order_id);
    expect(eventTracking.trackEvent).toHaveBeenCalledWith(jasmine.objectContaining({
      event_type: 'order_cancelled',
      object_id: order.order_id
    }));
    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('website', 'order_cancelled');
    expect(component.cancelStageByOrder[order.order_id]).toBeUndefined();
  });

  it('does not send a cancellation request for an order that is not placed', () => {
    const processingOrder: Order = { ...order, status: 'processing' };
    component.startCancel(processingOrder);
    component.continueCancel(processingOrder);
    component.confirmCancel(processingOrder);

    expect(orderService.cancelOrder).not.toHaveBeenCalled();
  });

  it('keeps the order unchanged and shows a useful message when cancellation fails', () => {
    orderService.cancelOrder.and.returnValue(
      throwError(() => ({ error: { error: 'This order can no longer be cancelled.' } }))
    );
    component.startCancel(order);
    component.continueCancel(order);
    component.confirmCancel(order);

    expect(order.status).toBe('placed');
    expect(component.pageError).toBe('This order can no longer be cancelled.');
    expect(component.cancelLoadingId).toBeNull();
    expect(feedbackPrompt.requestPrompt).not.toHaveBeenCalled();
  });
  it('highlights the newly placed order when the checkout redirects to Orders', () => {
    component.highlightOrder(order.order_id);
    expect(component.highlightedOrderId).toBe(order.order_id);
  });

});
