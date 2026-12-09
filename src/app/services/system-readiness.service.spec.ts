import { fakeAsync, TestBed, tick, discardPeriodicTasks } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { SimpleStatusService } from './simple-status.service';
import { SystemReadinessService } from './system-readiness.service';

describe('SystemReadinessService', () => {
  let service: SystemReadinessService;
  let httpMock: HttpTestingController;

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

  it('unlocks only when every dependency health check succeeds', fakeAsync(() => {
    let latestState: any;
    service.state$.subscribe(state => latestState = state);

    service.startMonitoring();
    tick(0);

    const requests = httpMock.match(() => true);
    expect(requests.length).toBe(7);

    requests.forEach(request => {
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
    expect(latestState.dependencies.every((item: any) => item.state === 'up')).toBeTrue();
    discardPeriodicTasks();
  }));

  it('keeps the application locked when any required dependency is unavailable', fakeAsync(() => {
    let latestState: any;
    service.state$.subscribe(state => latestState = state);

    service.startMonitoring();
    tick(0);

    const requests = httpMock.match(() => true);
    expect(requests.length).toBe(7);

    requests.forEach((request, index) => {
      if (index === 2) {
        request.flush('Service unavailable', {
          status: 503,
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

    expect(latestState.ready).toBeFalse();
    expect(latestState.dependencies.some((item: any) => item.state === 'down')).toBeTrue();
    discardPeriodicTasks();
  }));
});