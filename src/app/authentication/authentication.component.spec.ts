import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthenticationComponent } from './authentication.component';
import { AuthenticationService } from '../services/authentication.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

describe('AuthenticationComponent', () => {
  let component: AuthenticationComponent;
  let fixture: ComponentFixture<AuthenticationComponent>;
  let authService: jasmine.SpyObj<AuthenticationService>;
  let feedbackPrompt: jasmine.SpyObj<FeedbackPromptService>;

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['notAllowedAuth', 'userSignup', 'loginUser', 'storeAuthSession']);
    authService.userSignup.and.returnValue(of({ success: true }));
    authService.loginUser.and.returnValue(of({ access_token: 'token', userId: 42, role: 'user' }));
    feedbackPrompt = jasmine.createSpyObj<FeedbackPromptService>('FeedbackPromptService', ['requestPrompt']);

    TestBed.configureTestingModule({
      declarations: [AuthenticationComponent],
      providers: [
        { provide: AuthenticationService, useValue: authService },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigate']) },
        { provide: EventTrackingService, useValue: jasmine.createSpyObj<EventTrackingService>('EventTrackingService', ['trackEvent']) },
        { provide: FeedbackPromptService, useValue: feedbackPrompt }
      ]
    });
    TestBed.overrideComponent(AuthenticationComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(AuthenticationComponent);
    component = fixture.componentInstance;
    spyOn(window, 'alert');
  });

  it('requests optional website feedback only after customer signup succeeds', () => {
    component.registerFormhandle({ value: { email: 'shopper@example.com', password: 'secret', role_type: 'user' } } as any);

    expect(authService.userSignup).toHaveBeenCalled();
    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('website', 'signup_success');
  });

  it('requests optional website feedback after successful login from the combined auth page', () => {
    component.loginFormhandle({ invalid: false, value: { email: 'shopper@example.com', password: 'secret' } } as any);

    expect(authService.storeAuthSession).toHaveBeenCalled();
    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('website', 'login_success');
  });

  it('does not request customer feedback for seller signup', () => {
    component.registerFormhandle({ value: { email: 'seller@example.com', password: 'secret', role_type: 'seller' } } as any);

    expect(feedbackPrompt.requestPrompt).not.toHaveBeenCalled();
  });
});
