import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { of } from 'rxjs';

import { PerformanceUpload } from './performance-upload';
import { ReferenciaService } from '../../services/referencia';

describe('PerformanceUpload', () => {
  let component: PerformanceUpload;
  let fixture: ComponentFixture<PerformanceUpload>;
  let mockReferenciaService: jasmine.SpyObj<ReferenciaService>;

  beforeEach(async () => {
    mockReferenciaService = jasmine.createSpyObj('ReferenciaService', ['obterTrilhaReferencia']);
    mockReferenciaService.obterTrilhaReferencia.and.returnValue(of({
      id: 1,
      titulo: 'Exemplo',
      bpm: 120,
      compasso: '4/4',
      dificuldade: 'facil',
      eventos: [],
      audio_url: '',
      duracao_segundos: 10,
    } as any));

    await TestBed.configureTestingModule({
      imports: [PerformanceUpload],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        { provide: ReferenciaService, useValue: mockReferenciaService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PerformanceUpload);
    fixture.componentRef.setInput('refId', 1);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
