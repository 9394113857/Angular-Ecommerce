import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { AppComponent } from './app.component';
import { ReadinessState, SystemReadinessService } from './services/system-readiness.service';

describe('AppComponent readiness gate', () => {
  let fixture: ComponentFixture<AppComponent>;
  let readinessState: BehaviorSubject<ReadinessState>;
  let readinessMock: jasmine.SpyObj<SystemReadinessService>;

  beforeEach(() => {
    readinessState = new BehaviorSubject<ReadinessState>({
      ready: false,
      checking: true,
      dependencies: [],
      lastCheckedAt: null
    });

    readinessMock = jasmine.createSpyObj<SystemReadinessService>(
      'SystemReadinessService',
      ['startMonitoring', 'retryNow'],
      { state$: readinessState.asObservable() }
    );

    TestBed.configureTestingModule({
      imports: [CommonModule, RouterTestingModule],
      declarations: [AppComponent],
      providers: [
        { provide: SystemReadinessService, useValue: readinessMock }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    });

    fixture = TestBed.createComponent(AppComponent);
  });

  it('keeps the storefront locked while dependencies are checking', () => {
    fixture.detectChanges();

    expect(fixture.componentInstance.title).toBe('e-commerce');
    expect(fixture.nativeElement.querySelector('.readiness-overlay')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.app-shell').hasAttribute('inert')).toBeTrue();
    expect(readinessMock.startMonitoring).toHaveBeenCalled();
  });

  it('unlocks the storefront only when readiness reports every dependency healthy', () => {
    fixture.detectChanges();

    readinessState.next({
      ready: true,
      checking: false,
      dependencies: [],
      lastCheckedAt: new Date()
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.readiness-overlay')).toBeNull();
    expect(fixture.nativeElement.querySelector('.app-shell').hasAttribute('inert')).toBeFalse();
  });

  it('does not count an unavailable optional feedback service as a storefront blocker', () => {
    fixture.detectChanges();
    readinessState.next({
      ready: false,
      checking: false,
      dependencies: [
        { id: 'auth', name: 'Authentication Service', url: '/auth', state: 'down', required: true },
        { id: 'feedback', name: 'Feedback Service', url: '/feedback-api/health', state: 'down', required: false }
      ],
      lastCheckedAt: new Date()
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.unavailableCount).toBe(1);
  });

  it('allows a manual health-check retry', () => {
    fixture.detectChanges();
    fixture.componentInstance.retryReadiness();
    expect(readinessMock.retryNow).toHaveBeenCalled();
  });
});