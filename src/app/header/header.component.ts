import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthenticationService } from '../services/authentication.service';
import { CartServiceService } from '../services/cart-service.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { ProductService } from '../services/product.service';
import { Product } from 'src/data.type';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css']
})
export class HeaderComponent implements OnInit, OnDestroy {
  menuType: 'default' | 'seller' | 'user' | 'admin' = 'default';
  cartItems = 0;
  searchResult: Product[] = [];
  suggestionCategories: string[] = [];
  searchTerm = '';
  showSearchSuggestions = false;
  isSearching = false;
  showDropdown = false;
  username = 'User';

  private readonly searchInput$ = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private router: Router,
    private authService: AuthenticationService,
    private cartService: CartServiceService,
    private eventTracking: EventTrackingService,
    private productService: ProductService
  ) {}

  ngOnInit(): void {
    this.authService.authState$
      .pipe(takeUntil(this.destroy$))
      .subscribe(state => {
        this.menuType = state;

        if (state === 'user') {
          const user = localStorage.getItem('user');
          if (user) {
            try {
              const parsed = JSON.parse(user);
              this.username = parsed.name || 'User';
            } catch {
              this.username = 'User';
            }
          }
        }
      });

    this.cartService.cartChanged
      .pipe(takeUntil(this.destroy$))
      .subscribe(count => {
        this.cartItems = count;
      });

    this.searchInput$
      .pipe(
        debounceTime(180),
        distinctUntilChanged(),
        switchMap(query => {
          if (query.length < 2) {
            this.isSearching = false;
            return of([]);
          }
          this.isSearching = true;
          return this.productService.searchProducts(query).pipe(
            catchError(() => of([]))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe(products => {
        this.searchResult = products.slice(0, 5);
        this.suggestionCategories = Array.from(new Set(
          products.map(product => (product.category || '').trim()).filter(Boolean)
        )).slice(0, 4);
        this.isSearching = false;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearchInput(value: string): void {
    this.searchTerm = value || '';
    const query = this.searchTerm.trim();
    this.showSearchSuggestions = query.length >= 2;
    if (!this.showSearchSuggestions) {
      this.searchResult = [];
      this.suggestionCategories = [];
      this.isSearching = false;
    }
    this.searchInput$.next(query.toLowerCase());
  }

  openSearchSuggestions(): void {
    this.showSearchSuggestions = this.searchTerm.trim().length >= 2;
  }

  closeSearchSuggestions(): void {
    // Let suggestion click handlers run before closing the panel.
    setTimeout(() => this.showSearchSuggestions = false, 150);
  }

  searchbtn(value: string): void {
    const query = (value || '').trim();
    if (!query) return;
    this.showSearchSuggestions = false;
    this.router.navigate(['/search'], { queryParams: { q: query } });
  }

  selectCategory(category: string): void {
    this.searchbtn(category);
  }

  hideSearch(): void {
    this.searchResult = [];
    this.suggestionCategories = [];
    this.showSearchSuggestions = false;
  }

  redirectToDetails(id: number): void {
    this.hideSearch();
    this.router.navigate(['/product/details', id]);
  }

  onSuggestionImageError(event: Event): void {
    const image = event.target as HTMLImageElement;
    if (image && !image.dataset['fallbackApplied']) {
      image.dataset['fallbackApplied'] = 'true';
      image.src = 'assets/product-placeholder.svg';
    }
  }

  sellerLogout(): void {
    this.authService.logout();
  }

  userLogout(): void {
    this.authService.logout();
  }

  adminLogout(): void {
    this.authService.logout();
  }

  toggleDropdown(): void {
    this.showDropdown = !this.showDropdown;
  }
}
