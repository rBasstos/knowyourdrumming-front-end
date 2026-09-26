import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { ReferenciaService } from './referencia';

describe('ReferenciaService', () => {
  let service: ReferenciaService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(ReferenciaService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
