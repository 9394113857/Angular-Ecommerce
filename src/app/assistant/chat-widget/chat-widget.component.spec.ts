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
  let scheduledFrames: FrameRequestCallback[];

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
      actions: [
        { label: 'Browse all products', message: 'Show me all products' }
      ]
    }]
  };

  beforeEach(() => {
    assistantService = jasmine.createSpyObj<AssistantService>(
      'AssistantService',
      ['sendMessage', 'getWelcome']
    );
    assistantService.getWelcome.and.returnValue(of(guestWelcome));
    scheduledFrames = [];
    spyOn(window, 'requestAnimationFrame').and.callFake((callback: FrameRequestCallback) => {
      scheduledFrames.push(callback);
      return scheduledFrames.length;
    });

    TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule],
      declarations: [ChatWidgetComponent],
      providers: [{ provide: AssistantService, useValue: assistantService }]
    });

    fixture = TestBed.createComponent(ChatWidgetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.isOpen = true;
    fixture.detectChanges();
  });

  function flushScheduledScrolls(): void {
    fixture.detectChanges();
    scheduledFrames.splice(0).forEach((callback) => callback(0));
  }

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads a guest welcome without account-only quick actions', () => {
    component.isOpen = false;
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
      greeting: 'Hey Maya! Welcome back. I noticed 2 item(s) in your cart.',
      cart_status: 'has_items',
      cart_item_count: 1,
      cart_quantity: 2,
      suggestions: [
        { title: 'Discover', actions: [{ label: 'Browse products', message: 'Show me all products' }] },
        { title: 'My shopping', actions: [{ label: 'View my cart', message: 'Show my cart' }] },
        { title: 'My orders', actions: [{ label: 'Show my orders', message: 'Show my orders' }] }
      ]
    }));

    component.isOpen = false;
    component.toggleChat();

    expect(component.welcomeMessage).toContain('Hey Maya');
    expect(component.welcomeMessage).toContain('2 item(s)');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual([
      'Discover', 'My shopping', 'My orders'
    ]);
  });

  it('falls back to public guest actions if welcome verification fails', () => {
    assistantService.getWelcome.and.returnValue(throwError(() => new Error('Auth unavailable')));

    component.isOpen = false;
    component.toggleChat();

    expect(component.welcomeMessage).toContain('Hello!');
    expect(component.welcomeGroups.map((group) => group.title)).toEqual(['Discover']);
  });

  it('automatically scrolls to the newest user and assistant messages', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Here is your answer.' } as any));
    const body = fixture.nativeElement.querySelector('.chat-body') as HTMLDivElement;
    spyOn(body, 'scrollTo').and.stub();
    Object.defineProperty(body, 'scrollHeight', { configurable: true, value: 720 });

    component.inputMessage = 'Show me products';
    component.sendMessage();
    flushScheduledScrolls();

    expect(assistantService.sendMessage).toHaveBeenCalledWith('Show me products');
    expect((body.scrollTo as jasmine.Spy).calls.mostRecent().args[0]).toEqual({ top: 720, behavior: 'smooth' });
    expect(component.messages.map((message) => message.role)).toEqual(['user', 'assistant']);
  });

  it('automatically scrolls to the assistant error message', () => {
    assistantService.sendMessage.and.returnValue(throwError(() => new Error('network error')));
    const body = fixture.nativeElement.querySelector('.chat-body') as HTMLDivElement;
    spyOn(body, 'scrollTo').and.stub();
    Object.defineProperty(body, 'scrollHeight', { configurable: true, value: 840 });

    component.inputMessage = 'Show my cart';
    component.sendMessage();
    flushScheduledScrolls();

    expect((body.scrollTo as jasmine.Spy).calls.mostRecent().args[0]).toEqual({ top: 840, behavior: 'smooth' });
    expect(component.messages[component.messages.length - 1].text).toContain('trouble connecting');
  });

  it('scrolls to the latest conversation when the chat is opened', () => {
    component.isOpen = false;
    fixture.detectChanges();

    component.messages.push({
      role: 'assistant',
      text: 'Previous conversation',
      timestamp: new Date()
    });
    component.toggleChat();
    fixture.detectChanges();
    const body = fixture.nativeElement.querySelector('.chat-body') as HTMLDivElement;
    spyOn(body, 'scrollTo').and.stub();
    Object.defineProperty(body, 'scrollHeight', { configurable: true, value: 560 });
    flushScheduledScrolls();

    expect((body.scrollTo as jasmine.Spy).calls.mostRecent().args[0]).toEqual({ top: 560, behavior: 'smooth' });
  });
});
