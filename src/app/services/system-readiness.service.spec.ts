import { fakeAsync, TestBed, tick, discardPeriodicTasks } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { SimpleStatusService } from './simple-status.service';
import { SystemReadinessService } from './system-readiness.service';

describe('SystemReadinessService', () => {
  let service: SystemReadinessService;
  let httpMock: HttpTestingController;

  const expectedUrls = [
    'https://backend-auth-service-ks6f.onrender.com/',
    'https://backend-product-service-ncl2.onrender.com/api/angularProduct/get',
    'https://backend-cart-order-service-q6qh.onrender.com/api/cart/',
    'https://backend-ml-events-service-ba9v.onrender.com/',
    'https://backend-ml-recommendation-service-huu6.onrender.com/api/recommendations/0',
    'https://assistant-service-g24j.onrender.com/',
    '/feedback-api/health'
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [SystemReadinessService, SimpleStatusService]
    });
    service = TestBed.inject(SystemReadinessService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function respondToAllChecks(feedbackStatus = 200, unavailableUrl?: string): void {
    const requests = httpMock.match(() => true);
    expect(requests.length).toBe(7);
    expect(requests.map(request => request.request.url).sort()).toEqual([...expectedUrls].sort());

    requests.forEach(request => {
      if (request.request.url === unavailableUrl) {
        request.flush('Service unavailable', {
          status: 503,
          statusText: 'Service Unavailable'
        });
      } else if (request.request.url === '/feedback-api/health' && feedbackStatus !== 200) {
        request.flush('Feedback temporarily unavailable', {
          status: feedbackStatus,
          statusText: 'Service Unavailable'
        });
      } else if (request.request.url.includes('/api/cart/')) {
        request.flush('Authentication required', {
          status: 401,
          statusText: 'Unauthorized'
        });
      } else {
        request.flush('healthy');
      }
    });
  }

  it('checks all seven configured service URLs and unlocks when all respond successfully', fakeAsync(() => {
    let latestState: any;
    service.state$.subscribe(state => latestState = state);

    service.startMonitoring();
    tick(0);
    respondToAllChecks();

    expect(latestState.ready).toBeTrue();
    expect(latestState.dependencies.length).toBe(7);
    expect(latestState.dependencies.every((item: any) => item.state === 'up')).toBeTrue();
    expect(latestState.dependencies.find((item: any) => item.id === 'feedback').healthUrl).toBe('https://backend-feedback-service-gnfv.onrender.com/health');
    discardPeriodicTasks();
  }));

  it('keeps the storefront locked when any required service is unavailable', fakeAsync(() => {
    let latestState: any;
    service.state$.subscribe(state => latestState = state);

    service.startMonitoring();
    tick(0);
    respondToAllChecks(200, expectedUrls[2]);

    expect(latestState.ready).toBeFalse();
    expect(latestState.dependencies.some((item: any) => item.state === 'down')).toBeTrue();
    discardPeriodicTasks();
  }));

  it('does not wait for the optional feedback health request before unlocking', fakeAsync(() => {
    let latestState: any;
    service.state$.subscribe(state => latestState = state);

    service.startMonitoring();
    tick(0);

    const requests = httpMock.match(() => true);
    expect(requests.length).toBe(7);
    const feedbackRequest = requests.find(request => request.request.url === '/feedback-api/health');
    expect(feedbackRequest).toBeDefined();

    requests.filter(request => request.request.url !== '/feedback-api/health').forEach(request => {
      if (request.request.url.includes('/api/cart/')) {
        request.flush('Authentication required', {
          status: 401,
          statusText: 'Unauthorized'
        });
      } else {
        request.flush('healthy');
      }
    });

    expect(latestState.ready).toBeTrue();
    expect(latestState.dependencies.find((item: any) => item.id === 'feedback').state).toBe('checking');

    feedbackRequest!.flush('Feedback unavailable', {
      status: 503,
      statusText: 'Service Unavailable'
    });
    expect(latestState.ready).toBeTrue();
    expect(latestState.dependencies.find((item: any) => item.id === 'feedback').state).toBe('down');
    discardPeriodicTasks();
  }));

  it('unlocks the storefront when the six required services are healthy even if feedback is unavailable', fakeAsync(() => {
    let latestState: any;
    service.state$.subscribe(state => latestState = state);

    service.startMonitoring();
    tick(0);
    respondToAllChecks(503);

    expect(latestState.ready).toBeTrue();
    expect(latestState.dependencies.length).toBe(7);
    expect(latestState.dependencies.find((item: any) => item.id === 'feedback').state).toBe('down');
    expect(latestState.dependencies.find((item: any) => item.id === 'feedback').required).toBeFalse();
    discardPeriodicTasks();
  }));
});
