import { Component, OnInit } from '@angular/core';
import { NgForm } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthenticationService } from '../services/authentication.service';
import { CartServiceService } from '../services/cart-service.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { Product } from 'src/data.type';
import { Title } from '@angular/platform-browser';
import { FeedbackPromptService } from '../feedback/feedback-prompt.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {

  loginFailed = '';
  isLoading = false;
  showPassword = false;

  constructor(
    private authService: AuthenticationService,
    private router: Router,
    private route: ActivatedRoute,
    private cartService: CartServiceService,
    private titleService: Title,
    private eventTracking: EventTrackingService,
    private feedbackPrompt: FeedbackPromptService
  ) {}

  ngOnInit(): void {
    this.titleService.setTitle('E-Comm | Login');
  }

  togglePasswordVisibility(): void {
    this.showPassword = !this.showPassword;
  }

  redirectToSignup(): void {
    this.router.navigate(['/auth']);
  }

  loginFormhandle(form: NgForm): void {
    if (form.invalid) return;

    this.isLoading = true;

    this.authService.loginUser(form.value).subscribe({
      next: (res) => {
        this.authService.storeAuthSession(res);
        if (res?.role !== 'seller' && res?.role !== 'admin') {
          this.feedbackPrompt.requestPrompt('website', 'login_success');
        }
        this.eventTracking.trackEvent({
          event_type: 'login_success',
          metadata: { role: res.role }
        });

        if (res.role === 'admin') {
          this.router.navigate(['/admin']);
        } else if (res.role === 'seller') {
          this.router.navigate(['/seller-home']);
        } else {
          this.syncLocalCart();
          const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
          const safeReturnUrl = returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//')
            ? returnUrl
            : '/';
          this.router.navigateByUrl(safeReturnUrl);
        }
      },
      error: () => {
        this.eventTracking.trackEvent({
          event_type: 'login_failed'
        });

        this.loginFailed = 'Invalid email or password';
        this.isLoading = false;
      },
      complete: () => {
        this.isLoading = false;
      }
    });
  }

  syncLocalCart(): void {
    const local = localStorage.getItem('localCart');
    if (!local) return;

    const items: Product[] = JSON.parse(local);

    items.forEach(p => {
      this.cartService.addToCart({
        product_id: p.id,
        variant_id: 1,
        name: p.name,
        color: 'Black',
        price: p.price,
        quantity: 1
      }).subscribe();
    });

    localStorage.removeItem('localCart');
  }
}
