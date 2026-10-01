import {
  Component,
  AfterViewInit,
  OnDestroy,
  ViewChild,
  ElementRef,
  signal,
  computed,
  input,
  effect,
  HostListener,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ReferenciaTimelineResponse } from '../../models/referencia.model';
import { AnaliseResponse } from '../../models/performance.model';

export type HitType = 'on-time' | 'deviation' | 'extra' | 'miss' | 'reference';

export interface MidiHit {
  id: string;
  xPx: number;
  tempoMs: number;
  type: HitType;
  desvioMs?: number;
  tooltip?: string;
  targetXPx?: number;
}

export interface Instrument {
  id: string;
  name: string;
  iconPath: string;
  cssClass: string;
  hits: MidiHit[];
}

export interface BeatMarker {
  number: number;
  leftPx: number;
}

export interface MeasureInfo {
  number: number;
  leftPx: number;
  widthPx: number;
  beats: BeatMarker[];
}

export interface SeekMeasureMarker {
  number: number;
  leftPct: string;
}

export interface SeekHitMarker {
  id: string;
  leftPct: string;
  type: HitType;
}

const BEAT_WIDTH = 150;
export const TRACK_START_OFFSET_PX = 150; // Alinhado com a primeira faixa vertical (BEAT_WIDTH)
export const END_SILENCE_MEASURES = 0.5; 

@Component({
  selector: 'midi-timeline',
  imports: [MatIconModule],
  templateUrl: './midi-timeline.html',
  styleUrl: './midi-timeline.scss',
})
export class MidiTimeline implements AfterViewInit, OnDestroy {
  protected readonly Math = Math;
  readonly trackStartOffsetPx = TRACK_START_OFFSET_PX;

  @ViewChild('scrollContainer') scrollContainerRef!: ElementRef<HTMLDivElement>;
  @ViewChild('seekBar') seekBarRef!: ElementRef<HTMLDivElement>;
  @ViewChild('volumeSlider') volumeSliderRef?: ElementRef<HTMLDivElement>;

  readonly data = input<ReferenciaTimelineResponse | null>(null);
  readonly performanceData = input<AnaliseResponse | null>(null);
  readonly audioUrl = input<string | null>(null);

  readonly isPerformanceAnalysis = computed(() => !!this.performanceData());
  readonly isMetronomeActive = signal(false);

  readonly countdownValue = signal<number | null>(null);
  readonly isCountingDown = computed(() => this.countdownValue() !== null);
  private shouldCountdownOnNextPlay = true;
  private countdownTimeouts: any[] = [];

  readonly volume = signal(1.0);
  readonly isMuted = signal(false);
  private previousVolume = 1.0;

  readonly effectiveVolume = computed(() => (this.isMuted() ? 0 : this.volume()));
  readonly volumePct = computed(() => this.effectiveVolume() * 100 + '%');
  readonly hasAudio = computed(() => {
    const customAudio = this.audioUrl()?.trim();
    const refAudio = this.data()?.caminho_audio?.trim();
    return !!(customAudio || refAudio);
  });

  readonly resolvedAudioUrl = computed(() => {
    const customAudio = this.audioUrl()?.trim();
    const raw = customAudio || this.data()?.caminho_audio?.trim();
    if (!raw) return '';

    if (
      raw.startsWith('http://') ||
      raw.startsWith('https://') ||
      raw.startsWith('blob:') ||
      raw.startsWith('data:')
    ) {
      return raw;
    }

    const clean = raw.startsWith('/') ? raw.substring(1) : raw;
    return `http://localhost:8000/${clean}`;
  });

  private audio: HTMLAudioElement | null = null;
  private currentAudioUrl = '';
  private readonly audioDurationMs = signal<number>(0);

  readonly effectiveBpm = computed(() => this.data()?.bpm ?? 120);
  readonly effectiveCompasso = computed(() => this.data()?.compasso ?? '4/4');
  readonly effectiveDuracaoMs = computed(() => this.data()?.duracao_ms ?? 0);
  readonly effectiveNotas = computed(() => this.data()?.notas ?? []);
  readonly effectiveOffsetMs = computed(() => this.performanceData()?.offset_ms ?? 0);

  readonly beatWidth = BEAT_WIDTH;
  readonly msPerBeat = computed(() => 60000 / this.effectiveBpm());
  readonly pxPerMs = computed(() => BEAT_WIDTH / this.msPerBeat());

  readonly beatsPerMeasure = computed(() => {
    const comp = this.effectiveCompasso();
    const parts = comp.split('/');
    return parseInt(parts[0], 10) || 4;
  });

  readonly msPerMeasure = computed(() => this.beatsPerMeasure() * this.msPerBeat());
  readonly measureWidthPx = computed(() => this.beatsPerMeasure() * BEAT_WIDTH);

  private getAudioTimeForTimelineMs(timelineMs: number): number {
    const offset = this.effectiveOffsetMs();
    const audioMs = timelineMs + offset;
    return audioMs / 1000;
  }

  readonly totalDurationMs = computed(() => {
    let maxNoteMs = 0;
    const notas = this.effectiveNotas();
    if (notas.length > 0) {
      maxNoteMs = Math.max(...notas.map((n) => n.tempo));
    }

    const perf = this.performanceData();
    if (perf && perf.comparacoes_notas && perf.comparacoes_notas.length > 0) {
      for (const comp of perf.comparacoes_notas) {
        const isMiss = comp.status === 'miss' || comp.status === 'missed';
        const ev = isMiss ? comp.referencia : (comp.performance ?? comp.referencia);
        if (ev && ev.tempo > maxNoteMs) {
          maxNoteMs = ev.tempo;
        }
      }
    }

    const dur = this.effectiveDuracaoMs();
    const msMeasure = this.msPerMeasure();

    let contentMs = 0;
    if (maxNoteMs > 0) {
      if (dur > 0 && dur >= maxNoteMs && (dur - maxNoteMs) <= msMeasure * 1.5) {
        contentMs = dur;
      } else {
        contentMs = maxNoteMs;
      }
    } else if (dur > 0) {
      contentMs = dur;
    } else {
      const aDur = this.audioDurationMs();
      contentMs = aDur > 0 ? aDur : 4 * msMeasure;
    }

    const numMeasures = Math.max(1, Math.ceil(contentMs / msMeasure));
    return (numMeasures + END_SILENCE_MEASURES) * msMeasure;
  });

  readonly canvasWidth = computed(
    () => TRACK_START_OFFSET_PX + Math.ceil(this.totalDurationMs() * this.pxPerMs())
  );

  readonly measures = computed<MeasureInfo[]>(() => {
    const msPerMeas = this.msPerMeasure();
    const beats = this.beatsPerMeasure();
    const measureW = this.measureWidthPx();
    const beatW = BEAT_WIDTH;

    const totalMusicMs = Math.max(0, this.totalDurationMs());
    const count = Math.max(1, Math.ceil(totalMusicMs / msPerMeas));

    const list: MeasureInfo[] = [];
    for (let i = 0; i < count; i++) {
      const mLeftPx = TRACK_START_OFFSET_PX + i * measureW;
      const beatList: BeatMarker[] = [];
      for (let b = 0; b < beats; b++) {
        beatList.push({
          number: b + 1,
          leftPx: b * beatW,
        });
      }
      list.push({
        number: i + 1,
        leftPx: mLeftPx,
        widthPx: measureW,
        beats: beatList,
      });
    }
    return list;
  });

  readonly instruments = computed<Instrument[]>(() => {
    const pxPerMs = this.pxPerMs();

    const hihatHits: MidiHit[] = [];
    const snareHits: MidiHit[] = [];
    const kickHits: MidiHit[] = [];

    const addHit = (compName: string, hit: MidiHit) => {
      const comp = (compName || '').toLowerCase();
      if (comp === 'chimbal' || comp === 'hihat') {
        hihatHits.push(hit);
      } else if (comp === 'caixa' || comp === 'snare') {
        snareHits.push(hit);
      } else if (comp === 'bumbo' || comp === 'kick') {
        kickHits.push(hit);
      }
    };

    const perf = this.performanceData();
    if (perf && perf.comparacoes_notas && perf.comparacoes_notas.length > 0) {
      const LIMIAR_NO_TEMPO_MS = 18;

      perf.comparacoes_notas.forEach((comp, index) => {
        const isMiss = comp.status === 'miss' || comp.status === 'missed';
        const evento = isMiss ? comp.referencia : (comp.performance ?? comp.referencia);

        if (!evento) return;

        const timelineMs = evento.tempo;
        const xPx = TRACK_START_OFFSET_PX + timelineMs * pxPerMs;
        const desvio = comp.desvio_de_timing;

        let targetXPx: number | undefined;
        if (
          comp.referencia &&
          !isMiss &&
          desvio !== null &&
          desvio !== undefined &&
          Math.abs(desvio) > 0
        ) {
          targetXPx = TRACK_START_OFFSET_PX + comp.referencia.tempo * pxPerMs;
        }

        let type: HitType = 'on-time';
        let tooltip = 'No tempo';

        if (isMiss) {
          type = 'miss';
          tooltip = 'Nota não tocada';
        } else if (comp.status === 'extra') {
          type = 'extra';
          tooltip = 'Nota extra';
        } else {
          if (desvio !== null && desvio !== undefined) {
            const absDesvio = Math.abs(desvio);
            const sinal = desvio > 0 ? '+' : '';
            const msStr = `${sinal}${Math.round(desvio)}ms`;

            if (absDesvio > LIMIAR_NO_TEMPO_MS) {
              type = 'deviation';
              const direcao = desvio < 0 ? 'adiantada' : 'atrasada';
              if (absDesvio < 30) {
                tooltip = `Levemente ${direcao} (${msStr})`;
              } else {
                const capitalizada = desvio < 0 ? 'Adiantada' : 'Atrasada';
                tooltip = `${capitalizada} (${msStr})`;
              }
            } else {
              type = 'on-time';
              tooltip = `No tempo (${msStr})`;
            }
          }
        }

        addHit(evento.componente, {
          id: `${evento.componente}-${index}-${evento.tempo}`,
          xPx,
          tempoMs: evento.tempo,
          type,
          desvioMs: desvio ?? undefined,
          tooltip,
          targetXPx,
        });
      });
    } else {
      const notas = this.effectiveNotas();
      notas.forEach((nota, index) => {
        const timelineMs = nota.tempo;
        const xPx = TRACK_START_OFFSET_PX + timelineMs * pxPerMs;
        addHit(nota.componente, {
          id: `${nota.componente}-${index}-${nota.tempo}`,
          xPx,
          tempoMs: nota.tempo,
          type: 'reference',
        });
      });
    }

    return [
      { id: 'hihat', name: 'Chimbal', iconPath: '/icons/hi-hat.png', cssClass: 'row-hihat', hits: hihatHits },
      { id: 'snare', name: 'Caixa',   iconPath: '/icons/snare.png',  cssClass: 'row-snare', hits: snareHits },
      { id: 'kick',  name: 'Bumbo',   iconPath: '/icons/kick.png',   cssClass: 'row-kick',  hits: kickHits },
    ];
  });

  readonly currentTimeMs = signal(0);
  readonly isPlaying = signal(false);

  readonly progress = computed(() => {
    const total = this.totalDurationMs();
    return total > 0 ? this.currentTimeMs() / total : 0;
  });

  readonly playheadX = computed(() => this.currentTimeMs() * this.pxPerMs());
  readonly seekPct = computed(() => this.progress() * 100 + '%');

  readonly formattedCurrentTime = computed(() => this.formatTime(this.currentTimeMs()));
  readonly formattedTotalTime = computed(() => this.formatTime(this.totalDurationMs()));

  readonly canvasTranslateX = signal(0);
  readonly playheadScreenX = signal(0);

  private cachedViewportW = 0;
  private animFrameId: number | null = null;
  private lastFrameTime = 0;
  private isDraggingSeek = false;
  private audioCtx: AudioContext | null = null;
  private nextBeatIndex = 0;

  readonly seekBarMeasures = computed<SeekMeasureMarker[]>(() => {
    const totalMs = this.totalDurationMs();
    if (totalMs <= 0) return [];
    return this.measures().map((m) => {
      const measMs = (m.number - 1) * this.msPerMeasure();
      return {
        number: m.number,
        leftPct: (measMs / totalMs) * 100 + '%',
      };
    });
  });

  readonly seekHitMarkers = computed<SeekHitMarker[]>(() => {
    const totalMs = this.totalDurationMs();
    if (totalMs <= 0) return [];
    const list: SeekHitMarker[] = [];
    for (const inst of this.instruments()) {
      for (const hit of inst.hits) {
        const timelineMs = hit.tempoMs;
        const pct = Math.max(0, Math.min(100, (timelineMs / totalMs) * 100));
        list.push({
          id: hit.id,
          leftPct: pct + '%',
          type: hit.type,
        });
      }
    }
    return list;
  });

  constructor() {
    effect(() => {
      const url = this.resolvedAudioUrl();
      this.setupAudio(url);
    });

    effect(() => {
      this.data();
      this.performanceData();
      this.shouldCountdownOnNextPlay = true;
      this.cancelCountdown();
    });
  }

  ngAfterViewInit(): void {
    this.updateViewportWidth();
    this.updateScrollAndPlayhead();
  }

  ngOnDestroy(): void {
    this.cancelCountdown();
    this.pausePlayback();
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.updateViewportWidth();
    this.updateScrollAndPlayhead();
  }

  private updateViewportWidth(): void {
    const el = this.scrollContainerRef?.nativeElement;
    if (el && el.clientWidth > 0) {
      this.cachedViewportW = el.clientWidth;
    }
  }

  private setupAudio(url: string): void {
    if (url === this.currentAudioUrl && this.audio) {
      return;
    }
    this.currentAudioUrl = url;

    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
      this.audioDurationMs.set(0);
    }

    if (!url) return;

    this.audio = new Audio(url);
    this.audio.preload = 'auto';
    this.audio.volume = this.effectiveVolume();

    this.audio.addEventListener('loadedmetadata', () => {
      if (this.audio && Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.audioDurationMs.set(this.audio.duration * 1000);
      }
    });

    this.audio.addEventListener(
      'canplay',
      () => {
        if (this.audio && !this.isPlaying() && this.currentTimeMs() === 0) {
          this.setAudioPosition(this.getAudioTimeForTimelineMs(0));
        }
      },
      { once: true }
    );

    this.audio.addEventListener('ended', () => {
      if (this.currentTimeMs() >= this.totalDurationMs() - 100) {
        this.pausePlayback();
        this.shouldCountdownOnNextPlay = true;
      }
    });

    this.audio.addEventListener('error', () => {
      const err = this.audio?.error;
      console.warn('Erro no elemento de áudio:', err?.code, err?.message);
    });
  }

  toggleMute(): void {
    if (this.isMuted() || this.volume() === 0) {
      this.isMuted.set(false);
      if (this.volume() === 0) {
        this.setVolume(this.previousVolume > 0 ? this.previousVolume : 1.0);
      } else if (this.audio) {
        this.audio.volume = this.effectiveVolume();
      }
    } else {
      this.previousVolume = this.volume();
      this.isMuted.set(true);
      if (this.audio) {
        this.audio.volume = 0;
      }
    }
  }

  setVolume(val: number): void {
    const clamped = Math.max(0, Math.min(1, val));
    this.volume.set(clamped);

    if (clamped > 0 && this.isMuted()) {
      this.isMuted.set(false);
    } else if (clamped === 0) {
      this.isMuted.set(true);
    }

    if (this.audio) {
      this.audio.volume = this.effectiveVolume();
    }
  }

  onVolumeMouseDown(event: MouseEvent): void {
    event.preventDefault();
    this.updateVolumeFromMouse(event);

    const onMove = (e: MouseEvent) => this.updateVolumeFromMouse(e);
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  private updateVolumeFromMouse(event: MouseEvent): void {
    const el = this.volumeSliderRef?.nativeElement;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
    const ratio = rect.width > 0 ? x / rect.width : 0;
    this.setVolume(ratio);
  }

  togglePlay(): void {
    if (this.isCountingDown()) {
      this.cancelCountdown();
      this.shouldCountdownOnNextPlay = true;
      return;
    }

    if (this.isPlaying()) {
      this.pausePlayback();
    } else {
      if (!this.isPerformanceAnalysis() && this.shouldCountdownOnNextPlay) {
        this.startCountdown();
      } else {
        this.startPlayback();
      }
    }
  }

  cancelCountdown(): void {
    for (const t of this.countdownTimeouts) {
      clearTimeout(t);
    }
    this.countdownTimeouts = [];
    this.countdownValue.set(null);
  }

  private startCountdown(): void {
    this.cancelCountdown();
    this.shouldCountdownOnNextPlay = false;

    if (this.currentTimeMs() !== 0) {
      this.seekTo(0);
    }

    if (this.isMetronomeActive()) {
      this.resumeAudioContext();
    }

    const msPerBeat = this.msPerBeat();

    this.countdownValue.set(4);
    if (this.isMetronomeActive()) {
      this.scheduleMetronomeClick(false, 0);
    }

    const t3 = setTimeout(() => {
      this.countdownValue.set(3);
      if (this.isMetronomeActive()) {
        this.scheduleMetronomeClick(false, 0);
      }
    }, msPerBeat);

    const t2 = setTimeout(() => {
      this.countdownValue.set(2);
      if (this.isMetronomeActive()) {
        this.scheduleMetronomeClick(false, 0);
      }
    }, msPerBeat * 2);

    const t1 = setTimeout(() => {
      this.countdownValue.set(1);
      if (this.isMetronomeActive()) {
        this.scheduleMetronomeClick(false, 0);
      }
    }, msPerBeat * 3);

    const tGo = setTimeout(() => {
      this.countdownValue.set(null);
      this.countdownTimeouts = [];
      this.startPlayback();
    }, msPerBeat * 4);

    this.countdownTimeouts = [t3, t2, t1, tGo];
  }

  rewind(): void {
    this.cancelCountdown();
    this.pausePlayback();
    this.seekTo(0);
    this.shouldCountdownOnNextPlay = true;
  }

  goToEnd(): void {
    this.cancelCountdown();
    this.pausePlayback();
    this.seekTo(this.totalDurationMs());
  }

  private setAudioPosition(targetSec: number): void {
    if (!this.audio) return;

    if (targetSec < 0) {
      if (!this.audio.paused) {
        this.audio.pause();
      }
      this.audio.currentTime = 0;
    } else {
      const safeTargetSec = Math.max(0, targetSec);
      if (this.audio.readyState >= 1) {
        if (Math.abs(this.audio.currentTime - safeTargetSec) > 0.05) {
          this.audio.currentTime = safeTargetSec;
        }
      } else {
        this.audio.addEventListener(
          'loadedmetadata',
          () => {
            if (this.audio) {
              this.audio.currentTime = safeTargetSec;
            }
          },
          { once: true }
        );
      }
    }
  }

  seekTo(ms: number): void {
    if (this.isCountingDown()) {
      this.cancelCountdown();
    }

    const clamped = Math.max(0, Math.min(this.totalDurationMs(), ms));
    if (clamped > 0) {
      this.shouldCountdownOnNextPlay = false;
    }

    this.currentTimeMs.set(clamped);
    this.lastFrameTime = performance.now();
    this.updateNextBeatIndex(clamped);

    if (this.audio) {
      const targetSec = this.getAudioTimeForTimelineMs(clamped);
      this.setAudioPosition(targetSec);
      if (this.isPlaying() && targetSec >= 0 && this.audio.paused) {
        this.audio.play().catch((err) => {
          if (err.name !== 'AbortError') console.warn('Erro ao reproduzir áudio:', err);
        });
      }
    }

    this.updateScrollAndPlayhead();
  }

  private startPlayback(): void {
    if (this.currentTimeMs() >= this.totalDurationMs() - 100) {
      this.seekTo(0);
    }
    this.isPlaying.set(true);
    this.lastFrameTime = performance.now();

    if (this.isMetronomeActive()) {
      this.resumeAudioContext();
    }
    this.updateNextBeatIndex(this.currentTimeMs());

    if (this.audio) {
      const targetSec = this.getAudioTimeForTimelineMs(this.currentTimeMs());
      this.setAudioPosition(targetSec);
      if (targetSec >= 0) {
        this.audio.play().catch((err) => {
          if (err.name !== 'AbortError') {
            console.warn('Erro ao reproduzir áudio:', err);
          }
        });
      }
    }

    this.tick();
  }

  private pausePlayback(): void {
    this.isPlaying.set(false);

    if (this.audio && !this.audio.paused) {
      this.audio.pause();
    }

    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  private tick = (): void => {
    if (!this.isPlaying()) return;

    if (!this.isDraggingSeek) {
      const now = performance.now();
      const delta = now - this.lastFrameTime;
      this.lastFrameTime = now;

      const currentMs = this.currentTimeMs();
      const nextMs = currentMs + delta;

      if (nextMs >= this.totalDurationMs()) {
        this.currentTimeMs.set(this.totalDurationMs());
        this.updateScrollAndPlayhead();
        this.pausePlayback();
        this.shouldCountdownOnNextPlay = true;
        return;
      }

      this.currentTimeMs.set(nextMs);
      this.updateScrollAndPlayhead();

      if (this.isMetronomeActive()) {
        const msPerBeat = this.msPerBeat();
        const beatsInMeasure = this.beatsPerMeasure();
        const totalMs = this.totalDurationMs();

        while (true) {
          const beatTimeMs = this.nextBeatIndex * msPerBeat;
          if (beatTimeMs > totalMs || beatTimeMs > nextMs) {
            break;
          }

          if (beatTimeMs >= currentMs) {
            const delayMs = beatTimeMs - currentMs;
            const delaySec = Math.max(0, delayMs / 1000);
            const isDownbeat = this.nextBeatIndex % beatsInMeasure === 0;
            this.scheduleMetronomeClick(isDownbeat, delaySec);
          }

          this.nextBeatIndex++;
        }
      }

      if (this.audio) {
        const prevTargetSec = this.getAudioTimeForTimelineMs(currentMs);
        const nextTargetSec = this.getAudioTimeForTimelineMs(nextMs);

        if (prevTargetSec < 0 && nextTargetSec >= 0) {
          this.audio.currentTime = Math.max(0, nextTargetSec);
          this.audio.play().catch((err) => {
            if (err.name !== 'AbortError') {
              console.warn('Erro ao iniciar áudio pós-espera:', err);
            }
          });
        }
      }
    }

    if (this.isPlaying()) {
      this.animFrameId = requestAnimationFrame(this.tick);
    }
  };

  private updateScrollAndPlayhead(): void {
    if (this.cachedViewportW === 0) {
      this.updateViewportWidth();
    }
    const viewportW = this.cachedViewportW || 800;
    const xPos = this.playheadX();
    const maxScroll = Math.max(0, this.canvasWidth() - viewportW);

    if (xPos <= maxScroll) {
      this.canvasTranslateX.set(xPos);
      this.playheadScreenX.set(0);
    } else {
      this.canvasTranslateX.set(maxScroll);
      this.playheadScreenX.set(xPos - maxScroll);
    }
  }

  onSeekMouseDown(event: MouseEvent): void {
    const wasPlaying = this.isPlaying();
    if (wasPlaying) {
      this.pausePlayback();
    }

    this.isDraggingSeek = true;
    this.seekFromMouseEvent(event);

    const onMove = (e: MouseEvent) => this.seekFromMouseEvent(e);
    const onUp = () => {
      this.isDraggingSeek = false;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      if (wasPlaying) {
        this.startPlayback();
      }
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  private seekFromMouseEvent(event: MouseEvent): void {
    const bar = this.seekBarRef?.nativeElement;
    if (!bar) return;

    const rect = bar.getBoundingClientRect();
    const x = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
    const ratio = rect.width > 0 ? x / rect.width : 0;
    this.seekTo(ratio * this.totalDurationMs());
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    switch (event.code) {
      case 'Space':
        event.preventDefault();
        this.togglePlay();
        break;
      case 'ArrowLeft':
        this.seekTo(this.currentTimeMs() - this.msPerBeat());
        break;
      case 'ArrowRight':
        this.seekTo(this.currentTimeMs() + this.msPerBeat());
        break;
      case 'Home':
        this.rewind();
        break;
      case 'End':
        this.goToEnd();
        break;
    }
  }

  toggleMetronome(): void {
    const next = !this.isMetronomeActive();
    this.isMetronomeActive.set(next);
    if (next) {
      this.resumeAudioContext();
      this.updateNextBeatIndex(this.currentTimeMs());
    }
  }

  private resumeAudioContext(): void {
    try {
      if (!this.audioCtx) {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          this.audioCtx = new AudioContextClass();
        }
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
    } catch (e) {
      console.warn('Erro ao inicializar AudioContext para metrônomo:', e);
    }
  }

  private updateNextBeatIndex(ms: number): void {
    if (ms <= 0) {
      this.nextBeatIndex = 0;
    } else {
      const msPerBeat = this.msPerBeat();
      this.nextBeatIndex = Math.ceil(ms / msPerBeat);
    }
  }

  private scheduleMetronomeClick(isDownbeat: boolean, delaySec: number): void {
    try {
      this.resumeAudioContext();
      if (!this.audioCtx) return;

      const startTime = this.audioCtx.currentTime + delaySec;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sine';


      const freq = isDownbeat ? 880 : 660;
      osc.frequency.setValueAtTime(freq, startTime);

      const peakVolume = isDownbeat ? 0.30 : 0.20;
      const duration = 0.035;

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peakVolume, startTime + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration + 0.005);
    } catch (e) {
      console.warn('Erro ao agendar clique do metrônomo:', e);
    }
  }

  private formatTime(ms: number): string {
    const totalSec = Math.max(0, ms) / 1000;
    const min = Math.floor(totalSec / 60);
    const sec = Math.floor(totalSec % 60);
    const dec = Math.floor((totalSec % 1) * 10);
    return `${min}:${sec.toString().padStart(2, '0')}.${dec}`;
  }
}
