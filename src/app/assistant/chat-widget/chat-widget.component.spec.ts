import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EventEmitter } from '@angular/core';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';

import { AssistantService, ChatWelcomeResponse } from '../services/assistant.service';
import { CartServiceService } from '../../services/cart-service.service';
import { AuthenticationService } from '../../services/authentication.service';
import { FeedbackPromptService } from '../../feedback/feedback-prompt.service';
import { ChatWidgetComponent } from './chat-widget.component';

describe('ChatWidgetComponent', () => {
  let component: ChatWidgetComponent;
  let fixture: ComponentFixture<ChatWidgetComponent>;
  let assistantService: jasmine.SpyObj<AssistantService>;
  let cartService: jasmine.SpyObj<CartServiceService>;
  let authService: jasmine.SpyObj<AuthenticationService>;
  let feedbackPrompt: jasmine.SpyObj<FeedbackPromptService>;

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
      ['sendMessage', 'getWelcome', 'createGuestConversationOwner', 'getConversations', 'getConversationMessages', 'renameConversation', 'archiveConversation', 'restoreConversation', 'deleteConversation']
    );
    assistantService.getWelcome.and.returnValue(of(guestWelcome));
    assistantService.createGuestConversationOwner.and.returnValue(of({
      guest_token: 'test-guest-history-token',
      expires_at: '2027-01-28T00:00:00'
    }));
    assistantService.getConversations.and.returnValue(of({
      conversations: [], next_cursor: null, has_more: false
    }));
    assistantService.getConversationMessages.and.returnValue(of({
      conversation_id: '123e4567-e89b-42d3-a456-426614174000',
      title: 'Saved chat', messages: [], next_cursor: null, has_more: false
    }));
    assistantService.renameConversation.and.returnValue(of({
      conversation_id: '123e4567-e89b-42d3-a456-426614174000', title: 'Renamed'
    }));
    assistantService.archiveConversation.and.returnValue(of({
      conversation_id: '123e4567-e89b-42d3-a456-426614174000', archived: true
    }));
    assistantService.restoreConversation.and.returnValue(of({
      conversation_id: '123e4567-e89b-42d3-a456-426614174000', archived: false
    }));
    assistantService.deleteConversation.and.returnValue(of({
      conversation_id: '123e4567-e89b-42d3-a456-426614174000', deleted: true
    }));
    sessionStorage.removeItem('assistant_guest_conversation_token');
    cartService = jasmine.createSpyObj<CartServiceService>(
      'CartServiceService', ['addToCart', 'getCart', 'updateCartItem', 'removeCartItem'],
      { cartChanged: new EventEmitter<number>() }
    );
    cartService.addToCart.and.returnValue(of({}));
    cartService.getCart.and.returnValue(of([]));
    cartService.updateCartItem.and.returnValue(of({}));
    cartService.removeCartItem.and.returnValue(of({}));
    authService = jasmine.createSpyObj<AuthenticationService>(
      'AuthenticationService',
      ['loginUser', 'storeAuthSession', 'logout', 'clearAuthSession'],
      { authState$: new BehaviorSubject<'default' | 'user' | 'seller' | 'admin'>('default') }
    );
    feedbackPrompt = jasmine.createSpyObj<FeedbackPromptService>(
      'FeedbackPromptService', ['requestPrompt', 'dismissPrompt']
    );
    authService.loginUser.and.returnValue(of({
      access_token: 'test-access-token',
      refresh_token: 'test-refresh-token',
      userId: 123,
      role: 'user'
    }));

    TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule, RouterTestingModule],
      declarations: [ChatWidgetComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: AssistantService, useValue: assistantService },
        { provide: CartServiceService, useValue: cartService },
        { provide: AuthenticationService, useValue: authService },
        { provide: FeedbackPromptService, useValue: feedbackPrompt }
      ]
    });

    fixture = TestBed.createComponent(ChatWidgetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });


  it('opens the secure in-chat login flow and stores the returned session', () => {
    component.openLoginForm();
    component.loginEmail = 'shopper@example.com';
    component.loginPassword = 'test-password';

    component.loginFromChat();

    expect(authService.loginUser).toHaveBeenCalledWith({
      email: 'shopper@example.com',
      password: 'test-password'
    });
    expect(authService.storeAuthSession).toHaveBeenCalled();
    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('chatbot', 'login_success', jasmine.any(String));
    expect(component.showLoginForm).toBeFalse();
    expect(component.loginPassword).toBe('');
  });

  it('logs out from chat without navigating the website', () => {
    component.logoutFromChat();

    expect(authService.logout).toHaveBeenCalledWith(false);
  });

  it('updates chatbot authentication state when the website session changes', () => {
    authService.authState$.next('user');

    expect(component.isAuthenticated).toBeTrue();

    authService.authState$.next('default');

    expect(component.isAuthenticated).toBeFalse();
  });

  it('ignores an in-flight chat response after the customer identity changes', () => {
    const pendingResponse = new Subject<any>();
    assistantService.sendMessage.and.returnValue(pendingResponse);
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 123 }));
    authService.authState$.next('user');

    component.sendMessage('Show my private orders');
    expect(component.messages.length).toBe(1);

    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 456 }));
    authService.authState$.next('user');
    pendingResponse.next({ response: 'Private order details', conversation_id: 'old-user-conversation' });

    expect(component.messages).toEqual([]);
    expect(sessionStorage.getItem('assistant_authenticated_conversation_id:user:456')).not.toBe('old-user-conversation');
  });

  it('clears visible history when the authenticated customer identity changes', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 123 }));
    authService.authState$.next('user');
    component.messages = [{ role: 'user', text: 'Private account chat', timestamp: new Date() }];
    component.historyOpen = true;
    component.historyItems = [{
      conversation_id: '123e4567-e89b-42d3-a456-426614174000',
      title: 'Private history', created_at: null, updated_at: null,
      archived: false, message_count: 1
    }];

    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 456 }));
    authService.authState$.next('user');

    expect(component.messages).toEqual([]);
    expect(component.historyOpen).toBeFalse();
    expect(component.historyItems).toEqual([]);
    expect(sessionStorage.getItem('assistant_authenticated_conversation_id:user:456')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
  });

  it('restores the authenticated conversation ID after the widget is recreated', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 123 }));
    authService.authState$.next('user');

    const storageKey = 'assistant_authenticated_conversation_id:user:123';
    const firstConversationId = sessionStorage.getItem(storageKey);
    expect(firstConversationId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

    fixture.destroy();
    fixture = TestBed.createComponent(ChatWidgetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    assistantService.sendMessage.and.returnValue(of({
      response: 'From our conversation, your name is Rahul.'
    }));
    component.inputMessage = 'What is my name?';
    component.sendMessage();

    expect(firstConversationId).toBeTruthy();
    expect(assistantService.sendMessage).toHaveBeenCalledWith('What is my name?', firstConversationId as string);
  });

  it('enables guest history with a separate credential and starts a fresh owned conversation', () => {
    component.openConversationHistory();

    expect(assistantService.createGuestConversationOwner).toHaveBeenCalled();
    expect(sessionStorage.getItem('assistant_guest_conversation_token')).toBe('test-guest-history-token');
    expect(assistantService.getConversations).toHaveBeenCalledWith('test-guest-history-token', 20, undefined);
    expect(component.historyOpen).toBeTrue();
    expect(component.historyPrompt).toBeFalse();
  });

  it('does not claim an existing legacy guest conversation using its UUID alone', () => {
    component.messages = [{ role: 'user', text: 'Old chat', timestamp: new Date() }];
    component.openConversationHistory();

    expect(component.historyPrompt).toBeTrue();
    expect(assistantService.createGuestConversationOwner).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('assistant_guest_conversation_token')).toBeNull();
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

  it('shows available colours, quantity controls and confirms a real cart API request', () => {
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

    const colourButtons = fixture.nativeElement.querySelectorAll('.add-product-button') as NodeListOf<HTMLButtonElement>;
    expect(colourButtons.length).toBe(1);
    expect(colourButtons[0].textContent).toContain('Silver');
    expect(colourButtons[0].textContent).not.toContain('Black');

    colourButtons[0].click();
    fixture.detectChanges();
    const product = component.messages[1].products![0];
    expect(product.selectedVariant?.color).toBe('Silver');

    component.changeQuantity(product, 1);
    component.changeQuantity(product, 1);
    expect(product.selectedQuantity).toBe(3);
    component.changeQuantity(product, 10);
    expect(product.selectedQuantity).toBe(5);

    expect(component.getSelectedTotal(product)).toContain('3,75,000');
    cartService.getCart.and.returnValue(of([{}, {}]));
    const cartChangedSpy = spyOn(cartService.cartChanged, 'emit');
    const tokenSpy = spyOn(Storage.prototype, 'getItem').and.returnValue('valid-token');
    component.confirmAddToCart(product);

    expect(cartService.addToCart).toHaveBeenCalledWith({
      product_id: 314,
      variant_id: 901,
      name: 'Gaming Laptop Pro',
      color: 'Silver',
      price: 75000,
      quantity: 5
    });
    expect(tokenSpy).toHaveBeenCalledWith('token');
    expect(cartService.getCart).toHaveBeenCalled();
    expect(cartChangedSpy).toHaveBeenCalledWith(2);
    expect(product.addedToCart).toBeTrue();
    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('chatbot', 'product_added_to_cart', jasmine.any(String));
  });

  it('asks guests to log in instead of calling the cart API', () => {
    const product = {
      product_id: 314,
      name: 'Gaming Laptop Pro',
      price: 75000,
      variants: [{ variant_id: 901, color: 'Silver', stock: 5 }],
      selectedVariant: { variant_id: 901, color: 'Silver', stock: 5 },
      selectedQuantity: 1,
      requiresLogin: false
    };
    spyOn(Storage.prototype, 'getItem').and.returnValue(null);

    component.confirmAddToCart(product);

    expect(product.requiresLogin).toBeTrue();
    expect(cartService.addToCart).not.toHaveBeenCalled();
  });

  it('shows a persistent Login button in the guest chat header', () => {
    component.isOpen = true;
    fixture.detectChanges();
    const loginButton = fixture.nativeElement.querySelector('.chat-header .product-action-button') as HTMLButtonElement;
    expect(loginButton).toBeTruthy();
    expect(loginButton.textContent).toContain('Login');
    loginButton.click();
    fixture.detectChanges();
    expect(component.showLoginForm).toBeTrue();
  });

  it('handles an explicit login command locally and offers Login now without calling the assistant API', () => {
    component.sendMessage('login');
    expect(assistantService.sendMessage).not.toHaveBeenCalled();
    expect(component.messages[1]?.showLoginButton).toBeTrue();
    expect(component.messages[1]?.text).toContain('Login now');
  });

  it('toggles the chat login password visibility without changing the password value', () => {
    component.isOpen = true;
    component.loginPassword = 'example-password';
    component.openLoginForm();
    fixture.detectChanges();
    const passwordInput = fixture.nativeElement.querySelector('#chat-login-password') as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    const toggle = fixture.nativeElement.querySelector('.chat-password-toggle') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#chat-login-password') as HTMLInputElement).type).toBe('text');
    expect(component.loginPassword).toBe('example-password');
    (fixture.nativeElement.querySelector('.chat-password-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#chat-login-password') as HTMLInputElement).type).toBe('password');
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

    const loginButton = fixture.nativeElement.querySelector('.login-action') as HTMLButtonElement;
    expect(loginButton).toBeTruthy();
    expect(loginButton.textContent).toContain('Login now');

    loginButton.click();
    fixture.detectChanges();

    expect(component.showLoginForm).toBeTrue();
    expect(fixture.nativeElement.querySelector('.chat-login-panel')).toBeTruthy();
  });

  it('shows a My Orders shortcut only after authenticated welcome is confirmed', () => {
    assistantService.getWelcome.and.returnValue(of({
      ...guestWelcome,
      authenticated: true,
      display_name: 'Alex',
      cart_status: 'empty'
    }));

    component.toggleChat();
    fixture.detectChanges();

    expect(component.isAuthenticated).toBeTrue();
    const ordersButton = fixture.nativeElement.querySelector('.welcome-panel button') as HTMLButtonElement;
    expect(ordersButton).toBeTruthy();
    expect(ordersButton.textContent).toContain('My Orders');
  });

  it('opens the real product details route from a structured product card', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    component.viewProductDetails({
      product_id: 314,
      name: 'Gaming Laptop Pro',
      price: 75000,
      variants: []
    });

    expect(navigateSpy).toHaveBeenCalledWith(['/product/details', 314]);
  });

  it('does not render shopper cart controls for an authenticated seller', () => {
    authService.authState$.next('seller');
    assistantService.sendMessage.and.returnValue(of({
      response: 'Here are the items in your cart.'
    }));

    component.inputMessage = 'Show my cart';
    component.sendMessage();

    expect(component.messages[1].showCartControls).toBeFalse();
    expect(cartService.getCart).not.toHaveBeenCalled();
  });

  it('renders interactive cart controls and opens checkout with the saved cart item IDs', () => {
    authService.authState$.next('user');
    const cartItem = {
      cart_item_id: 55,
      product_id: 314,
      variant_id: 901,
      name: 'Gaming Laptop Pro',
      color: 'Silver',
      price: 75000,
      quantity: 2
    };
    assistantService.sendMessage.and.returnValue(of({
      response: 'Here are the items in your cart:\\n- Gaming Laptop Pro (Silver) × 2'
    }));
    cartService.getCart.and.returnValue(of([cartItem]));
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    component.inputMessage = 'Show my cart';
    component.sendMessage();

    const message = component.messages[1];
    expect(message.showCartControls).toBeTrue();
    expect(message.cartItems).toEqual([cartItem]);
    expect(component.getChatCartTotal(message)).toContain('1,50,000');

    component.checkoutFromChat(message);

    expect(navigateSpy).toHaveBeenCalledWith(['/checkout'], {
      queryParams: { cart_item_ids: '55' }
    });
  });

  it('updates a cart item quantity from the chatbot controls and reloads saved state', () => {
    const cartItem = {
      cart_item_id: 55,
      product_id: 314,
      variant_id: 901,
      name: 'Gaming Laptop Pro',
      color: 'Silver',
      price: 75000,
      quantity: 1
    };
    const message: any = { role: 'assistant', text: 'Cart', timestamp: new Date(), cartItems: [cartItem] };
    cartService.getCart.and.returnValue(of([{ ...cartItem, quantity: 2 }]));

    component.changeChatCartQuantity(message, cartItem, 1);

    expect(cartService.updateCartItem).toHaveBeenCalledWith(55, 2);
    expect(message.cartItems[0].quantity).toBe(2);
    expect(message.cartBusyItemId).toBeNull();
    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('chatbot', 'cart_quantity_updated', jasmine.any(String));
  });

  it('confirms and removes a cart item from the chatbot controls', () => {
    const cartItem = {
      cart_item_id: 55,
      product_id: 314,
      variant_id: 901,
      name: 'Gaming Laptop Pro',
      color: 'Silver',
      price: 75000,
      quantity: 1
    };
    const message: any = { role: 'assistant', text: 'Cart', timestamp: new Date(), cartItems: [cartItem] };
    spyOn(window, 'confirm').and.returnValue(true);
    cartService.getCart.and.returnValue(of([]));

    component.removeChatCartItem(message, cartItem);

    expect(cartService.removeCartItem).toHaveBeenCalledWith(55);
    expect(message.cartItems).toEqual([]);
    expect(message.cartBusyItemId).toBeNull();
    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('chatbot', 'cart_item_removed', jasmine.any(String));
  });

  it('sends a message without a browser-supplied user ID', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Hello there' }));

    component.inputMessage = 'Hello';
    component.sendMessage();

    expect(assistantService.sendMessage).toHaveBeenCalledWith('Hello', jasmine.any(String));
  });
  it('requests order-cancellation feedback only after the assistant confirms success', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'Order #123 cancelled successfully.'
    }));

    component.sendMessage('CONFIRM CANCEL ORDER #123');

    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('chatbot', 'order_cancelled', jasmine.any(String));
  });

  it('requests order-tracking feedback only after a successful tracking response', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'Your order is shipped and tracking details are available.'
    }));

    component.sendMessage('Track my order');

    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('chatbot', 'order_tracking_completed', jasmine.any(String));
  });

  it('does not request order-tracking feedback when the order cannot be found', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'No order was found for that tracking request.'
    }));

    component.sendMessage('Track my order');

    expect(feedbackPrompt.requestPrompt).not.toHaveBeenCalled();
  });

  it('keeps the calculator collapsed above the conversation and removes the chatbot feedback control', () => {
    component.isOpen = true;
    fixture.detectChanges();

    const calculatorToggle = fixture.nativeElement.querySelector('.chat-utility-button');
    const chatBody = fixture.nativeElement.querySelector('.chat-body');
    expect(fixture.nativeElement.querySelector('.chat-discount-panel')).toBeNull();
    expect(calculatorToggle).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-feedback-prompt')).toBeNull();
    expect(calculatorToggle.compareDocumentPosition(chatBody) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    component.toggleChatDiscountCalculator();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-discount-panel')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.chat-discount-panel').compareDocumentPosition(chatBody) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    component.hideChatDiscountCalculator();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-discount-panel')).toBeNull();
  });

  it('does not load cart data just because a guest opens the discount calculator', () => {
    component.toggleChatDiscountCalculator();

    expect(component.showChatDiscountCalculator).toBeTrue();
    expect(cartService.getCart).not.toHaveBeenCalled();
  });

  it('hides the optional calculator when the chat window is closed', () => {
    component.isOpen = true;
    component.showChatDiscountCalculator = true;

    component.toggleChat();

    expect(component.isOpen).toBeFalse();
    expect(component.showChatDiscountCalculator).toBeFalse();
  });


  it('restores the guest conversation UUID from tab session storage after a component reload', () => {
    const persistedConversationId = '1764336f-c82c-4c89-ad59-0a19b910935b';
    sessionStorage.setItem('assistant_guest_conversation_id', persistedConversationId);
    assistantService.sendMessage.and.returnValue(of({
      response: 'Welcome back to your conversation.',
      conversation_id: persistedConversationId
    }));

    const reloadedFixture = TestBed.createComponent(ChatWidgetComponent);
    const reloadedComponent = reloadedFixture.componentInstance;
    reloadedComponent.sendMessage('Continue our previous conversation');

    expect(assistantService.sendMessage).toHaveBeenCalledWith(
      'Continue our previous conversation',
      persistedConversationId
    );
    expect(sessionStorage.getItem('assistant_guest_conversation_id')).toBe(persistedConversationId);
    reloadedFixture.destroy();
  });

  it('clears the guest conversation identity on login and creates a fresh guest identity on logout', () => {
    const originalGuestId = sessionStorage.getItem('assistant_guest_conversation_id');
    expect(originalGuestId).toBeTruthy();

    authService.authState$.next('user');
    expect(sessionStorage.getItem('assistant_guest_conversation_id')).toBeNull();

    authService.authState$.next('default');
    const nextGuestId = sessionStorage.getItem('assistant_guest_conversation_id');
    expect(nextGuestId).toBeTruthy();
    expect(nextGuestId).not.toBe(originalGuestId);
  });

  it('generates a backend-compatible UUID when crypto.randomUUID is unavailable', () => {
    sessionStorage.removeItem('assistant_guest_conversation_id');
    const originalCrypto = window.crypto;
    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: {
        getRandomValues: (bytes: Uint8Array) => {
          bytes.fill(7);
          return bytes;
        }
      }
    });

    try {
      const fallbackFixture = TestBed.createComponent(ChatWidgetComponent);
      const fallbackComponent = fallbackFixture.componentInstance;
      assistantService.sendMessage.and.returnValue(of({ response: 'Hello' }));
      fallbackComponent.sendMessage('Hello');

      const sentConversationId = assistantService.sendMessage.calls.mostRecent().args[1];
      expect(sentConversationId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
      fallbackFixture.destroy();
    } finally {
      Object.defineProperty(window, 'crypto', {
        configurable: true,
        value: originalCrypto
      });
    }
  });

  it('preserves the assistant profile and budget explanation alongside structured recommendations', () => {
    const responseText = 'You are shopping for a gaming laptop, and your budget is ₹65,000. These gaming options are above your budget.';
    assistantService.sendMessage.and.returnValue(of({
      response: responseText,
      products: [{
        product_id: 314,
        name: 'Gaming Laptop Pro',
        price: 75000,
        category: 'Gaming Laptops',
        variants: [{ variant_id: 901, color: 'Silver', stock: 5 }]
      }]
    }));

    component.sendMessage('What am I shopping for, and what is my budget?');

    const assistantMessage = component.messages[1];
    expect(assistantMessage.text).toBe(responseText);
    expect(assistantMessage.products?.length).toBe(1);
    expect(assistantMessage.products?.[0].name).toBe('Gaming Laptop Pro');
  });

  it('removes textual product rows while preserving the profile and budget introduction', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'You are shopping for a gaming laptop, and your budget is ₹65,000.\\nHere are matching products:\\n- Gaming Laptop Pro | Price: ₹75,000',
      products: [{
        product_id: 314,
        name: 'Gaming Laptop Pro',
        price: 75000,
        category: 'Gaming Laptops',
        variants: [{ variant_id: 901, color: 'Silver', stock: 5 }]
      }]
    }));

    component.sendMessage('What am I shopping for, and what is my budget?');

    const assistantMessage = component.messages[1];
    expect(assistantMessage.text).toBe(
      'You are shopping for a gaming laptop, and your budget is ₹65,000.\nHere are matching products:'
    );
    expect(assistantMessage.text).not.toContain('Gaming Laptop Pro');
    expect(assistantMessage.text).not.toContain('₹75,000');
    expect(assistantMessage.products?.[0].name).toBe('Gaming Laptop Pro');
  });

  it('uses the standard product heading when structured products have no response text', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: '',
      products: [{
        product_id: 314,
        name: 'Gaming Laptop Pro',
        price: 75000,
        variants: []
      }]
    }));

    component.sendMessage('Show gaming laptops');

    expect(component.messages[1].text).toBe('Here are the products I found for you.');
    expect(component.messages[1].products?.length).toBe(1);
  });
  it('parses markdown and em-dash product rows into cards without duplicate text', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'Here are matching products:\n- **Gaming Laptop Pro** — ₹75,000 · Electronics'
    }));

    component.sendMessage('Show me gaming laptops');

    const assistantMessage = component.messages[1];
    expect(assistantMessage.products?.length).toBe(1);
    expect(assistantMessage.products?.[0].name).toBe('Gaming Laptop Pro');
    expect(assistantMessage.products?.[0].price).toBe('₹75,000');
    expect(assistantMessage.products?.[0].category).toBe('Electronics');
    expect(assistantMessage.text).toBe('Here are matching products:');
  });

  it('opens the optional feedback form when a guest asks to rate a recommendation', () => {
    const requestSpy = feedbackPrompt.requestPrompt;

    component.sendMessage('I want to give feedback about this recommendation.');

    expect(requestSpy).toHaveBeenCalledWith(
      'chatbot',
      'recommendation_feedback',
      (component as any).conversationId
    );
    expect(assistantService.sendMessage).not.toHaveBeenCalled();
    expect(component.messages[1].text).toContain('rate this recommendation');
  });

  it('lets the shopper skip the recommendation feedback prompt from chat', () => {
    const dismissSpy = feedbackPrompt.dismissPrompt;

    component.sendMessage('No thanks, skip the feedback.');

    expect(dismissSpy).toHaveBeenCalledWith('recommendation_feedback');
    expect(assistantService.sendMessage).not.toHaveBeenCalled();
    expect(component.messages[1].text).toContain('feedback is optional');
  });

  it('renders contextual follow-up suggestions returned by the assistant', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: "Hi Raghu! You're looking for gaming laptop, and your budget is ₹60,000.",
      follow_up_suggestions: [
        { label: 'Show matching products', message: 'Find gaming laptop within ₹60,000' },
        { label: 'Change my budget', message: 'I want to change my budget' }
      ]
    }));

    const suggestions = [
      { label: 'Show matching products', message: 'Find gaming laptop within ₹60,000' },
      { label: 'Change my budget', message: 'I want to change my budget' }
    ];
    const assistantMessage = (component as any).createAssistantMessage(
      "Hi Raghu! You're looking for gaming laptop, and your budget is ₹60,000.",
      undefined,
      undefined,
      suggestions,
      {
        intent: undefined,
        confidence: undefined,
        modelVersion: undefined,
        detectionSource: undefined
      }
    );
    component.messages.push(assistantMessage);
    component.isOpen = true;
    fixture.detectChanges();

    expect(component.messages[0].followUpSuggestions?.length).toBe(2);
    const suggestionButtons = fixture.nativeElement.querySelectorAll('.contextual-follow-ups button') as NodeListOf<HTMLButtonElement>;
    expect(suggestionButtons.length).toBe(2);
    expect(suggestionButtons[0].textContent).toContain('Show matching products');
  });

  it('submits a contextual follow-up using its message while displaying its friendly label', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'What is your maximum budget?',
      follow_up_suggestions: [
        { label: 'Under ₹60,000', message: 'My budget is ₹60,000' }
      ]
    }));

    component.sendMessage("I'm looking for a gaming laptop.");
    component.sendFollowUpSuggestion({
      label: 'Under ₹60,000',
      message: 'My budget is ₹60,000'
    });

    expect(assistantService.sendMessage).toHaveBeenCalledWith(
      'My budget is ₹60,000',
      jasmine.any(String)
    );
    expect(component.messages.some(message => message.role === 'user' && message.text === 'Under ₹60,000')).toBeTrue();
  });

  it('deduplicates repeated contextual follow-up actions', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'What is your budget?',
      follow_up_suggestions: [
        { label: 'Under ₹60,000', message: 'My budget is ₹60,000' },
        { label: 'Same option', message: 'my budget is ₹60,000' },
        { label: 'Gaming laptop', message: "I'm looking for a gaming laptop" }
      ]
    }));

    component.sendMessage('Hello');
    expect(component.messages[1].followUpSuggestions?.length).toBe(2);
  });

  it('passes backend follow-up suggestions through the chat response pipeline', () => {
    const suggestions = [
      { label: 'Show matching products', message: 'Find gaming laptop within ₹60,000' }
    ];
    assistantService.sendMessage.and.returnValue(of({
      response: 'Your budget is ₹60,000.',
      follow_up_suggestions: suggestions
    }));
    const createMessageSpy = spyOn<any>(component, 'createAssistantMessage').and.callThrough();

    component.sendMessage('My budget is ₹60,000.');

    expect(createMessageSpy).toHaveBeenCalledWith(
      'Your budget is ₹60,000.',
      undefined,
      undefined,
      suggestions,
      {
        intent: undefined,
        confidence: undefined,
        modelVersion: undefined,
        detectionSource: undefined
      }
    );
    expect(component.messages[1].followUpSuggestions).toEqual(suggestions);
  });

  it('offers a retry action after a transient chat request failure without duplicating the user turn', () => {
    assistantService.sendMessage.and.returnValues(
      throwError(() => new Error('temporary network failure')),
      of({ response: 'Your current budget is ₹80,000.' })
    );

    component.sendMessage('What is my current maximum budget?');
    const failedMessage = component.messages[1];

    expect(failedMessage.retryMessage).toBe('What is my current maximum budget?');
    expect(component.messages.length).toBe(2);

    component.retryFailedMessage(failedMessage);

    expect(assistantService.sendMessage).toHaveBeenCalledTimes(2);
    expect(component.messages.length).toBe(2);
    expect(component.messages[0].role).toBe('user');
    expect(component.messages[0].text).toBe('What is my current maximum budget?');
    expect(component.messages[1].text).toBe('Your current budget is ₹80,000.');
    expect(component.messages[1].retryMessage).toBeUndefined();
  });

  it('renders recent orders as interactive chat cards and highlights the latest order temporarily', () => {
    const response = [
      'Your recent orders:',
      '[ORDER_CARDS]',
      'Order #2037 | Status: placed | Total: ₹21,000.00',
      'Order #2036 | Status: cancelled | Total: ₹150,000.00',
      '[/ORDER_CARDS]'
    ].join('\n');
    const assistantMessage = (component as any).createAssistantMessage(response);
    component.messages.push(assistantMessage);
    (component as any).highlightRecentOrder(assistantMessage.recentOrders[0].orderId);
    component.isOpen = true;
    fixture.detectChanges();

    expect(component.messages[0].recentOrders?.length).toBe(2);
    expect(component.messages[0].text).toBe('Your recent orders:');
    expect(component.highlightedOrderId).toBe(2037);
    const cards = fixture.nativeElement.querySelectorAll('.recent-order-card');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('Order #2037');
    expect(cards[0].textContent).toContain('Track');
    expect(cards[0].textContent).toContain('Payment');
    expect(cards[0].textContent).toContain('Cancel');
    expect(cards[1].textContent).not.toContain('Cancel');
  });

  it('routes recent-order card actions back through the conversation', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Order #2037 | Order status: placed.' }));
    component.trackRecentOrder(2037);
    expect(assistantService.sendMessage).toHaveBeenCalledWith('Track order #2037', jasmine.any(String));
    component.checkRecentOrderPayment(2037);
    expect(assistantService.sendMessage).toHaveBeenCalledWith('What is the payment status of order #2037?', jasmine.any(String));
    component.cancelRecentOrder(2037);
    expect(assistantService.sendMessage).toHaveBeenCalledWith('Cancel order #2037', jasmine.any(String));
  });

  it('offers checkout directly after a product is added and uses saved cart IDs', () => {
    authService.authState$.next('user');
    localStorage.setItem('token', 'test-access-token');
    cartService.getCart.and.returnValue(of([{ cart_item_id: 77 }]));
    const navigate = spyOn((component as any).router, 'navigate').and.returnValue(Promise.resolve(true));
    const product: any = { addedToCart: true };
    component.proceedToCheckoutFromProduct(product);
    expect(navigate).toHaveBeenCalledWith(['/checkout'], { queryParams: { cart_item_ids: '77' } });
  });

  it('shows a highlighted in-chat order confirmation after checkout redirects to Orders', () => {
    sessionStorage.setItem('assistant_recent_order_created', JSON.stringify({
      orderId: 501,
      createdAt: Date.now()
    }));

    (component as any).consumeCreatedOrderNotice();

    expect(component.messages[0].createdOrderId).toBe(501);
    expect(component.messages[0].text).toContain('placed successfully');
    expect(component.highlightedOrderId).toBe(501);
    expect(component.messages[0].quickActions?.[0]).toEqual({
      label: 'View Recent Orders',
      message: 'Show me my recent orders'
    });
    expect(sessionStorage.getItem('assistant_recent_order_created')).toBeNull();
  });

  it('opens recent orders in chat from a post-cancellation quick action', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Your recent orders:' }));
    component.openQuickAction({
      label: 'View Recent Orders',
      message: 'Show me my recent orders'
    });
    expect(assistantService.sendMessage).toHaveBeenCalledWith(
      'Show me my recent orders', jasmine.any(String)
    );
  });


  it('retains backend intent and model diagnostics on the assistant message without rendering them', () => {
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 123 }));
    authService.authState$.next('user');
    assistantService.sendMessage.and.returnValue(of({
      response: 'Here are the matching products.',
      intent: 'cheaper_product',
      confidence: 0.92,
      model_version: 'rule_v4',
      detection_source: 'rule',
      products: [{
        product_id: 1, name: 'Gaming Laptop Pro', price: 75000,
        category: 'Electronics', variants: [{ variant_id: 1, color: 'Silver', stock: 5 }]
      }],
      related_products: [],
      conversation_id: '123e4567-e89b-42d3-a456-426614174000'
    }));

    component.sendMessage('Show gaming laptops under ₹60,000');
    const assistantMessage = component.messages.find(message => message.role === 'assistant');

    expect(assistantMessage?.intentDiagnostics).toEqual({
      intent: 'cheaper_product',
      confidence: 0.92,
      modelVersion: 'rule_v4',
      detectionSource: 'rule'
    });
    expect(assistantMessage?.products?.[0].name).toBe('Gaming Laptop Pro');
    expect(assistantMessage?.text).toBe('Here are the matching products.');
  });
  it('supports natural order filters and five-record pagination prompts', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Your placed orders:' }));
    component.showOrders('placed');
    expect(assistantService.sendMessage).toHaveBeenCalledWith('Show my placed orders', jasmine.any(String));
    component.showOrderPage(2);
    expect(assistantService.sendMessage).toHaveBeenCalledWith('Show my placed orders page 2', jasmine.any(String));
  });

  it('renders order cards with item summaries and pagination metadata', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'Your recent orders:\n[ORDER_CARDS]\nOrder #2037 | Status: placed | Total: ₹21,000.00 | Date: 2026-12-31 10:00 | Items: Item-21 × 2\n[/ORDER_CARDS]\n[ORDER_PAGINATION:2:4]'
    }));
    component.sendMessage('Show my recent orders page 2');
    const assistantMessage = component.messages.find(message => message.role === 'assistant');
    expect(assistantMessage?.recentOrders?.[0].items).toBe('Item-21 × 2');
    expect(assistantMessage?.orderPage).toBe(2);
    expect(assistantMessage?.orderTotalPages).toBe(4);
  });

  it('collects multiple cancellation selections and asks for review before confirmation', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Review these orders before cancelling.' }));
    const message: any = { role: 'assistant', text: 'Choose placed orders' };
    component.toggleCancellationOrder(message, 2037, true);
    component.toggleCancellationOrder(message, 2038, true);
    expect(message.selectedCancellationOrderIds).toEqual([2037, 2038]);
    component.reviewSelectedCancellations(message);
    expect(assistantService.sendMessage).toHaveBeenCalledWith(
      'Review cancellation for orders #2037, #2038', jasmine.any(String)
    );
  });

  it('shows the date under the clock only for authenticated customers', () => {
    component.isOpen = true;
    component.isAuthenticated = false;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-clock strong')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.chat-clock small')).toBeNull();
    component.isAuthenticated = true;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-clock small')).toBeTruthy();
  });


  it('shows order controls only for customer accounts, not seller or admin accounts', () => {
    component.isOpen = true;
    authService.authState$.next('seller');
    fixture.detectChanges();
    expect(component.isCustomerAccount).toBeFalse();
    expect(fixture.nativeElement.querySelector('.chat-order-tools')).toBeNull();
    expect(fixture.nativeElement.querySelector('.chat-primary-nav')).toBeTruthy();
    authService.authState$.next('admin');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-order-tools')).toBeNull();
    authService.authState$.next('user');
    fixture.detectChanges();
    expect(component.isCustomerAccount).toBeTrue();
    expect(fixture.nativeElement.querySelector('.chat-order-tools')).toBeTruthy();
  });

  it('submits order search as a natural-language assistant request', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Matching orders:' }));
    authService.authState$.next('user');
    component.orderSearchTerm = 'Gaming Laptop Silver';
    component.searchOrders();
    expect(assistantService.sendMessage).toHaveBeenCalledWith(
      'Search my orders for Gaming Laptop Silver', jasmine.any(String)
    );
  });

  it('keeps each order card pagination tied to the query that produced that result', () => {
    assistantService.sendMessage.and.returnValue(of({
      response: 'Placed orders:\n[ORDER_CARDS]\nOrder #2037 | Status: placed | Total: ₹21,000\n[/ORDER_CARDS]\n[ORDER_PAGINATION:1:3]'
    }));
    authService.authState$.next('user');
    component.showOrders('placed');
    const placedResult = component.messages.find(message => message.role === 'assistant')!;
    expect(placedResult.orderQuery).toBe('Show my placed orders');

    component.showOrders('cancelled');
    component.showOrderPage(2, placedResult);
    expect(assistantService.sendMessage.calls.mostRecent().args[0]).toBe('Show my placed orders page 2');
  });

  it('routes persistent navigation to existing pages and blocks shopper routes for non-customers', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));
    component.navigateChat('/search');
    expect(navigateSpy).toHaveBeenCalledWith(['/search']);
    navigateSpy.calls.reset();
    component.navigateChat('/orders');
    expect(navigateSpy).not.toHaveBeenCalled();
    authService.authState$.next('user');
    component.navigateChat('/orders');
    expect(navigateSpy).toHaveBeenCalledWith(['/orders']);
  });


  it('requires an explicit Apply filter action and keeps search combined with the selected status', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Your cancelled orders:' }));
    authService.authState$.next('user');
    component.onOrderStatusChange('cancelled');
    expect(assistantService.sendMessage).not.toHaveBeenCalled();
    component.applyOrderFilters();
    expect(assistantService.sendMessage).toHaveBeenCalledWith(
      'Show my cancelled orders', jasmine.any(String)
    );

    assistantService.sendMessage.calls.reset();
    component.orderStatusFilter = 'cancelled';
    component.orderSearchTerm = '2038';
    component.searchOrders();
    expect(assistantService.sendMessage).toHaveBeenCalledWith(
      'Search my cancelled orders for 2038', jasmine.any(String)
    );
  });

  it('renders a prominent order search field, explicit filter button and legacy shortcuts', () => {
    authService.authState$.next('user');
    component.isOpen = true;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#chat-order-search-input')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.chat-order-apply')?.textContent).toContain('Apply filter');
    expect(fixture.nativeElement.querySelector('.order-assistant-shortcuts')?.textContent).toContain('Track');
    expect(fixture.nativeElement.querySelector('.order-assistant-shortcuts')?.textContent).toContain('Latest');
  });

});