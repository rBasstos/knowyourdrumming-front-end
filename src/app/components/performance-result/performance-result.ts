import { Component, computed, HostListener, input, OnInit, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MidiTimeline } from '../midi-timeline/midi-timeline';
import { ReferenciaTimelineResponse } from '../../models/referencia.model';
import { AnaliseResponse, ComponenteMetrics, ErrorPattern } from '../../models/performance.model';

export type InstrumentModalType = 'chimbal' | 'caixa' | 'bumbo';

interface InstrumentInfo {
  label: string;
  iconPath: string;
}

const INSTRUMENT_INFO: Record<InstrumentModalType, InstrumentInfo> = {
  chimbal: { label: 'Chimbal', iconPath: '/icons/hi-hat.png' },
  caixa: { label: 'Caixa', iconPath: '/icons/snare.png' },
  bumbo: { label: 'Bumbo', iconPath: '/icons/kick.png' },
};

function normalizeComponente(nome: string | null | undefined): InstrumentModalType | null {
  const comp = (nome ?? '').trim().toLowerCase();
  if (comp === 'chimbal' || comp === 'hihat' || comp === 'hi-hat') return 'chimbal';
  if (comp === 'caixa' || comp === 'snare') return 'caixa';
  if (comp === 'bumbo' || comp === 'kick') return 'bumbo';
  return null;
}

const TENDENCIA_LABELS: Record<string, string> = {
  estavel: 'Estável',
  estável: 'Estável',
  oscilante: 'Oscilante',
  oscilando: 'Oscilante',
  atrasando: 'Atrasando',
  'atrasando levemente': 'Atrasando levemente',
  adiantando: 'Adiantando',
  'adiantando levemente': 'Adiantando levemente',
};

const GRAVIDADE_LABELS: Record<string, string> = {
  pequena: 'Pequena',
  media: 'Média',
  alta: 'Alta',
};

@Component({
  selector: 'app-performance-result',
  imports: [CommonModule, MatIconModule, MidiTimeline],
  templateUrl: './performance-result.html',
  styleUrl: './performance-result.scss',
})
export class PerformanceResult implements OnInit {
  readonly scoreFinal = input<number | null>(null);
  readonly acuraciaGeral = input<number | null>(null);
  readonly timingScore = input<number | null>(null);
  readonly performanceData = input<AnaliseResponse | null>(null);
  readonly trilhaData = input<ReferenciaTimelineResponse | null>(null);
  readonly audioUrl = input<string | null>(null);

  readonly retry = output<void>();

  readonly animated = signal(false);
  readonly activeModal = signal<InstrumentModalType | null>(null);

  readonly largeRadius = 85;
  readonly largeCircumference = 2 * Math.PI * this.largeRadius;

  readonly smallRadius = 38;
  readonly smallCircumference = 2 * Math.PI * this.smallRadius;

  readonly scoreFinalOffset = computed(() => {
    if (!this.animated() || this.scoreFinal() === null) {
      return this.largeCircumference;
    }
    const val = Math.min(100, Math.max(0, this.scoreFinal()!));
    return this.largeCircumference * (1 - val / 100);
  });

  readonly acuraciaOffset = computed(() => {
    if (!this.animated() || this.acuraciaGeral() === null) {
      return this.smallCircumference;
    }
    const val = Math.min(100, Math.max(0, this.acuraciaGeral()!));
    return this.smallCircumference * (1 - val / 100);
  });

  readonly timingOffset = computed(() => {
    if (!this.animated() || this.timingScore() === null) {
      return this.smallCircumference;
    }
    const val = Math.min(100, Math.max(0, this.timingScore()!));
    return this.smallCircumference * (1 - val / 100);
  });

  readonly formattedFeedback = computed(() => {
    const raw = this.performanceData()?.feedback;
    if (!raw) return '';

    const escaped = raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    return escaped
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  });

  ngOnInit(): void {
    setTimeout(() => {
      this.animated.set(true);
    }, 60);
  }

  readonly activeInstrumentInfo = computed<InstrumentInfo | null>(() => {
    const instrument = this.activeModal();
    return instrument ? INSTRUMENT_INFO[instrument] : null;
  });

  readonly activeInstrumentMetrics = computed<ComponenteMetrics | null>(() => {
    const instrument = this.activeModal();
    if (!instrument) return null;
    const metricas = this.performanceData()?.metricas_por_componente ?? [];
    return metricas.find((m) => normalizeComponente(m.componente) === instrument) ?? null;
  });

  readonly activeInstrumentPatterns = computed<ErrorPattern[]>(() => {
    const instrument = this.activeModal();
    if (!instrument) return [];
    const padroes = this.performanceData()?.padroes_de_erro ?? [];

    return padroes.filter((p) => {
      const afetados = p.componentes_afetados ?? [];
      if (afetados.length === 0) return false;
      if (afetados.length > 1) {
        return normalizeComponente(afetados[1]) === instrument;
      }
      return normalizeComponente(afetados[0]) === instrument;
    });
  });

  isCoordinationPattern(padrao: ErrorPattern): boolean {
    return (padrao.componentes_afetados?.length ?? 0) > 1;
  }

  formatTendencia(tendencia: string | null | undefined): string {
    if (!tendencia) return '—';
    const key = tendencia.toLowerCase().trim();
    return TENDENCIA_LABELS[key] ?? tendencia;
  }

  tendenciaClass(tendencia: string | null | undefined): string {
    const t = (tendencia ?? '').toLowerCase().trim();
    if (t === 'estavel' || t === 'estável') return 'trend-stable';
    if (t === 'oscilante' || t === 'oscilando' || t.includes('levemente') || t.includes('oscilan')) return 'trend-mild';
    if (t) return 'trend-strong';
    return '';
  }

  formatGravidade(gravidade: string | null | undefined): string {
    if (!gravidade) return '—';
    return GRAVIDADE_LABELS[gravidade.toLowerCase()] ?? gravidade;
  }

  gravidadeClass(gravidade: string | null | undefined): string {
    const g = (gravidade ?? '').toLowerCase();
    if (g === 'alta') return 'severity-high';
    if (g === 'media') return 'severity-medium';
    return 'severity-low';
  }

  formatSignedMs(value: number | null | undefined): string {
    if (value === null || value === undefined) return '—';
    const rounded = Math.round(value);
    return `${rounded > 0 ? '+' : ''}${rounded} ms`;
  }

  onNovaAnalise(): void {
    this.retry.emit();
  }

  openModal(instrument: InstrumentModalType): void {
    this.activeModal.set(instrument);
  }

  closeModal(): void {
    this.activeModal.set(null);
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.activeModal()) {
      this.closeModal();
    }
  }
}
