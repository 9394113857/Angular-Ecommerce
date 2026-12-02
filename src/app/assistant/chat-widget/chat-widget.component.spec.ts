import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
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
      imports: [CommonModule, FormsModule, RouterTestingModule],
      declarations: [ChatWidgetComponent],
      providers: [{ provide: AssistantService, useValue: assistantService }]
    });

    fixture = TestBed.createComponent(ChatWidgetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the chat widget', () => {
    expect(component).toBeTruthy();
  });

  it('loads a public guest greeting and discovery actions', () => {
    component.toggleChat();

    expect(assistantService.getWelcome).toHaveBeenCalled();
    expect(component.welcomeMessage).toContain('Hello!');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual(['Discover']);
  });

  it('shows the signed-in display name and cart actions when the cart has items', () => {
    const welcome: ChatWelcomeResponse = {
      authenticated: true,
      session_expired: false,
      display_name: 'Maya',
      greeting: 'Hey Maya! Welcome back. I noticed 2 items in your cart.',
      cart_status: 'has_items',
      cart_item_count: 1,
      cart_quantity: 2,
      suggestions: [
        { title: 'Discover', actions: [{ label: 'Browse products', message: 'Show me all products' }] },
        { title: 'My shopping', actions: [
          { label: 'View my cart', message: 'Show my cart' },
          { label: 'Checkout', message: 'Proceed to checkout' }
        ] },
        { title: 'My orders', actions: [{ label: 'Show my orders', message: 'Show my orders' }] }
      ]
    };
    assistantService.getWelcome.and.returnValue(of(welcome));

    component.toggleChat();

    expect(component.welcomeMessage).toContain('Hey Maya');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual([
      'Discover', 'My shopping', 'My orders'
    ]);
    expect(component.welcomeGroups.flatMap((group) => group.actions)
      .some((action) => /cart|checkout/i.test(`${action.label} ${action.message}`))).toBeTrue();
  });

  it('shows an empty-cart greeting and hides every cart or checkout action', () => {
    const welcome: ChatWelcomeResponse = {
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
          { label: 'Add a product', message: 'Help me add a product to my cart' }
        ] },
        { title: 'My orders', actions: [{ label: 'Show my orders', message: 'Show my orders' }] }
      ]
    };
    assistantService.getWelcome.and.returnValue(of(welcome));

    component.toggleChat();

    expect(component.welcomeMessage).toContain('Hey Maya');
    expect(component.welcomeMessage).toContain('Your cart is currently empty');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual(['Discover', 'My orders']);
    expect(component.welcomeGroups.flatMap((group) => group.actions)
      .some((action) => /cart|checkout/i.test(`${action.label} ${action.message}`))).toBeFalse();
  });

  it('hides cart actions when the cart lookup is unavailable', () => {
    const welcome: ChatWelcomeResponse = {
      ...guestWelcome,
      authenticated: true,
      display_name: 'Maya',
      cart_status: 'unavailable',
      greeting: 'Hey Maya! Welcome back.',
      suggestions: [
        { title: 'Discover', actions: [{ label: 'Browse products', message: 'Show me all products' }] },
        { title: 'My shopping', actions: [{ label: 'View my cart', message: 'Show my cart' }] },
        { title: 'My orders', actions: [{ label: 'Show my orders', message: 'Show my orders' }] }
      ]
    };
    assistantService.getWelcome.and.returnValue(of(welcome));

    component.toggleChat();

    expect(component.welcomeMessage).toContain('couldn’t check your cart');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual(['Discover', 'My orders']);
  });

  it('falls back to public guest actions if welcome verification fails', () => {
    assistantService.getWelcome.and.returnValue(throwError(() => new Error('Auth unavailable')));

    component.toggleChat();

    expect(component.welcomeMessage).toContain('Hello!');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual(['Discover']);
  });

  it('renders a real add-to-cart action for a catalogue product variant', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'Here are the matching products:\\n- Gaming Laptop Pro | Price: ₹75,000',
      products: [{
        product_id: 314,
        name: 'Gaming Laptop Pro',
        price: 75000,
        category: 'Electronics',
        variants: [
          { variant_id: 901, color: 'Silver', stock: 5 },
          { variant_id: 902, color: 'Black', stock: 0 }
        ]
      }]
    }));

    component.inputMessage = 'Show me laptops';
    component.sendMessage();
    expect(component.messages[1]?.products?.length).toBe(1);
    component.isOpen = true;
    fixture.detectChanges();

    const addButtons = fixture.nativeElement.querySelectorAll('.add-product-button') as NodeListOf<HTMLButtonElement>;
    expect(addButtons.length).toBe(2);
    expect(addButtons[0].disabled).toBeFalse();
    expect(addButtons[1].disabled).toBeTrue();

    addButtons[0].click();

    expect(assistantService.sendMessage).toHaveBeenCalledWith(
      'Add Gaming Laptop Pro in Silver to my cart'
    );
  });

  it('shows a login shortcut when a guest clicks a protected cart action', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'Please log in to add products to your cart.'
    }));

    component.inputMessage = 'Add Gaming Laptop Pro in Silver to my cart';
    component.sendMessage();
    expect(component.messages[1]?.showLoginButton).toBeTrue();
    component.isOpen = true;
    fixture.detectChanges();

    const loginLink = fixture.nativeElement.querySelector('.login-action') as HTMLAnchorElement;
    expect(loginLink).toBeTruthy();
    expect(loginLink.getAttribute('href')).toBe('/login');
    expect(loginLink.textContent).toContain('Log in to continue');
  });

  it('sends a message without a browser-supplied user ID', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Hello there' }));

    component.inputMessage = 'Hello';
    component.sendMessage();

    expect(assistantService.sendMessage).toHaveBeenCalledWith('Hello');
  });
});
