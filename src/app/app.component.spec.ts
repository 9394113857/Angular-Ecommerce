import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AppComponent } from './app.component';
import { SimpleStatusService } from './services/simple-status.service';

describe('AppComponent', () => {
  beforeEach(() => {
    const http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get']);
    http.get.and.returnValue(of({}) as any);
    const status = jasmine.createSpyObj<SimpleStatusService>('SimpleStatusService', ['setStatus']);

    TestBed.configureTestingModule({
      declarations: [AppComponent],
      providers: [
        { provide: HttpClient, useValue: http },
        { provide: SimpleStatusService, useValue: status }
      ]
    });
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
