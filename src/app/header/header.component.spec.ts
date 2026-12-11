import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Router } from '@angular/router';
import { of, Subject } from 'rxjs';

import { HeaderComponent } from './header.component';
import { AuthenticationService } from '../services/authentication.service';
import { CartServiceService } from '../services/cart-service.service';
import { EventTrackingService } from '../services/event-tracking.service';
import { ProductService } from '../services/product.service';

describe('HeaderComponent', () => {
  let component: HeaderComponent;
  let fixture: ComponentFixture<HeaderComponent>;
  let productService: jasmine.SpyObj<ProductService>;
  let authService: jasmine.SpyObj<AuthenticationService>;

  beforeEach(() => {
    productService = jasmine.createSpyObj<ProductService>('ProductService', ['searchProducts']);
    productService.searchProducts.and.returnValue(of([
      { id: 1, name: 'Gaming Laptop Pro', price: 75000, category: 'Electronics', variants: [] },
      { id: 2, name: 'Laptop', price: 55000, category: 'Electronics', variants: [] }
    ]));

    authService = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['logout'], {
      authState$: of('default')
    });

    TestBed.configureTestingModule({
      declarations: [HeaderComponent],
      providers: [
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: AuthenticationService, useValue: authService },
        { provide: CartServiceService, useValue: { cartChanged: new Subject<number>() } },
        { provide: EventTrackingService, useValue: { trackEvent: jasmine.createSpy('trackEvent') } },
        { provide: ProductService, useValue: productService }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    });

    fixture = TestBed.createComponent(HeaderComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('shows a second user Logout button after Cart and uses the existing logout action', () => {
    fixture.detectChanges();
    component.menuType = 'user';
    fixture.detectChanges();

    const userMenu = fixture.nativeElement.querySelector('.userMenu') as HTMLElement;
    const menuItems = Array.from(userMenu.querySelectorAll(':scope > li')) as HTMLElement[];
    const cartIndex = menuItems.findIndex(item => item.textContent?.includes('Cart'));
    const logoutItem = menuItems[cartIndex + 1];
    const logoutButton = logoutItem.querySelector('button.header-logout-button') as HTMLButtonElement;

    expect(logoutButton).toBeTruthy();
    expect(logoutButton.textContent?.trim()).toBe('Logout');
    logoutButton.click();
    expect(authService.logout).toHaveBeenCalledTimes(1);
  });

  it('loads a limited set of live product and category suggestions after typing', fakeAsync(() => {
    fixture.detectChanges();

    component.onSearchInput('laptops');
    tick(180);

    expect(productService.searchProducts).toHaveBeenCalledWith('laptops');
    expect(component.searchResult.length).toBe(2);
    expect(component.suggestionCategories).toEqual(['Electronics']);
    expect(component.showSearchSuggestions).toBeTrue();
  }));

  it('does not show suggestions for a one-character query', fakeAsync(() => {
    fixture.detectChanges();

    component.onSearchInput('l');
    tick(180);

    expect(component.showSearchSuggestions).toBeFalse();
    expect(component.searchResult).toEqual([]);
  }));
});
