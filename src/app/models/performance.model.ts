export interface NoteEvent {
  componente: string;
  tempo: number;
  intensidade: number;
}

export interface NoteComparison {
  referencia: NoteEvent | null;
  performance: NoteEvent | null;
  desvio_de_timing: number | null;
  desvio_de_intensidade: number | null;
  status: string;
}

export interface ComponenteMetrics {
  componente: string;
  notas_totais: number;
  hits: number;
  misses: number;
  extras: number;
  acuracia_pct: number;
  avg_desvio_de_timing: number;
  std_desvio_de_timing: number;
  avg_desvio_de_intensidade: number;
  rms_desvio_de_intensidade: number;
  tendencia_temporal: string;
  tendencia_da_dinamica: string;
}

export interface ErrorPattern {
  descricao: string;
  frequencia: number;
  gravidade: string;
  componentes_afetados: string[];
}

export interface AnaliseResponse {
  overall_acuracia_pct: number;
  overall_timing_score: number;
  overall_dinamica_score: number;
  overall_dinamica_rms: number;
  overall_score: number;
  offset_ms: number;
  total_notas_referencia: number;
  total_notas_performance: number;
  metricas_por_componente: ComponenteMetrics[];
  padroes_de_erro: ErrorPattern[];
  comparacoes_notas: NoteComparison[];
  feedback: string;
}