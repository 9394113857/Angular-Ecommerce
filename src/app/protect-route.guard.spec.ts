import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';

import { protectRouteGuard } from './protect-route.guard';

describe('protectRouteGuard', () => {
  let guard: protectRouteGuard;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [RouterTestingModule] });
    guard = TestBed.inject(protectRouteGuard);
    localStorage.clear();
  });

  afterEach(() => localStorage.clear());

  it('should be created', () => {
    expect(guard).toBeTruthy();
  });

  it('allows public routes without requiring a login', () => {
    const result = guard.canActivate(
      {} as ActivatedRouteSnapshot,
      { url: '/products' } as RouterStateSnapshot
    );

    expect(result).toBeTrue();
  });

  it('redirects guests away from the cart', () => {
    const router = TestBed.inject(Router);
    const result = guard.canActivate(
      {} as ActivatedRouteSnapshot,
      { url: '/cart' } as RouterStateSnapshot
    );

    expect(result).toEqual(router.parseUrl('/login'));
  });
});
