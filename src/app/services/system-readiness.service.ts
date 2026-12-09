import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, forkJoin, of, Subscription, timer } from 'rxjs';
import { catchError, map, timeout } from 'rxjs/operators';
import { SimpleStatusService } from './simple-status.service';

export type DependencyState = 'checking' | 'up' | 'down';

export interface DependencyHealth {
  id: string;
  name: string;
  url: string;
  state: DependencyState;
  expectedStatuses?: number[];
  databaseRequired?: boolean;
}

export interface ReadinessState {
  ready: boolean;
  checking: boolean;
  dependencies: DependencyHealth[];
  lastCheckedAt: Date | null;
}

/**
 * Locks customer-facing interactions until every required backend health
 * endpoint responds successfully. Database-backed services must also report
 * a successful read-only database probe. A failed dependency keeps the
 * application locked and is retried automatically.
 */
@Injectable({ providedIn: 'root' })
export class SystemReadinessService {
  private readonly pollIntervalMs = 30000;
  private readonly requestTimeoutMs = 10000;

  private readonly configuredDependencies: Omit<DependencyHealth, 'state'>[] = [
    {
      id: 'auth',
      name: 'Authentication Service',
      url: 'https://backend-auth-service-ks6f.onrender.com/health/ready',
      databaseRequired: true
    },
    {
      id: 'product',
      name: 'Product Service',
      url: 'https://backend-product-service-ncl2.onrender.com/health/ready',
      databaseRequired: true
    },
    {
      id: 'cart-order',
      name: 'Cart & Order Service',
      url: 'https://backend-cart-order-service-q6qh.onrender.com/health/ready',
      databaseRequired: true
    },
    {
      id: 'events',
      name: 'ML Events Service',
      url: 'https://backend-ml-events-service-ba9v.onrender.com/health/ready',
      databaseRequired: true
    },
    {
      id: 'recommendations',
      name: 'Recommendation Service',
      url: 'https://backend-ml-recommendation-service-huu6.onrender.com/health/ready',
      databaseRequired: true
    },
    {
      id: 'assistant',
      name: 'Assistant Service',
      url: 'https://assistant-service-g24j.onrender.com/'
    },
    {
      id: 'feedback',
      name: 'Feedback Service',
      url: '/feedback-api/health/ready',
      databaseRequired: true
    }
  ];

  private readonly stateSubject = new BehaviorSubject<ReadinessState>({
    ready: false,
    checking: true,
    dependencies: this.configuredDependencies.map(item => ({
      ...item,
      state: 'checking' as DependencyState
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
    const previousState = this.stateSubject.value;
    this.stateSubject.next({
      // Keep a previously unlocked storefront usable during routine rechecks.
      // A failed result below will lock it again immediately.
      ready: previousState.ready,
      checking: true,
      dependencies: previousState.ready
        ? previousState.dependencies
        : this.configuredDependencies.map(item => ({
            ...item,
            state: 'checking' as DependencyState
          })),
      lastCheckedAt: previousState.lastCheckedAt
    });
    this.simpleStatus.setStatus(previousState.ready ? 'ready' : 'checking');

    const checks = this.configuredDependencies.map(dependency =>
      this.http.get<any>(dependency.url).pipe(
        timeout(this.requestTimeoutMs),
        map(response => {
          if (!dependency.databaseRequired) return true;
          const database = response?.checks?.database;
          const databaseConnected = database === 'connected' || database?.status === 'connected';
          const migrationsReady = !response?.checks?.alembic || response.checks.alembic.status === 'up_to_date';
          return (response?.status === 'ready' || response?.success === true) && databaseConnected && migrationsReady;
        }),
        catchError(error => of(
          dependency.expectedStatuses?.includes(error.status) ?? false
        ))
      )
    );

    forkJoin(checks).subscribe({
      next: results => {
        const dependencies: DependencyHealth[] =
          this.configuredDependencies.map((dependency, index) => ({
            ...dependency,
            state: (results[index] ? 'up' : 'down') as DependencyState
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
            state: 'down' as DependencyState
          })),
          lastCheckedAt: new Date()
        });
        this.simpleStatus.setStatus('degraded');
        this.checkInProgress = false;
      }
    });
  }
}
