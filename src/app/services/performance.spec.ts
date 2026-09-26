import { TestBed } from '@angular/core/testing';

import { provideHttpClient } from '@angular/common/http';
import { PerformanceService } from './performance';

describe('PerformanceService', () => {
  let service: PerformanceService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient()],
    });
    service = TestBed.inject(PerformanceService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
