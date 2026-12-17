import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { OrderDetailsComponent } from './order-details.component';
import { OrderService } from '../services/order.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

describe('OrderDetailsComponent', () => {
  let component: OrderDetailsComponent;
  let fixture: ComponentFixture<OrderDetailsComponent>;
  let orderService: jasmine.SpyObj<OrderService>;
  let feedbackPrompt: jasmine.SpyObj<FeedbackPromptService>;

  beforeEach(() => {
    orderService = jasmine.createSpyObj<OrderService>('OrderService', ['getOrderDetails', 'cancelOrder']);
    orderService.getOrderDetails.and.returnValue(of({ order_id: 123, status: 'shipped' }));
    feedbackPrompt = jasmine.createSpyObj<FeedbackPromptService>('FeedbackPromptService', ['requestPrompt']);

    TestBed.configureTestingModule({
      declarations: [OrderDetailsComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '123' } } } },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigate']) },
        { provide: OrderService, useValue: orderService },
        { provide: EventTrackingService, useValue: jasmine.createSpyObj('EventTrackingService', ['trackEvent']) },
        { provide: FeedbackPromptService, useValue: feedbackPrompt }
      ]
    });
    TestBed.overrideComponent(OrderDetailsComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(OrderDetailsComponent);
    component = fixture.componentInstance;
  });

  it('requests optional website feedback after order details load successfully', () => {
    fixture.detectChanges();

    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('website', 'order_details_viewed');
  });

  it('requests order-details feedback for a placed order as well', () => {
    orderService.getOrderDetails.and.returnValue(of({ order_id: 123, status: 'placed' }));

    fixture.detectChanges();

    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('website', 'order_details_viewed');
  });
});
