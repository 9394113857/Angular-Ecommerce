import { Component, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { NgForm } from '@angular/forms';
import { AuthenticationService } from '../services/authentication.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { SignUp } from 'src/data.type';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

@Component({
  selector: 'app-authentication',
  templateUrl: './authentication.component.html',
  styleUrls: ['./authentication.component.css']
})
export class AuthenticationComponent implements OnInit {

  @ViewChild('registerForm') registerForm?: NgForm;
  @ViewChild('loginForm') loginFormRef?: NgForm;

  showLogin = false;
  loginFailed = '';
  isLoading = false;
  showSignupPassword = false;
  showLoginPassword = false;

  constructor(
    private authService: AuthenticationService,
    private router: Router,
    private eventTracking: EventTrackingService,
    private feedbackPrompt: FeedbackPromptService
  ) {}

  ngOnInit(): void {
    this.authService.notAllowedAuth();
  }

  toggleSignupPasswordVisibility(): void {
    this.showSignupPassword = !this.showSignupPassword;
  }

  toggleLoginPasswordVisibility(): void {
    this.showLoginPassword = !this.showLoginPassword;
  }

  registerFormhandle(form: NgForm) {
    const payload: SignUp = {
      email: form.value.email,
      password: form.value.password,
      role_type: form.value.role_type
    };

    this.isLoading = true;

    this.authService.userSignup(payload).subscribe({
      next: () => {
        this.eventTracking.trackEvent({
          event_type: 'signup_success',
          metadata: { role: payload.role_type }
        });
        if (!/seller|admin/i.test(String(payload.role_type || ''))) {
          this.feedbackPrompt.requestPrompt('website', 'signup_success');
        }
        alert('Registration successful');
        this.router.navigate(['/login']);
      },
      error: (err) => {
        if (err.status === 400) {
          alert('User already exists');
        } else {
          alert('Registration failed');
        }
        this.isLoading = false;
      },
      complete: () => {
        this.isLoading = false;
        this.registerForm?.reset();
      }
    });
  }

  loginFormhandle(form: NgForm) {
    if (form.invalid) return;

    this.isLoading = true;

    this.authService.loginUser(form.value).subscribe({
      next: (res: any) => {
        this.authService.storeAuthSession(res);
        if (res?.role !== 'seller' && res?.role !== 'admin') {
          this.feedbackPrompt.requestPrompt('website', 'login_success');
        }

        if (res.role === 'seller') {
          this.router.navigate(['seller-home']);
        } else {
          this.router.navigate(['/']);
        }
      },
      error: () => {
        this.loginFailed = 'Invalid email or password';
        setTimeout(() => (this.loginFailed = ''), 2000);
        this.isLoading = false;
      },
      complete: () => (this.isLoading = false)
    });
  }

  openLogin() { this.showLogin = true; }
  openSignUp() { this.showLogin = false; }
}
