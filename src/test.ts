import 'zone.js/testing';

import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { getTestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import {
  BrowserDynamicTestingModule,
  platformBrowserDynamicTesting
} from '@angular/platform-browser-dynamic/testing';

getTestBed().initTestEnvironment(
  BrowserDynamicTestingModule,
  platformBrowserDynamicTesting()
);

// Shared infrastructure for the repository's legacy component/service specs.
// Individual specs can still add their own providers and declarations.
beforeEach(() => {
  getTestBed().configureTestingModule({
    imports: [HttpClientTestingModule, RouterTestingModule, FormsModule],
    schemas: [NO_ERRORS_SCHEMA]
  });
});
