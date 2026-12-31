import { Component, OnDestroy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { AssistantService, WelcomeGroup, ChatProductCard, ChatProductVariant, ConversationSummary } from '../services/assistant.service';
import { CartServiceService } from '../../services/cart-service.service';
import { AuthenticationService } from '../../services/authentication.service';
import { FeedbackPromptService } from '../../feedback/feedback-prompt.service';

type ProductVariant = ChatProductVariant;
interface ProductCard extends ChatProductCard {
  selectedVariant?: ProductVariant;
  selectedQuantity?: number;
  addingToCart?: boolean;
  addedToCart?: boolean;
  requiresLogin?: boolean;
  addError?: string;
}

interface QuickAction {
  label: string;
  route?: string;
  message?: string;
}

interface CancellationOrder {
  orderId: number;
  total: string;
  date?: string;
  items?: string;
}

interface RecentOrder {
  orderId: number;
  status: string;
  total: string;
  date?: string;
  items?: string;
}

interface ChatCartItem {
  cart_item_id?: number;
  product_id: number;
  variant_id: number;
  name: string;
  color: string;
  price: number;
  quantity: number;
}

interface Message {
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  products?: ProductCard[];
  relatedProducts?: ProductCard[];
  relatedExpanded?: boolean;
  showLoginButton?: boolean;
  quickActions?: QuickAction[];
  cancellationOrders?: CancellationOrder[];
  cancellationOrderId?: number;
  cancellationOrderIds?: number[];
  selectedCancellationOrderIds?: number[];
  recentOrders?: RecentOrder[];
  orderQuery?: string;
  orderPage?: number;
  orderTotalPages?: number;
  showCartControls?: boolean;
  cartItems?: ChatCartItem[];
  cartLoading?: boolean;
  cartBusyItemId?: number | null;
  cartActionError?: string;
  followUpSuggestions?: Array<{ label: string; message: string }>;
  retryMessage?: string;
  retryDisplayText?: string;
  createdOrderId?: number;
  // Internal routing metadata retained for QA/debugging; never rendered in customer chat.
  intentDiagnostics?: { intent?: string; confidence?: number; modelVersion?: string; detectionSource?: string };
}

@Component({
  selector: 'app-chat-widget',
  templateUrl: './chat-widget.component.html',
  styleUrls: ['./chat-widget.component.css']
})
export class ChatWidgetComponent implements OnDestroy {
  currentChatTime = new Date();
  private readonly clockTimer = window.setInterval(() => { this.currentChatTime = new Date(); }, 1000);
  orderStatusFilter = '';
  orderSearchTerm = '';

  get isCustomerAccount(): boolean {
    return this.authService.authState$.value === 'user';
  }

  private readonly guestConversationStorageKey = 'assistant_guest_conversation_id';
  private readonly authenticatedConversationStoragePrefix = 'assistant_authenticated_conversation_id';
  private conversationId = '';
  private currentConversationIdentityScope = '';
  private conversationIdentityGeneration = 0;
  isOpen = false;
  inputMessage = '';
  messages: Message[] = [];
  loading = false;
  welcomeLoading = false;
  isAuthenticated = false;
  welcomeMessage = 'Hello! 👋 Welcome to our store. I can help you discover products, explore categories, and find options that fit your budget.';
  welcomeGroups: WelcomeGroup[] = this.guestWelcomeGroups();
  copiedMessageIndex: number | null = null;
  highlightedOrderId: number | null = null;
  chatCopied = false;
  showLoginForm = false;
  showLoginPassword = false;
  loginEmail = '';
  loginPassword = '';
  loginError = '';
  loginLoading = false;
  chatDiscountType: 'percentage' | 'fixed' = 'percentage';
  chatDiscountInput = '';
  chatCartSubtotal = 0;
  chatDiscountLoading = false;
  chatDiscountError = '';
  showChatDiscountCalculator = false;
  historyOpen = false;
  historyLoading = false;
  historyError = '';
  historyPrompt = false;
  historyItems: ConversationSummary[] = [];
  historyCursor: string | null = null;
  historyHasMore = false;
  messageCursor: string | null = null;
  messageHasMore = false;
  messageLoadingMore = false;
  private readonly guestConversationTokenStorageKey = 'assistant_guest_conversation_token';

  get canUseConversationHistory(): boolean {
    return !this.isAuthenticated || this.authService.authState$.value === 'user';
  }

  get chatEstimatedDiscount(): number {
    const entered = Math.max(0, Number(this.chatDiscountInput) || 0);
    const requested = this.chatDiscountType === 'percentage' ? this.chatCartSubtotal * Math.min(entered, 100) / 100 : entered;
    return Math.min(this.chatCartSubtotal, requested);
  }

  get chatEstimatedPayable(): number {
    return Math.max(0, this.chatCartSubtotal - this.chatEstimatedDiscount);
  }

  refreshChatDiscountCart(): void {
    if (!this.isAuthenticated) { this.chatCartSubtotal = 0; return; }
    this.chatDiscountLoading = true;
    this.chatDiscountError = '';
    this.cartService.getCart().subscribe({
      next: items => {
        this.chatCartSubtotal = (items || []).reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
        this.chatDiscountLoading = false;
      },
      error: () => { this.chatDiscountError = 'Could not load your cart subtotal. Please retry.'; this.chatDiscountLoading = false; }
    });
  }

  toggleChatDiscountCalculator(): void {
    this.showChatDiscountCalculator = !this.showChatDiscountCalculator;
    if (this.showChatDiscountCalculator && this.isAuthenticated) {
      this.refreshChatDiscountCart();
    }
  }

  hideChatDiscountCalculator(): void {
    this.showChatDiscountCalculator = false;
  }

  resetChatDiscountCalculator(): void {
    this.chatDiscountType = 'percentage';
    this.chatDiscountInput = '';
    this.refreshChatDiscountCart();
  }

  formatChatCurrency(value: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);
  }

  ngOnDestroy(): void { window.clearInterval(this.clockTimer); }

  constructor(
    private assistantService: AssistantService,
    private cartService: CartServiceService,
    private router: Router,
    private authService: AuthenticationService,
    private feedbackPrompt: FeedbackPromptService
  ) {
    // Initialize identity from the already-restored auth state before subscribing.
    // The subscription emits synchronously; starting as a guest here would replace
    // the authenticated conversation ID on every page refresh.
    this.isAuthenticated = this.authService.authState$.value !== 'default';
    this.conversationId = this.createInitialConversationId();
    this.currentConversationIdentityScope = this.isAuthenticated
      ? this.getAuthenticatedConversationStorageKey()
      : 'guest';

    this.authService.authState$.subscribe((state) => {
      const authenticated = state !== 'default';
      const nextIdentityScope = authenticated
        ? this.getAuthenticatedConversationStorageKey()
        : 'guest';
      if (this.isAuthenticated === authenticated &&
          this.currentConversationIdentityScope === nextIdentityScope) {
        return;
      }

      // A conversation belongs to the previous identity. Clear it when the
      // account changes so private order/cart details are not left on screen.
      this.conversationIdentityGeneration += 1;
      this.isAuthenticated = authenticated;
      this.currentConversationIdentityScope = nextIdentityScope;
      this.chatDiscountInput = '';
      this.chatDiscountType = 'percentage';
      this.messages = [];
      this.historyOpen = false;
      this.historyItems = [];
      this.historyCursor = null;
      this.historyHasMore = false;
      this.historyPrompt = false;
      this.historyError = '';
      this.historyLoading = false;
      this.welcomeLoading = false;
      this.messageLoadingMore = false;
      this.messageCursor = null;
      this.messageHasMore = false;
      if (authenticated) {
        this.clearStoredGuestConversationId();
        this.conversationId = this.getOrCreateAuthenticatedConversationId();
      } else {
        this.clearStoredAuthenticatedConversationId();
        this.conversationId = this.createConversationId();
        this.persistGuestConversationId(this.conversationId);
      }
      this.loading = false;
      this.showLoginForm = false;
      this.showLoginPassword = false;
      this.loginPassword = '';
      this.loginError = '';

      if (this.isOpen) {
        if (this.showChatDiscountCalculator && authenticated) this.refreshChatDiscountCart();
        this.loadWelcome();
      } else if (!authenticated) {
        this.welcomeGroups = this.guestWelcomeGroups();
      }
    });

    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) this.consumeCreatedOrderNotice();
    });
    this.consumeCreatedOrderNotice();
  }

  private consumeCreatedOrderNotice(): void {
    let notice: { orderId?: number; createdAt?: number } | null = null;
    try {
      if (typeof sessionStorage !== 'undefined') {
        const raw = sessionStorage.getItem('assistant_recent_order_created');
        if (raw) {
          notice = JSON.parse(raw);
          sessionStorage.removeItem('assistant_recent_order_created');
        }
      }
    } catch {
      // Restricted browser contexts may block sessionStorage; router state is the fallback.
    }
    if (!notice) {
      const navigationState = this.router.getCurrentNavigation()?.extras.state || window.history.state;
      const stateOrderId = Number(navigationState?.createdOrderId);
      if (Number.isInteger(stateOrderId) && stateOrderId > 0) {
        notice = {
          orderId: stateOrderId,
          createdAt: Number(navigationState?.createdAt || Date.now())
        };
      }
    }
    if (!notice) return;
    const orderId = Number(notice.orderId);
    const createdAt = Number(notice.createdAt || 0);
    if (!Number.isInteger(orderId) || orderId <= 0 || !createdAt || Date.now() - createdAt > 60000) return;
    try {
      this.messages.push({
        role: 'assistant',
        text: 'Your order has been placed successfully.',
        timestamp: new Date(),
        createdOrderId: orderId,
        quickActions: [
          { label: 'View Recent Orders', message: 'Show me my recent orders' },
          { label: 'Open Orders Page', route: '/orders' }
        ]
      });
      this.highlightRecentOrder(orderId);
    } catch {
      // A malformed optional notice must not interrupt chat initialization.
    }
  }

  toggleChat(): void {
    this.isOpen = !this.isOpen;
    if (this.isOpen) {
      if (this.showChatDiscountCalculator && this.isAuthenticated) this.refreshChatDiscountCart();
      if (this.messages.length === 0) this.loadWelcome();
    } else {
      this.showChatDiscountCalculator = false;
    }
  }

  private createInitialConversationId(): string {
    if (this.isAuthenticated) return this.getOrCreateAuthenticatedConversationId();

    if (typeof sessionStorage !== 'undefined') {
      try {
        const storedId = sessionStorage.getItem(this.guestConversationStorageKey);
        if (storedId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storedId)) {
          return storedId;
        }
      } catch {
        // Storage may be unavailable in restricted browser contexts; use an in-memory ID.
      }
    }

    const conversationId = this.createConversationId();
    this.persistGuestConversationId(conversationId);
    return conversationId;
  }

  private getAuthenticatedConversationStorageKey(): string {
    const role = this.authService.authState$.value;
    let identity = 'unknown';
    try {
      if (role === 'user') {
        const storedUser = localStorage.getItem('userLoggedIn');
        const parsedUser = storedUser ? JSON.parse(storedUser) : null;
        identity = parsedUser?.id != null ? String(parsedUser.id) : 'user';
      } else if (role === 'seller') {
        identity = localStorage.getItem('sellerLoggedIn') || 'seller';
      } else if (role === 'admin') {
        identity = localStorage.getItem('adminLoggedIn') || 'admin';
      }
    } catch {
      identity = role;
    }
    return `${this.authenticatedConversationStoragePrefix}:${role}:${identity}`;
  }

  private getOrCreateAuthenticatedConversationId(): string {
    const storageKey = this.getAuthenticatedConversationStorageKey();
    if (typeof sessionStorage !== 'undefined') {
      try {
        const storedId = sessionStorage.getItem(storageKey);
        if (storedId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storedId)) {
          return storedId;
        }
      } catch {
        // Fall back to an in-memory ID if session storage is unavailable.
      }
    }
    const conversationId = this.createConversationId();
    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem(storageKey, conversationId);
      } catch {
        // The chat remains usable without browser storage.
      }
    }
    return conversationId;
  }

  private clearStoredAuthenticatedConversationId(): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      const prefix = `${this.authenticatedConversationStoragePrefix}:`;
      for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
        const key = sessionStorage.key(index);
        if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore storage cleanup failures; the backend still scopes by verified user ID.
    }
  }

  private persistGuestConversationId(conversationId: string): void {
    if (this.isAuthenticated || typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(this.guestConversationStorageKey, conversationId);
    } catch {
      // The chat remains usable for this page even when session storage is unavailable.
    }
  }

  private clearStoredGuestConversationId(): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.removeItem(this.guestConversationStorageKey);
    } catch {
      // Ignore storage cleanup failures; authenticated requests use a fresh in-memory ID.
    }
  }

  private createConversationId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    // Keep the fallback UUID-compatible because the backend validates conversation IDs.
    const bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let index = 0; index < bytes.length; index += 1) {
        bytes[index] = Math.floor(Math.random() * 256);
      }
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  private guestWelcomeGroups(): WelcomeGroup[] {
    return [{
      title: 'Discover',
      actions: [
        { label: 'Browse all products', message: 'Show me all products' },
        { label: 'Explore categories', message: 'Show me product categories' },
        { label: 'Explore laptops', message: 'Show me laptops' },
        { label: 'Find affordable products', message: 'Find affordable products' }
      ]
    }];
  }

  private loadWelcome(): void {
    const requestGeneration = this.conversationIdentityGeneration;
    this.welcomeLoading = true;
    this.assistantService.getWelcome().subscribe({
      next: (welcome) => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.isAuthenticated = welcome.authenticated;
        if (welcome.session_expired) {
          this.authService.clearAuthSession();
        }
        this.welcomeMessage = welcome.greeting || this.welcomeMessage;
        const groups = welcome.suggestions?.length
          ? welcome.suggestions
          : this.guestWelcomeGroups();

        if (welcome.authenticated && welcome.cart_status === 'empty') {
          const name = welcome.display_name ? `Hey ${welcome.display_name}! 👋 ` : 'Welcome back! ';
          this.welcomeMessage = `${name}Your cart is currently empty. Let’s find something you’ll love.`;
          this.welcomeGroups = this.withoutCartActions(groups);
        } else if (welcome.authenticated && welcome.cart_status !== 'has_items') {
          if (welcome.cart_status === 'unavailable') {
            this.welcomeMessage = `${welcome.greeting || 'Welcome back!'} I couldn’t check your cart right now, but you can still explore products.`;
          }
          this.welcomeGroups = this.withoutCartActions(groups);
        } else {
          this.welcomeGroups = groups;
        }

        this.welcomeLoading = false;
      },
      error: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.isAuthenticated = false;
        this.welcomeMessage =
          'Hello! 👋 Welcome to our store. I can help you discover products, explore categories, and find options that fit your budget.';
        this.welcomeGroups = this.guestWelcomeGroups();
        this.welcomeLoading = false;
      }
    });
  }

  private withoutCartActions(groups: WelcomeGroup[]): WelcomeGroup[] {
    return groups
      .map((group) => ({
        ...group,
        actions: group.actions.filter((action) =>
          !/cart|checkout/i.test(`${action.label} ${action.message}`)
        )
      }))
      .filter((group) => group.actions.length > 0);
  }

  openLoginForm(): void {
    this.showLoginForm = true;
    this.showLoginPassword = false;
    this.loginError = '';
  }

  toggleLoginPassword(): void {
    this.showLoginPassword = !this.showLoginPassword;
  }

  closeLoginForm(): void {
    this.showLoginForm = false;
    this.showLoginPassword = false;
    this.loginPassword = '';
    this.loginError = '';
  }

  loginFromChat(): void {
    const email = this.loginEmail.trim();
    const password = this.loginPassword;

    if (!email || !password || this.loginLoading) {
      return;
    }

    this.loginLoading = true;
    this.loginError = '';

    this.authService.loginUser({ email, password }).subscribe({
      next: (response) => {
        const loginConversationId = this.conversationId;
        this.authService.storeAuthSession(response);
        if (response?.role !== 'seller' && response?.role !== 'admin') {
          this.feedbackPrompt.requestPrompt('chatbot', 'login_success', loginConversationId);
        }
        this.loginEmail = '';
        this.loginPassword = '';
        this.showLoginForm = false;
        this.showLoginPassword = false;
        this.loginLoading = false;
      },
      error: (error) => {
        this.loginError =
          error?.error?.message || 'Invalid email or password. Please try again.';
        this.loginLoading = false;
      }
    });
  }

  logoutFromChat(): void {
    // Chat logout must not navigate the website away from its current page.
    this.authService.logout(false);
  }

  sendSuggestion(message: string): void {
    this.inputMessage = message;
    this.sendMessage();
  }

  sendMessage(messageOverride?: string, displayText?: string): void {
    const message = (messageOverride ?? this.inputMessage).trim();
    if (!message || this.loading) {
      return;
    }

    const orderFilterMatch = message.match(/\b(placed|cancelled|canceled|processing|shipped|delivered|failed)\s+orders?\b/i);
    if (orderFilterMatch) {
      this.orderStatusFilter = orderFilterMatch[1].toLowerCase() === 'canceled'
        ? 'cancelled' : orderFilterMatch[1].toLowerCase();
    } else if (/\borders?\b/i.test(message) && !/\b(track|tracking|shipping|delivery)\b/i.test(message)) {
      this.orderStatusFilter = '';
    }

    if (!this.conversationId) this.conversationId = this.createConversationId();
    this.messages.push({ role: 'user', text: displayText || message, timestamp: new Date() });
    this.inputMessage = '';

    const explicitLoginRequest =
      /^(?:please\s+)?(?:login|log\s*in|sign\s*in|signin|show\s+(?:me\s+)?login|open\s+login)(?:\s+now)?[.!?]*$/i.test(message) ||
      /^(?:i\s+(?:want|need)\s+to\s+(?:login|log\s*in|sign\s*in)|please\s+(?:login|log\s*in|sign\s*in)|can\s+you\s+(?:show|open)\s+(?:the\s+)?login)(?:\s+now)?[.!?]*$/i.test(message);
    if (explicitLoginRequest) {
      const alreadyAuthenticated = this.authService.authState$.value !== 'default';
      this.messages.push({
        role: 'assistant',
        text: alreadyAuthenticated
          ? "You're already logged in. I can help you continue shopping."
          : 'Sure! Please use the Login now button to sign in. You can continue browsing as a guest.',
        timestamp: new Date(),
        showLoginButton: !alreadyAuthenticated
      });
      return;
    }

    if (/\b(?:skip|no thanks|not now|don't|do not)\b.*\bfeedback\b/i.test(message)) {
      this.feedbackPrompt.dismissPrompt('recommendation_feedback');
      this.messages.push({
        role: 'assistant',
        text: 'No problem — feedback is optional. We can keep shopping.',
        timestamp: new Date()
      });
      return;
    }

    if (
      /\b(?:give|leave|share|submit|provide)\s+feedback\b|\brate (?:this|the) recommendation\b|\breview this recommendation\b/i.test(message)
    ) {
      this.feedbackPrompt.requestPrompt('chatbot', 'recommendation_feedback', this.conversationId);
      this.messages.push({
        role: 'assistant',
        text: 'Absolutely. You can rate this recommendation and optionally leave a comment in the feedback form.',
        timestamp: new Date()
      });
      return;
    }

    this.loading = true;

    const requestGeneration = this.conversationIdentityGeneration;
    const guestToken = !this.isAuthenticated ? this.getStoredGuestConversationToken() : undefined;
    const chatRequest = guestToken
      ? this.assistantService.sendMessage(message, this.conversationId, guestToken)
      : this.assistantService.sendMessage(message, this.conversationId);
    chatRequest.subscribe({
      next: (response) => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        if (response.conversation_id) {
          this.conversationId = response.conversation_id;
          if (this.isAuthenticated) {
            const storageKey = this.getAuthenticatedConversationStorageKey();
            try { sessionStorage.setItem(storageKey, this.conversationId); } catch { /* storage unavailable */ }
          } else {
            this.persistGuestConversationId(this.conversationId);
          }
        }
        const assistantMessage = this.createAssistantMessage(
          response.response,
          response.products,
          response.related_products,
          response.follow_up_suggestions,
          {
            intent: response.intent,
            confidence: response.confidence,
            modelVersion: response.model_version,
            detectionSource: response.detection_source
          }
        );
        assistantMessage.orderQuery = message;
        this.messages.push(assistantMessage);
        if (assistantMessage.recentOrders?.length) {
          this.highlightRecentOrder(assistantMessage.recentOrders[0].orderId);
        }

        const responseText = assistantMessage.text.toLowerCase();
        if (/cancelled successfully/.test(responseText)) {
          this.feedbackPrompt.requestPrompt('chatbot', 'order_cancelled', this.conversationId);
        }
        const trackingRequest = /\b(track|tracking|where is my order|parcel|package|shipment)\b/i.test(message);
        const trackingSucceeded = /shipped|dispatched|out for delivery|delivered|in transit|tracking details|current location|expected delivery|order status|being processed/i.test(responseText);
        const trackingFailed = /not found|couldn['’]t|could not|unable|no orders|no order|not available|no tracking|reliable reference/i.test(responseText);
        if (trackingRequest && trackingSucceeded && !trackingFailed && !assistantMessage.showLoginButton) {
          this.feedbackPrompt.requestPrompt('chatbot', 'order_tracking_completed', this.conversationId);
        }

        if (assistantMessage.showCartControls) {
          this.loadChatCart(assistantMessage);
        }
        this.loading = false;
        if (!assistantMessage.showLoginButton && assistantMessage.text !== 'I couldn’t find a response. Please try again.') {
        }
      },
      error: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.messages.push({
          role: 'assistant',
          text: 'I’m having trouble connecting right now. Please try again in a moment.',
          timestamp: new Date(),
          retryMessage: message,
          retryDisplayText: displayText
        });
        this.loading = false;
      }
    });
  }

  async copyMessage(message: Message, index: number): Promise<void> {
    const copied = await this.writeToClipboard(this.messageToMarkdown(message));
    if (copied) {
      this.copiedMessageIndex = index;
      window.setTimeout(() => {
        if (this.copiedMessageIndex === index) {
          this.copiedMessageIndex = null;
        }
      }, 1800);
    }
  }

  async copyConversation(): Promise<void> {
    if (!this.messages.length) {
      return;
    }
    const markdown = this.messages
      .map((message) => this.messageToMarkdown(message))
      .join("\n\n---\n\n");
    const copied = await this.writeToClipboard(markdown);
    if (copied) {
      this.chatCopied = true;
      window.setTimeout(() => (this.chatCopied = false), 1800);
    }
  }

  private messageToMarkdown(message: Message): string {
    const heading = message.role === 'user' ? 'You' : 'Shopping Assistant';
    const timestamp = message.timestamp instanceof Date
      ? message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
    const lines = [`**${heading}**${timestamp ? ` · ${timestamp}` : ''}`];
    if (message.text) {
      lines.push(message.text.trim());
    }
    if (message.products?.length) {
      for (const product of message.products) {
        lines.push(`- **${product.name}** — ${this.formatPrice(product.price)}${product.category ? ` · ${product.category}` : ''}`);
      }
    }
    if (message.relatedProducts?.length) {
      lines.push('', '**Optional add-ons you may need**');
      for (const product of message.relatedProducts) {
        lines.push(`- **${product.name}** — ${this.formatPrice(product.price)}${product.category ? ` · ${product.category}` : ''}`);
      }
    }
    return lines.join("\n");
  }


  private getStoredGuestConversationToken(): string | undefined {
    if (typeof sessionStorage === 'undefined' || this.isAuthenticated) return undefined;
    try {
      return sessionStorage.getItem(this.guestConversationTokenStorageKey) || undefined;
    } catch {
      return undefined;
    }
  }

  openConversationHistory(): void {
    this.historyOpen = true;
    this.historyError = '';
    if (!this.isAuthenticated && !this.getStoredGuestConversationToken()) {
      this.historyItems = [];
      this.historyPrompt = this.messages.length > 0;
      if (!this.historyPrompt) {
        this.enableGuestHistory();
      }
      return;
    }
    this.historyPrompt = false;
    this.loadConversationHistory();
  }

  enableGuestHistory(): void {
    if (this.isAuthenticated || this.historyLoading) return;
    const requestGeneration = this.conversationIdentityGeneration;
    this.historyLoading = true;
    this.historyError = '';
    this.assistantService.createGuestConversationOwner().subscribe({
      next: (response) => {
        if (requestGeneration !== this.conversationIdentityGeneration || this.isAuthenticated) return;
        try {
          sessionStorage.setItem(this.guestConversationTokenStorageKey, response.guest_token);
        } catch {
          this.historyError = 'Your browser could not securely retain the guest history credential. Please allow session storage and retry.';
          this.historyLoading = false;
          return;
        }
        // A legacy guest conversation cannot be claimed using its UUID alone.
        // Start a fresh, credential-owned conversation and leave the old row untouched.
        this.conversationId = this.createConversationId();
        this.persistGuestConversationId(this.conversationId);
        this.messages = [];
        this.messageCursor = null;
        this.messageHasMore = false;
        this.historyPrompt = false;
        this.historyLoading = false;
        this.loadConversationHistory();
      },
      error: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.historyError = 'Guest history could not be enabled. Please try again.';
        this.historyLoading = false;
      }
    });
  }

  private loadConversationHistory(cursor?: string): void {
    const requestGeneration = this.conversationIdentityGeneration;
    this.historyLoading = true;
    this.historyError = '';
    const guestToken = !this.isAuthenticated ? this.getStoredGuestConversationToken() : undefined;
    this.assistantService.getConversations(guestToken, 20, cursor).subscribe({
      next: (response) => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.historyItems = cursor
          ? [...this.historyItems, ...(response.conversations || [])]
          : (response.conversations || []);
        this.historyCursor = response.next_cursor;
        this.historyHasMore = response.has_more;
        this.historyLoading = false;
      },
      error: (error) => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.historyLoading = false;
        if (error?.status === 401 && !this.isAuthenticated && typeof sessionStorage !== 'undefined') {
          try { sessionStorage.removeItem(this.guestConversationTokenStorageKey); } catch { /* storage unavailable */ }
          this.historyPrompt = true;
        }
        this.historyError = 'Conversation history could not be loaded. Please try again.';
      }
    });
  }

  loadMoreConversationHistory(): void {
    if (!this.historyLoading && this.historyHasMore && this.historyCursor) {
      this.loadConversationHistory(this.historyCursor);
    }
  }

  openSavedConversation(item: ConversationSummary): void {
    const requestGeneration = this.conversationIdentityGeneration;
    this.historyLoading = true;
    const guestToken = !this.isAuthenticated ? this.getStoredGuestConversationToken() : undefined;
    this.assistantService.getConversationMessages(item.conversation_id, guestToken).subscribe({
      next: (response) => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.conversationId = response.conversation_id;
        if (this.isAuthenticated) {
          try { sessionStorage.setItem(this.getAuthenticatedConversationStorageKey(), this.conversationId); } catch { /* storage unavailable */ }
        } else {
          this.persistGuestConversationId(this.conversationId);
        }
        this.messages = response.messages.map((message) => ({
          role: message.role,
          text: message.message,
          timestamp: message.created_at ? new Date(message.created_at) : new Date()
        }));
        this.messageCursor = response.next_cursor;
        this.messageHasMore = response.has_more;
        this.historyOpen = false;
        this.historyLoading = false;
      },
      error: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.historyError = 'That conversation could not be opened.';
        this.historyLoading = false;
      }
    });
  }

  loadOlderConversationMessages(): void {
    if (!this.messageHasMore || !this.messageCursor || this.messageLoadingMore) return;
    const requestGeneration = this.conversationIdentityGeneration;
    this.messageLoadingMore = true;
    const guestToken = !this.isAuthenticated ? this.getStoredGuestConversationToken() : undefined;
    this.assistantService.getConversationMessages(this.conversationId, guestToken, this.messageCursor).subscribe({
      next: (response) => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        const olderMessages = response.messages.map((message) => ({
          role: message.role,
          text: message.message,
          timestamp: message.created_at ? new Date(message.created_at) : new Date()
        }));
        this.messages = [...olderMessages, ...this.messages];
        this.messageCursor = response.next_cursor;
        this.messageHasMore = response.has_more;
        this.messageLoadingMore = false;
      },
      error: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.messageLoadingMore = false;
        this.historyError = 'Older messages could not be loaded.';
      }
    });
  }

  renameSavedConversation(item: ConversationSummary): void {
    const requestGeneration = this.conversationIdentityGeneration;
    const title = window.prompt('Rename conversation', item.title);
    if (!title || !title.trim() || title.trim() === item.title) return;
    const guestToken = !this.isAuthenticated ? this.getStoredGuestConversationToken() : undefined;
    this.assistantService.renameConversation(item.conversation_id, title.trim(), guestToken).subscribe({
      next: (response) => {
        if (requestGeneration !== this.conversationIdentityGeneration) return; item.title = response.title; },
      error: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.historyError = 'Conversation could not be renamed.';
      }
    });
  }

  archiveSavedConversation(item: ConversationSummary): void {
    const requestGeneration = this.conversationIdentityGeneration;
    const guestToken = !this.isAuthenticated ? this.getStoredGuestConversationToken() : undefined;
    this.assistantService.archiveConversation(item.conversation_id, guestToken).subscribe({
      next: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        item.archived = true;
      },
      error: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.historyError = 'Conversation could not be archived.';
      }
    });
  }

  restoreSavedConversation(item: ConversationSummary): void {
    const requestGeneration = this.conversationIdentityGeneration;
    const guestToken = !this.isAuthenticated ? this.getStoredGuestConversationToken() : undefined;
    this.assistantService.restoreConversation(item.conversation_id, guestToken).subscribe({
      next: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        item.archived = false;
      },
      error: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.historyError = 'Conversation could not be restored.';
      }
    });
  }

  deleteSavedConversation(item: ConversationSummary): void {
    if (!window.confirm('Delete this conversation from your history?')) return;
    const requestGeneration = this.conversationIdentityGeneration;
    const guestToken = !this.isAuthenticated ? this.getStoredGuestConversationToken() : undefined;
    this.assistantService.deleteConversation(item.conversation_id, guestToken).subscribe({
      next: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.historyItems = this.historyItems.filter(row => row.conversation_id !== item.conversation_id);
      },
      error: () => {
        if (requestGeneration !== this.conversationIdentityGeneration) return;
        this.historyError = 'Conversation could not be deleted.';
      }
    });
  }

  startNewConversation(): void {
    this.conversationId = this.createConversationId();
    if (this.isAuthenticated) {
      try { sessionStorage.setItem(this.getAuthenticatedConversationStorageKey(), this.conversationId); } catch { /* storage unavailable */ }
    } else {
      this.persistGuestConversationId(this.conversationId);
    }
    this.messages = [];
    this.messageCursor = null;
    this.messageHasMore = false;
    this.historyOpen = false;
    this.historyPrompt = false;
    this.inputMessage = '';
  }

  private async writeToClipboard(value: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return true;
      }
      const textArea = document.createElement('textarea');
      textArea.value = value;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textArea);
      return copied;
    } catch {
      return false;
    }
  }

  formatPrice(price: string | number): string {
    const normalizedPrice = String(price).replace(/[^\d.-]/g, '');
    if (!normalizedPrice) {
      return String(price);
    }
    const amount = Number(normalizedPrice);
    if (!Number.isFinite(amount)) {
      return String(price);
    }
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: Number.isInteger(amount) ? 0 : 2
    }).format(amount);
  }

  isVariantAvailable(variant: ProductVariant): boolean {
    return typeof variant.stock === 'number' && variant.stock > 0;
  }

  hasAvailableVariants(product: ProductCard): boolean {
    return product.variants?.some((variant) => this.isVariantAvailable(variant)) ?? false;
  }

  selectVariant(product: ProductCard, variant: ProductVariant): void {
    if (!this.isVariantAvailable(variant)) {
      return;
    }
    product.selectedVariant = variant;
    product.selectedQuantity = 1;
    product.addedToCart = false;
    product.requiresLogin = false;
    product.addError = undefined;
  }

  changeQuantity(product: ProductCard, delta: number): void {
    if (!product.selectedVariant || !product.selectedQuantity) {
      return;
    }
    const stock = product.selectedVariant.stock ?? 0;
    product.selectedQuantity = Math.max(1, Math.min(stock, product.selectedQuantity + delta));
  }

  confirmAddToCart(product: ProductCard): void {
    const variant = product.selectedVariant;
    const quantity = product.selectedQuantity ?? 1;
    const token = localStorage.getItem('token')?.trim();

    if (!token || token === 'null' || token === 'undefined') {
      product.requiresLogin = true;
      return;
    }
    if (!variant || !this.isVariantAvailable(variant) || quantity < 1 ||
        quantity > (variant.stock ?? 0)) {
      product.addError = 'Please select an available colour and valid quantity.';
      return;
    }

    const productId = Number(product.product_id);
    const variantId = Number(variant.variant_id);
    const price = Number(String(product.price).replace(/[^\d.-]/g, ''));
    if (!Number.isInteger(productId) || !Number.isInteger(variantId) || !Number.isFinite(price)) {
      product.addError = 'Product information is incomplete. Please refresh the product list and try again.';
      return;
    }

    product.addingToCart = true;
    product.addError = undefined;
    product.requiresLogin = false;
    this.cartService.addToCart({
      product_id: productId,
      variant_id: variantId,
      name: product.name,
      color: variant.color,
      price,
      quantity
    }).subscribe({
      next: () => {
        product.addingToCart = false;
        product.addedToCart = true;
        this.feedbackPrompt.requestPrompt('chatbot', 'product_added_to_cart', this.conversationId);
        this.cartService.getCart().subscribe({
          next: (items) => this.cartService.cartChanged.emit((items || []).length),
          error: () => {
            // The add request succeeded; do not guess the cart count if refresh fails.
          }
        });
      },
      error: (error) => {
        product.addingToCart = false;
        if (error?.status === 401 || error?.status === 403) {
          product.requiresLogin = true;
        } else {
          product.addError = error?.error?.message || 'Could not add this item. Please try again.';
        }
      }
    });
  }

  getSelectedTotal(product: ProductCard): string {
    const price = Number(String(product.price).replace(/[^\d.-]/g, ''));
    return this.formatPrice(price * (product.selectedQuantity ?? 1));
  }

  viewCart(): void {
    this.router.navigate(['/cart']);
  }

  proceedToCheckoutFromProduct(product: ProductCard): void {
    if (!product.addedToCart) return;
    this.cartService.getCart().subscribe({
      next: (items) => {
        const ids = (items || []).map(item => Number(item.cart_item_id))
          .filter(id => Number.isInteger(id) && id > 0);
        if (!ids.length) {
          product.addError = 'Your item was added, but the saved cart could not be prepared for checkout. Open View Cart and retry.';
          return;
        }
        this.router.navigate(['/checkout'], { queryParams: { cart_item_ids: ids.join(',') } });
      },
      error: () => {
        product.addError = 'Your item was added, but the cart could not be refreshed. Open View Cart and retry checkout.';
      }
    });
  }

  private loadChatCart(message: Message, clearError = true): void {
    message.cartLoading = true;
    if (clearError) {
      message.cartActionError = undefined;
    }
    this.cartService.getCart().subscribe({
      next: (items) => {
        message.cartItems = (items || []) as ChatCartItem[];
        message.cartLoading = false;
        this.cartService.cartChanged.emit(message.cartItems.length);
      },
      error: () => {
        message.cartItems = undefined;
        message.cartLoading = false;
        message.cartActionError = 'Your cart could not be refreshed. Please try again.';
      }
    });
  }

  getChatCartTotal(message: Message): string {
    const total = (message.cartItems || []).reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
      0
    );
    return this.formatPrice(total);
  }

  changeChatCartQuantity(message: Message, item: ChatCartItem, delta: number): void {
    const itemId = Number(item.cart_item_id);
    const nextQuantity = Number(item.quantity) + delta;
    if (!Number.isInteger(itemId) || itemId <= 0 || message.cartBusyItemId != null ||
        nextQuantity < 1 || !Number.isInteger(nextQuantity)) {
      return;
    }

    message.cartBusyItemId = itemId;
    message.cartActionError = '';
    this.cartService.updateCartItem(itemId, nextQuantity).subscribe({
      next: () => {
        message.cartBusyItemId = null;
        this.feedbackPrompt.requestPrompt('chatbot', 'cart_quantity_updated', this.conversationId);
        this.loadChatCart(message);
      },
      error: (error) => {
        message.cartBusyItemId = null;
        message.cartActionError =
          error?.error?.error || 'Quantity could not be updated. Please try again.';
        this.loadChatCart(message, false);
      }
    });
  }

  removeChatCartItem(message: Message, item: ChatCartItem): void {
    const itemId = Number(item.cart_item_id);
    if (!Number.isInteger(itemId) || itemId <= 0 || message.cartBusyItemId != null) {
      return;
    }
    if (!window.confirm('Remove ' + item.name + ' (' + item.color + ') from your cart?')) {
      return;
    }

    message.cartBusyItemId = itemId;
    message.cartActionError = '';
    this.cartService.removeCartItem(itemId).subscribe({
      next: () => {
        message.cartBusyItemId = null;
        this.feedbackPrompt.requestPrompt('chatbot', 'cart_item_removed', this.conversationId);
        this.loadChatCart(message);
      },
      error: (error) => {
        message.cartBusyItemId = null;
        message.cartActionError =
          error?.error?.error || 'Item could not be removed. Please try again.';
        this.loadChatCart(message, false);
      }
    });
  }

  checkoutFromChat(message: Message): void {
    const selectedIds = (message.cartItems || [])
      .map(item => Number(item.cart_item_id))
      .filter(id => Number.isInteger(id) && id > 0);
    if (!selectedIds.length || message.cartBusyItemId != null) {
      message.cartActionError = 'Add an item to your cart before proceeding to checkout.';
      return;
    }
    // This opens the existing checkout form; it does not place an order.
    this.router.navigate(['/checkout'], {
      queryParams: { cart_item_ids: selectedIds.join(',') }
    });
  }

  openQuickAction(action: QuickAction): void {
    if (action.message?.trim()) {
      this.sendMessage(action.message, action.label);
      return;
    }
    if (action.route) this.router.navigate([action.route]);
  }

  private buildQuickActions(response: string): QuickAction[] {
    const text = (response || '').toLowerCase();
    const actions: QuickAction[] = [];
    if (/cancelled successfully/.test(text)) {
      actions.push({ label: 'View Recent Orders', message: 'Show me my recent orders' });
      actions.push({ label: 'Open Orders Page', route: '/orders' });
      return actions;
    }
    if (/cart|checkout|added to cart/.test(text)) {
      actions.push({ label: 'View Cart', route: '/cart' });
    }
    if (/order|cancel/.test(text)) {
      actions.push({ label: 'My Orders', route: '/orders' });
    }
    if (/product|category|browse|recommend/.test(text)) {
      actions.push({ label: 'Browse Products', route: '/' });
    }
    return actions;
  }

  private highlightRecentOrder(orderId: number): void {
    this.highlightedOrderId = orderId;
    window.setTimeout(() => {
      if (this.highlightedOrderId === orderId) this.highlightedOrderId = null;
    }, 8000);
  }

  viewRecentOrderDetails(orderId: number): void {
    this.sendMessage(`Show order #${orderId} details`, `View Order #${orderId} details`);
  }

  trackRecentOrder(orderId: number): void {
    this.sendMessage(`Track order #${orderId}`, `Track Order #${orderId}`);
  }

  checkRecentOrderPayment(orderId: number): void {
    this.sendMessage(`What is the payment status of order #${orderId}?`, `Payment status · Order #${orderId}`);
  }

  cancelRecentOrder(orderId: number): void {
    this.sendMessage(`Cancel order #${orderId}`, `Cancel Order #${orderId}`);
  }

  selectCancellationOrder(orderId: number): void {
    this.sendMessage(`Cancel order #${orderId}`, `Selected Order #${orderId}`);
  }

  toggleCancellationOrder(message: Message, orderId: number, checked: boolean): void {
    const selected = new Set(message.selectedCancellationOrderIds || []);
    if (checked) selected.add(orderId); else selected.delete(orderId);
    message.selectedCancellationOrderIds = Array.from(selected);
  }

  reviewSelectedCancellations(message: Message): void {
    const ids = message.selectedCancellationOrderIds || [];
    if (!ids.length || this.loading) return;
    this.sendMessage(
      `Review cancellation for orders ${ids.map(id => `#${id}`).join(', ')}`,
      `Review ${ids.length} selected cancellation(s)`
    );
  }

  confirmCancellation(orderIds: number | number[]): void {
    const ids = (Array.isArray(orderIds) ? orderIds : [orderIds]).filter(id => Number.isInteger(id) && id > 0);
    if (!ids.length) return;
    const plural = ids.length > 1;
    this.sendMessage(
      plural ? `CONFIRM CANCEL ORDERS ${ids.map(id => `#${id}`).join(',')}` : `CONFIRM CANCEL ORDER #${ids[0]}`,
      plural ? `Confirm cancellation of ${ids.length} orders` : `Confirm cancellation for Order #${ids[0]}`
    );
  }

  keepOrder(orderId: number): void {
    this.messages.push({
      role: 'user',
      text: `Keep Order #${orderId}`,
      timestamp: new Date()
    });
    this.messages.push({
      role: 'assistant',
      text: `No changes made. Order #${orderId} remains unchanged.`,
      timestamp: new Date(),
      quickActions: [{ label: 'View All Orders', route: '/orders' }, { label: 'Home', route: '/' }]
    });
  }

  continueShopping(): void {
    this.router.navigate(['/']);
  }

  openMyOrders(): void {
    this.router.navigate(['/orders']);
  }

  showOrders(status = ''): void {
    this.orderStatusFilter = status;
    this.orderSearchTerm = '';
    const phrase = status ? `Show my ${status} orders` : 'Show my recent orders';
    this.sendMessage(phrase, status ? `${status[0].toUpperCase()}${status.slice(1)} Orders` : 'Recent Orders');
  }

  onOrderStatusChange(status: string): void {
    this.orderStatusFilter = status || '';
  }

  applyOrderFilters(): void {
    if (!this.isCustomerAccount) return;
    if (this.orderSearchTerm.trim()) {
      this.searchOrders();
      return;
    }
    this.showOrders(this.orderStatusFilter);
  }

  searchOrders(): void {
    const query = this.orderSearchTerm.trim();
    if (!query || !this.isCustomerAccount) return;
    const statusPrefix = this.orderStatusFilter ? `${this.orderStatusFilter} ` : '';
    this.sendMessage(`Search my ${statusPrefix}orders for ${query}`, `Search orders: ${query}`);
  }

  clearOrderFilters(): void {
    this.orderSearchTerm = '';
    this.orderStatusFilter = '';
    this.showOrders();
  }

  navigateChat(route: string): void {
    const customerOnlyRoutes = ['/cart', '/checkout', '/orders'];
    if (customerOnlyRoutes.includes(route) && !this.isCustomerAccount) return;
    this.router.navigate([route]);
  }

  showLatestOrder(): void {
    this.sendMessage('Show my latest order details', 'Latest Order');
  }

  showOrderPage(page: number, sourceMessage?: Message): void {
    if (!Number.isInteger(page) || page < 1) return;
    const sourceQuery = sourceMessage?.orderQuery?.trim();
    const status = this.orderStatusFilter;
    const baseQuery = sourceQuery
      ? sourceQuery.replace(/\s+page\s+\d+\s*$/i, '').trim()
      : (status ? `Show my ${status} orders` : 'Show my recent orders');
    this.sendMessage(`${baseQuery} page ${page}`, `Orders · Page ${page}`);
  }

  showCancellationPage(page: number): void {
    if (!Number.isInteger(page) || page < 1) return;
    this.sendMessage(`Cancel my order page ${page}`, `Placed Orders · Page ${page}`);
  }

  viewProductDetails(product: ProductCard): void {
    const productId = Number(product.product_id);
    if (!Number.isInteger(productId) || productId <= 0) {
      this.sendSuggestion(`Show details for ${product.name}`);
      return;
    }
    this.router.navigate(['/product/details', productId]);
  }

  private parseProducts(response: string): ProductCard[] {
    return (response || '')
      .split(/\r?\n/)
      .map((line): ProductCard | null => {
        const pipeMatch = line.match(/^\s*-\s*(.*?)\s*\|\s*Price:\s*(.*?)\s*(?:\|\s*Category:\s*(.*))?$/i);
        const formattedMatch = line.match(
          /^\s*-\s*(?:\*\*)?(.+?)(?:\*\*)?\s*[—–-]\s*(₹[\d,]+(?:\.\d+)?)\s*(?:[·|]\s*(.*))?$/i
        );
        const match = pipeMatch || formattedMatch;
        if (!match) {
          return null;
        }
        const name = match[1].replace(/^\*\*|\*\*$/g, '').trim();
        return {
          product_id: '',
          name,
          price: match[2].trim(),
          category: match[3]?.trim() || undefined,
          variants: []
        };
      })
      .filter((product): product is ProductCard => product !== null);
  }

  toggleRelatedProducts(message: Message): void {
    message.relatedExpanded = !message.relatedExpanded;
  }

  sendFollowUpSuggestion(suggestion: { label: string; message: string }): void {
    if (!suggestion?.message?.trim()) return;
    this.sendMessage(suggestion.message, suggestion.label);
  }

  retryFailedMessage(failedMessage: Message): void {
    if (this.loading || !failedMessage?.retryMessage?.trim()) return;
    const failedIndex = this.messages.indexOf(failedMessage);
    if (failedIndex < 0) return;

    this.messages.splice(failedIndex, 1);
    const precedingMessage = this.messages[failedIndex - 1];
    if (precedingMessage?.role === 'user') {
      this.messages.splice(failedIndex - 1, 1);
    }
    this.sendMessage(failedMessage.retryMessage, failedMessage.retryDisplayText);
  }

  private createAssistantMessage(
    response: string,
    structuredProducts?: ChatProductCard[],
    structuredRelatedProducts?: ChatProductCard[],
    followUpSuggestions?: Array<{ label: string; message: string }>,
    intentDiagnostics?: Message['intentDiagnostics']
  ): Message {
    const uniqueFollowUps = (followUpSuggestions || [])
      .filter((item) => item?.label?.trim() && item?.message?.trim())
      .filter((item, index, items) =>
        items.findIndex((candidate) =>
          candidate.message.trim().toLowerCase() === item.message.trim().toLowerCase()
        ) === index
      )
      .slice(0, 4);
    const marker = '__RELATED_PRODUCTS__';
    const sections = (response || '').split(marker);
    let mainResponse = sections[0].trim();
    const relatedResponse = sections[1] || '';
    const optionsMatch = mainResponse.match(/\[CANCEL_ORDER_OPTIONS\]([\s\S]*?)\[\/CANCEL_ORDER_OPTIONS\]/);
    const cancellationOrders: CancellationOrder[] = optionsMatch
      ? Array.from(optionsMatch[1].matchAll(/Order #([0-9]+) \| Total: ₹([0-9,.]+)(?: \| Date: (.*?))?(?: \| Items: (.*))?/g))
          .map((match) => ({
            orderId: Number(match[1]),
            total: match[2],
            date: match[3]?.trim(),
            items: match[4]?.trim()
          }))
      : [];
    const confirmationMatch = mainResponse.match(/\[CANCEL_ORDER_CONFIRM:([0-9,]+)\]/);
    const cancellationOrderIds = confirmationMatch
      ? confirmationMatch[1].split(',').map(value => Number(value)).filter(value => Number.isInteger(value) && value > 0)
      : [];
    const cancellationOrderId = cancellationOrderIds.length === 1 ? cancellationOrderIds[0] : undefined;
    const orderCardsMatch = mainResponse.match(/\[ORDER_CARDS\]([\s\S]*?)\[\/ORDER_CARDS\]/);
    const paginationMatch = mainResponse.match(/\[ORDER_PAGINATION:(\d+):(\d+)\]/);
    const recentOrders: RecentOrder[] = orderCardsMatch
      ? orderCardsMatch[1].split(/\r?\n/).map(line => {
          const orderId = line.match(/Order #([0-9]+)/i);
          const status = line.match(/\|\s*Status:\s*([^|]+)/i);
          const total = line.match(/\|\s*Total:\s*₹?\s*([0-9,.]+)/i);
          const date = line.match(/\|\s*Date:\s*(.*?)(?=\s*\|\s*Items:|$)/i);
          const items = line.match(/\|\s*Items:\s*(.*)$/i);
          return orderId && status && total ? ({
            orderId: Number(orderId[1]),
            status: status[1].trim().toLowerCase(),
            total: total[1],
            ...(date?.[1] ? { date: date[1].trim() } : {}),
            ...(items?.[1] ? { items: items[1].trim() } : {})
          } as RecentOrder) : null;
        }).filter((order): order is RecentOrder => order !== null)
      : [];
    mainResponse = mainResponse
      .replace(/\[CANCEL_ORDER_OPTIONS\][\s\S]*?\[\/CANCEL_ORDER_OPTIONS\]/, '')
      .replace(/\[CANCEL_ORDER_CONFIRM:[0-9,]+\]/, '')
      .replace(/\[ORDER_CARDS\][\s\S]*?\[\/ORDER_CARDS\]/, '')
      .replace(/\[ORDER_PAGINATION:\d+:\d+\]/, '')
      .trim();
    const products = structuredProducts?.length
      ? structuredProducts as ProductCard[]
      : this.parseProducts(mainResponse);
    const relatedProducts = structuredRelatedProducts?.length
      ? structuredRelatedProducts as ProductCard[]
      : this.parseProducts(relatedResponse);
    const displayResponse = products.length > 0
      ? mainResponse
          .replace(/\\n/g, '\n')
          .split(/\r?\n/)
          .filter((line) => !/^\s*-\s*.+?(?:\s*\|\s*Price:\s*.+|[—–-]\s*₹[\d,]+.*)$/i.test(line))
          .join('\n')
          .trim()
      : mainResponse;

    if (products.length > 0) {
      return {
        role: 'assistant',
        text: displayResponse || 'Here are the products I found for you.',
        timestamp: new Date(),
        products,
        relatedProducts,
        relatedExpanded: false,
        followUpSuggestions: uniqueFollowUps,
        intentDiagnostics,
        quickActions: this.buildQuickActions(mainResponse)
      };
    }
    return {
      role: 'assistant',
      text: mainResponse || 'I couldn’t find a response. Please try again.',
      timestamp: new Date(),
      showLoginButton: /please log in|please login|log in again|login again/i.test(mainResponse),
      cancellationOrders,
      cancellationOrderId,
      cancellationOrderIds,
      recentOrders,
      orderPage: paginationMatch ? Number(paginationMatch[1]) : undefined,
      orderTotalPages: paginationMatch ? Number(paginationMatch[2]) : undefined,
      followUpSuggestions: uniqueFollowUps,
      intentDiagnostics,
      showCartControls: this.authService.authState$.value === 'user' && /\b(cart|checkout)\b/i.test(mainResponse),
      quickActions: this.buildQuickActions(mainResponse)
    };
  }
}
