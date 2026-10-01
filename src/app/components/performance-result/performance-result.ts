import { Component, computed, HostListener, input, OnInit, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MidiTimeline } from '../midi-timeline/midi-timeline';
import { ReferenciaTimelineResponse } from '../../models/referencia.model';
import { AnaliseResponse } from '../../models/performance.model';

export type InstrumentModalType = 'chimbal' | 'caixa' | 'bumbo';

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
