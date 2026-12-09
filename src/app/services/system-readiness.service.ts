import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, forkJoin, of, Subscription, timer } from 'rxjs';
import { catchError, map, switchMap, timeout } from 'rxjs/operators';
import { SimpleStatusService } from './simple-status.service';

export type DependencyState = 'checking' | 'up' | 'down';

export interface DependencyHealth {
  id: string;
  name: string;
  url: string;
  state: DependencyState;
}

export interface ReadinessState {
  ready: boolean;
  checking: boolean;
  dependencies: DependencyHealth[];
  lastCheckedAt: Date | null;
}

/**
 * Locks customer-facing interactions until every required backend health
 * endpoint responds successfully. A failed dependency keeps the application
 * locked and is retried automatically.
 *
 * These checks verify HTTP service availability. They do not prove database
 * readiness for services whose health endpoints do not perform DB checks.
 */
@Injectable({ providedIn: 'root' })
export class SystemReadinessService {
  private readonly pollIntervalMs = 30000;
  private readonly requestTimeoutMs = 10000;

  private readonly configuredDependencies: Omit<DependencyHealth, 'state'>[] = [
    {
      id: 'auth',
      name: 'Authentication Service',
      url: 'https://backend-auth-service-ks6f.onrender.com/'
    },
    {
      id: 'product',
      name: 'Product Service',
      url: 'https://backend-product-service-ncl2.onrender.com/health'
    },
    {
      id: 'cart-order',
      name: 'Cart & Order Service',
      url: 'https://backend-cart-order-service-q6qh.onrender.com/health'
    },
    {
      id: 'events',
      name: 'ML Events Service',
      url: 'https://backend-ml-events-service-ba9v.onrender.com/health'
    },
    {
      id: 'recommendations',
      name: 'Recommendation Service',
      url: 'https://backend-ml-recommendation-service-huu6.onrender.com/'
    },
    {
      id: 'assistant',
      name: 'Assistant Service',
      url: 'https://assistant-service-g24j.onrender.com/'
    },
    {
      id: 'feedback',
      name: 'Feedback Service',
      url: '/feedback-api/health'
    }
  ];

  private readonly stateSubject = new BehaviorSubject<ReadinessState>({
    ready: false,
    checking: false,
    dependencies: this.configuredDependencies.map(item => ({
      ...item,
      state: 'checking'
    })),
    lastCheckedAt: null
  });

  readonly state$ = this.stateSubject.asObservable();
  private monitorSubscription?: Subscription;
  private checkInProgress = false;

  constructor(
    private http: HttpClient,
    private simpleStatus: SimpleStatusService
  ) {}

  startMonitoring(): void {
    if (this.monitorSubscription) return;

    this.monitorSubscription = timer(0, this.pollIntervalMs)
      .subscribe(() => this.checkNow());
  }

  retryNow(): void {
    this.checkNow();
  }

  private checkNow(): void {
    if (this.checkInProgress) return;

    this.checkInProgress = true;
    this.stateSubject.next({
      ready: false,
      checking: true,
      dependencies: this.configuredDependencies.map(item => ({
        ...item,
        state: 'checking'
      })),
      lastCheckedAt: this.stateSubject.value.lastCheckedAt
    });
    this.simpleStatus.setStatus('checking');

    const checks = this.configuredDependencies.map(dependency =>
      this.http.get(dependency.url, { responseType: 'text' }).pipe(
        timeout(this.requestTimeoutMs),
        map(() => true),
        catchError(() => of(false))
      )
    );

    forkJoin(checks).subscribe({
      next: results => {
        const dependencies: DependencyHealth[] =
          this.configuredDependencies.map((dependency, index) => ({
            ...dependency,
            state: results[index] ? 'up' : 'down'
          }));

        const ready = dependencies.every(item => item.state === 'up');
        const checking = false;

        this.stateSubject.next({
          ready,
          checking,
          dependencies,
          lastCheckedAt: new Date()
        });

        this.simpleStatus.setStatus(
          ready ? 'ready' : 'degraded'
        );
        this.checkInProgress = false;
      },
      error: () => {
        // Individual checks already convert errors to false. This is a final
        // defensive fallback so an unexpected stream error can never unlock.
        this.stateSubject.next({
          ready: false,
          checking: false,
          dependencies: this.configuredDependencies.map(item => ({
            ...item,
            state: 'down'
          })),
          lastCheckedAt: new Date()
        });
        this.simpleStatus.setStatus('degraded');
        this.checkInProgress = false;
      }
    });
  }
}
