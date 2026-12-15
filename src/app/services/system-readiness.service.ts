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
  healthUrl?: string;
  state: DependencyState;
  required?: boolean;
  expectedStatuses?: number[];
}

export interface ReadinessState {
  ready: boolean;
  checking: boolean;
  dependencies: DependencyHealth[];
  lastCheckedAt: Date | null;
}

/**
 * Checks all seven backend health endpoints, but only required services
 * control storefront availability. Feedback is optional and is checked
 * independently so it cannot delay the initial storefront unlock.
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
      url: 'https://backend-auth-service-ks6f.onrender.com/',
      required: true
    },
    {
      id: 'product',
      name: 'Product Service',
      url: 'https://backend-product-service-ncl2.onrender.com/api/angularProduct/get',
      required: true
    },
    {
      id: 'cart-order',
      name: 'Cart & Order Service',
      url: 'https://backend-cart-order-service-q6qh.onrender.com/api/cart/',
      required: true,
      expectedStatuses: [401, 422]
    },
    {
      id: 'events',
      name: 'ML Events Service',
      url: 'https://backend-ml-events-service-ba9v.onrender.com/',
      required: true
    },
    {
      id: 'recommendations',
      name: 'Recommendation Service',
      url: 'https://backend-ml-recommendation-service-huu6.onrender.com/api/recommendations/0',
      required: true
    },
    {
      id: 'assistant',
      name: 'Assistant Service',
      url: 'https://assistant-service-g24j.onrender.com/',
      required: true
    },
    {
      id: 'feedback',
      name: 'Feedback Service',
      url: '/feedback-api/health',
      healthUrl: 'https://backend-feedback-service-gnfv.onrender.com/health',
      required: false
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

  private checkDependency(dependency: Omit<DependencyHealth, 'state'>) {
    return this.http.get(dependency.url, { responseType: 'text' }).pipe(
      timeout(this.requestTimeoutMs),
      map(() => true),
      catchError(error => of(
        dependency.expectedStatuses?.includes(error.status) ?? false
      ))
    );
  }

  private checkNow(): void {
    if (this.checkInProgress) return;

    this.checkInProgress = true;
    const previousState = this.stateSubject.value;
    this.stateSubject.next({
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

    const requiredDependencies = this.configuredDependencies
      .filter(dependency => dependency.required !== false);
    const optionalDependencies = this.configuredDependencies
      .filter(dependency => dependency.required === false);

    // Required services alone determine when the storefront can unlock.
    forkJoin(requiredDependencies.map(dependency => this.checkDependency(dependency)))
      .subscribe({
        next: results => {
          const requiredStates = new Map(
            requiredDependencies.map((dependency, index) => [
              dependency.id,
              results[index] ? 'up' as DependencyState : 'down' as DependencyState
            ])
          );
          const dependencies = this.stateSubject.value.dependencies.map(item => ({
            ...item,
            state: requiredStates.get(item.id) ?? item.state
          }));
          const ready = dependencies
            .filter(item => item.required !== false)
            .every(item => item.state === 'up');

          this.stateSubject.next({
            ready,
            checking: false,
            dependencies,
            lastCheckedAt: new Date()
          });
          this.simpleStatus.setStatus(ready ? 'ready' : 'degraded');
          this.checkInProgress = false;
        },
        error: () => {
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

    // Optional services are still monitored and displayed, but never block readiness.
    optionalDependencies.forEach(dependency => {
      this.checkDependency(dependency).subscribe(result => {
        const current = this.stateSubject.value;
        const dependencies = current.dependencies.map(item =>
          item.id === dependency.id
            ? { ...item, state: result ? 'up' as DependencyState : 'down' as DependencyState }
            : item
        );
        this.stateSubject.next({ ...current, dependencies });
      });
    });
  }
}
