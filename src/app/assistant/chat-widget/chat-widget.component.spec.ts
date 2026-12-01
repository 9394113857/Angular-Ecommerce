import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { AssistantService } from '../services/assistant.service';
import { ChatWidgetComponent } from './chat-widget.component';

describe('ChatWidgetComponent', () => {
  let component: ChatWidgetComponent;
  let fixture: ComponentFixture<ChatWidgetComponent>;
  let assistantService: jasmine.SpyObj<AssistantService>;
  let scheduledFrames: FrameRequestCallback[];

  beforeEach(() => {
    assistantService = jasmine.createSpyObj<AssistantService>('AssistantService', ['sendMessage']);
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

  it('automatically scrolls to the newest user and assistant messages', () => {
    assistantService.sendMessage.and.returnValue(of({ response: 'Here is your answer.' } as any));
    const body = fixture.nativeElement.querySelector('.chat-body') as HTMLDivElement;
    spyOn(body, 'scrollTo').and.stub();
    Object.defineProperty(body, 'scrollHeight', { configurable: true, value: 720 });

    component.inputMessage = 'Show me products';
    component.sendMessage();
    flushScheduledScrolls();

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
