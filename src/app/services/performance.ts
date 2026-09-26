import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AnaliseResponse } from '../models/performance.model';

@Injectable({ providedIn: 'root' })
export class PerformanceService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:8000/analise';

  analisarPerformance(referenciaId: number, arquivoAudio: File): Observable<AnaliseResponse> {
    const formData = new FormData();
    formData.append('referencia_id', referenciaId.toString());
    formData.append('arquivo_audio', arquivoAudio);

    return this.http.post<AnaliseResponse>(this.apiUrl, formData);
  }
}