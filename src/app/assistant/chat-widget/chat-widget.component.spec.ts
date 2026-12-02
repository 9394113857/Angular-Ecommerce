import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AssistantService, ChatWelcomeResponse } from '../services/assistant.service';
import { ChatWidgetComponent } from './chat-widget.component';

describe('ChatWidgetComponent', () => {
  let component: ChatWidgetComponent;
  let fixture: ComponentFixture<ChatWidgetComponent>;
  let assistantService: jasmine.SpyObj<AssistantService>;

  const guestWelcome: ChatWelcomeResponse = {
    authenticated: false,
    session_expired: false,
    display_name: null,
    greeting: 'Hello! Welcome to our store.',
    cart_status: 'not_checked',
    cart_item_count: 0,
    cart_quantity: 0,
    suggestions: [{
      title: 'Discover',
      actions: [{ label: 'Browse all products', message: 'Show me all products' }]
    }]
  };

  beforeEach(() => {
    assistantService = jasmine.createSpyObj<AssistantService>(
      'AssistantService',
      ['sendMessage', 'getWelcome']
    );
    assistantService.getWelcome.and.returnValue(of(guestWelcome));

    TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule],
      declarations: [ChatWidgetComponent],
      providers: [{ provide: AssistantService, useValue: assistantService }]
    });

    fixture = TestBed.createComponent(ChatWidgetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads a guest welcome with public discovery actions', () => {
    component.toggleChat();

    expect(assistantService.getWelcome).toHaveBeenCalled();
    expect(component.welcomeMessage).toContain('Hello!');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual(['Discover']);
  });

  it('shows the authenticated name, cart context and account categories', () => {
    assistantService.getWelcome.and.returnValue(of({
      authenticated: true,
      session_expired: false,
      display_name: 'Maya',
      greeting: 'Hey Maya! Welcome back. I noticed 2 items in your cart.',
      cart_status: 'has_items',
      cart_item_count: 1,
      cart_quantity: 2,
      suggestions: [
        { title: 'Discover', actions: [{ label: 'Browse products', message: 'Show me all products' }] },
        { title: 'My shopping', actions: [{ label: 'View my cart', message: 'Show my cart' }] },
        { title: 'My orders', actions: [{ label: 'Show my orders', message: 'Show my orders' }] }
      ]
    }));

    component.toggleChat();

    expect(component.welcomeMessage).toContain('Hey Maya');
    expect(component.welcomeMessage).toContain('2 items');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual([
      'Discover', 'My shopping', 'My orders'
    ]);
  });

  it('shows an empty-cart message and removes every cart or checkout button', () => {
    assistantService.getWelcome.and.returnValue(of({
      authenticated: true,
      session_expired: false,
      display_name: 'Maya',
      greeting: 'Hey Maya! Your cart is empty.',
      cart_status: 'empty',
      cart_item_count: 0,
      cart_quantity: 0,
      suggestions: [
        { title: 'Discover', actions: [{ label: 'Browse products', message: 'Show me all products' }] },
        { title: 'My shopping', actions: [
          { label: 'View my cart', message: 'Show my cart' },
          { label: 'Checkout', message: 'Proceed to checkout' },
          { label: 'Add a product', message: 'Add this product to my cart' }
        ] },
        { title: 'My orders', actions: [{ label: 'Show my orders', message: 'Show my orders' }] }
      ]
    }));

    component.toggleChat();

    expect(component.welcomeMessage).toContain('Your cart is currently empty');
    expect(component.welcomeMessage).toContain('Hey Maya');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual(['Discover', 'My orders']);
    expect(component.welcomeGroups.flatMap((group) => group.actions)
      .some((action) => /cart|checkout/i.test(`${action.label} ${action.message}`))).toBeFalse();
  });

  it('falls back to public guest actions if welcome verification fails', () => {
    assistantService.getWelcome.and.returnValue(throwError(() => new Error('Auth unavailable')));

    component.toggleChat();

    expect(component.welcomeMessage).toContain('Hello!');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual(['Discover']);
  });

  it('does not send a hard-coded user ID with chat messages', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Hello there' }));

    component.inputMessage = 'Hello';
    component.sendMessage();

    expect(assistantService.sendMessage).toHaveBeenCalledWith(null, 'Hello');
  });
});
