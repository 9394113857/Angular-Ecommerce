import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { of } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthenticationService } from '../services/authentication.service';
import { CartServiceService } from '../services/cart-service.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authService: jasmine.SpyObj<AuthenticationService>;
  let feedbackPrompt: jasmine.SpyObj<FeedbackPromptService>;

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['loginUser', 'storeAuthSession']);
    authService.loginUser.and.returnValue(of({ access_token: 'token', userId: 42, role: 'user' }));
    feedbackPrompt = jasmine.createSpyObj<FeedbackPromptService>('FeedbackPromptService', ['requestPrompt']);

    TestBed.configureTestingModule({
      declarations: [LoginComponent],
      providers: [
        { provide: AuthenticationService, useValue: authService },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigate', 'navigateByUrl']) },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } },
        { provide: CartServiceService, useValue: jasmine.createSpyObj<CartServiceService>('CartServiceService', ['addToCart']) },
        { provide: Title, useValue: jasmine.createSpyObj<Title>('Title', ['setTitle']) },
        { provide: EventTrackingService, useValue: jasmine.createSpyObj<EventTrackingService>('EventTrackingService', ['trackEvent']) },
        { provide: FeedbackPromptService, useValue: feedbackPrompt }
      ]
    });
    TestBed.overrideComponent(LoginComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
  });

  it('requests optional website feedback after a successful customer login', () => {
    component.loginFormhandle({ invalid: false, value: { email: 'shopper@example.com', password: 'secret' } } as any);

    expect(authService.storeAuthSession).toHaveBeenCalled();
    expect(feedbackPrompt.requestPrompt).toHaveBeenCalledWith('website', 'login_success');
  });

  it('does not request customer feedback for seller or admin login', () => {
    authService.loginUser.and.returnValue(of({ access_token: 'token', userId: 7, role: 'seller' }));

    component.loginFormhandle({ invalid: false, value: { email: 'seller@example.com', password: 'secret' } } as any);

    expect(feedbackPrompt.requestPrompt).not.toHaveBeenCalled();
  });
});
