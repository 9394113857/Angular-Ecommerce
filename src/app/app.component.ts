import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { Router } from '@angular/router';
import {
  DependencyHealth,
  ReadinessState,
  SystemReadinessService
} from './services/system-readiness.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit, OnDestroy {
  readonly title = 'e-commerce';
  systemReady = false;
  checkingServices = true;
  dependencies: DependencyHealth[] = [];
  lastCheckedAt: Date | null = null;

  private readinessSubscription?: Subscription;

  constructor(private readiness: SystemReadinessService, public router: Router) {}

  ngOnInit(): void {
    this.readinessSubscription = this.readiness.state$.subscribe(
      (state: ReadinessState) => {
        this.systemReady = state.ready;
        this.checkingServices = state.checking;
        this.dependencies = state.dependencies;
        this.lastCheckedAt = state.lastCheckedAt;
      }
    );

    this.readiness.startMonitoring();
  }

  ngOnDestroy(): void {
    this.readinessSubscription?.unsubscribe();
  }

  retryReadiness(): void {
    this.readiness.retryNow();
  }

  get isHomepage(): boolean {
    const path = this.router.url.split('?')[0].split('#')[0];
    return path === '/' || path === '';
  }

  get feedbackServiceHealthUrl(): string | null {
    return this.dependencies.find(item => item.id === 'feedback')?.healthUrl ?? null;
  }

  get unavailableCount(): number {
    return this.dependencies.filter(item => item.required !== false && item.state === 'down').length;
  }
}