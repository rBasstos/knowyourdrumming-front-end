export interface Referencia {
  id: number;
  titulo: string;
  bpm: number;
  compasso: string;
  dificuldade: string;
}

export interface NoteEvent {
  componente: 'bumbo' | 'caixa' | 'chimbal' | string;
  tempo: number;
  intensidade?: number;
}

export interface ReferenciaTimelineResponse {
  id: number;
  titulo: string;
  bpm: number;
  compasso: string;
  duracao_ms: number;
  total_notas: number;
  caminho_audio?: string | null;
  notas: NoteEvent[];
}
