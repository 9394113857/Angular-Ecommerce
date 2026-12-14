import { Router } from '@angular/router';
import { protectRouteGuard } from './protect-route.guard';

describe('protectRouteGuard', () => {
  let router: jasmine.SpyObj<Router>;
  let guard: protectRouteGuard;

  beforeEach(() => {
    router = jasmine.createSpyObj<Router>('Router', ['createUrlTree']);
    router.createUrlTree.and.returnValue({} as any);
    guard = new protectRouteGuard(router);
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('allows an authenticated admin into the admin workspace', () => {
    localStorage.setItem('token', 'admin-access-token');
    localStorage.setItem('adminLoggedIn', '42');

    expect(guard.canActivate({} as any, { url: '/admin' } as any)).toBeTrue();
  });

  it('redirects an unauthenticated visitor to login with the requested URL', () => {
    const result = guard.canActivate({} as any, { url: '/admin' } as any);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/admin' }
    });
    expect(result).toBeTruthy();
  });

  it('denies a signed-in customer access to the admin workspace', () => {
    localStorage.setItem('token', 'customer-access-token');
    localStorage.setItem('userLoggedIn', JSON.stringify({ id: 9 }));

    const result = guard.canActivate({} as any, { url: '/admin' } as any);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toBeTruthy();
  });

  it('denies a signed-in seller access to the admin workspace', () => {
    localStorage.setItem('token', 'seller-access-token');
    localStorage.setItem('sellerLoggedIn', '10');

    const result = guard.canActivate({} as any, { url: '/admin' } as any);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/unauthorized']);
    expect(result).toBeTruthy();
  });

  it('does not allow a role marker without an access token', () => {
    localStorage.setItem('adminLoggedIn', '42');

    const result = guard.canActivate({} as any, { url: '/admin' } as any);

    expect(router.createUrlTree).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/admin' }
    });
    expect(result).toBeTruthy();
  });
});
