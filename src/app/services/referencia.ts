import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Referencia, ReferenciaTimelineResponse } from '../models/referencia.model';

@Injectable({
  providedIn: 'root',
})
export class ReferenciaService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:8000/referencias';

  listarReferencias(): Observable<Referencia[]> {
    return this.http.get<Referencia[]>(this.apiUrl);
  }

  obterReferencia(id: number): Observable<Referencia> {
    return this.http.get<Referencia>(`${this.apiUrl}/${id}`);
  }

  obterTrilhaReferencia(id: number): Observable<ReferenciaTimelineResponse> {
    return this.http.get<ReferenciaTimelineResponse>(`${this.apiUrl}/${id}/timeline`);
  }
}
