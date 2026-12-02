import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';

import { protectRouteGuard } from './protect-route.guard';

describe('protectRouteGuard', () => {
  let guard: protectRouteGuard;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [RouterTestingModule]
    });
    guard = TestBed.inject(protectRouteGuard);
    router = TestBed.inject(Router);
  });

  afterEach(() => localStorage.clear());

  it('allows public routes', () => {
    expect(guard.canActivate({} as any, { url: '/' } as any)).toBeTrue();
  });

  it('redirects guests to login for order routes', () => {
    const result = guard.canActivate({} as any, { url: '/orders' } as any);
    expect(result).toEqual(router.parseUrl('/login'));
  });

  it('allows authenticated users to access order routes', () => {
    localStorage.setItem('userLoggedIn', 'true');
    expect(guard.canActivate({} as any, { url: '/orders' } as any)).toBeTrue();
  });

  it('redirects non-sellers away from seller routes', () => {
    const result = guard.canActivate({} as any, { url: '/seller-home' } as any);
    expect(result).toEqual(router.parseUrl('/unauthorized'));
  });
});
