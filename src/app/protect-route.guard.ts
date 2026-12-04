import { Injectable } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivate,
  Router,
  RouterStateSnapshot,
  UrlTree
} from '@angular/router';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class protectRouteGuard implements CanActivate {

  constructor(private router: Router) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> | Promise<boolean | UrlTree> | boolean | UrlTree {

    const token = localStorage.getItem('token');
    const isSeller = localStorage.getItem('sellerLoggedIn');
    const isUser = localStorage.getItem('userLoggedIn');

    // AI Model Lab requires a logged-in customer and an access token.
    if (state.url.startsWith('/ai-model-lab')) {
      if (token && isUser && !isSeller) return true;
      return this.router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }

    // -------------------------------
    // SELLER ROUTES
    // -------------------------------
    if (state.url.startsWith('/seller')) {
      if (isSeller) {
        return true;
      } else {
        return this.router.createUrlTree(['/unauthorized']);
      }
    }

    // -------------------------------
    // USER ROUTES (cart, checkout, orders)
    // -------------------------------
    if (
      state.url.startsWith('/cart') ||
      state.url.startsWith('/checkout') ||
      state.url.startsWith('/orders')
    ) {
      if (isUser) {
        return true;
      } else {
        return this.router.createUrlTree(['/login']);
      }
    }

    // -------------------------------
    // DEFAULT: allow access
    // -------------------------------
    return true;
  }
}
