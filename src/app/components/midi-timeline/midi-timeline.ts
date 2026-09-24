import {
  Component,
  OnInit,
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
import { ReferenciaTimelineResponse, NoteEvent } from '../../models/referencia.model';

interface MidiHit {
  step: number;
}

interface Instrument {
  id: string;
  name: string;
  iconPath: string;
  cssClass: string;
  hits: MidiHit[];
}

const CELL_WIDTH = 40;
const RELIEF_MS = 2000;

@Component({
  selector: 'app-midi-timeline, midi-timeline',
  imports: [MatIconModule],
  templateUrl: './midi-timeline.html',
  styleUrl: './midi-timeline.scss',
})
export class MidiTimeline implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('scrollContainer') scrollContainerRef!: ElementRef<HTMLDivElement>;
  @ViewChild('seekBar') seekBarRef!: ElementRef<HTMLDivElement>;
  @ViewChild('volumeSlider') volumeSliderRef?: ElementRef<HTMLDivElement>;

  readonly data = input<ReferenciaTimelineResponse | null>(null);

  readonly volume = signal(1.0);
  readonly isMuted = signal(false);
  private previousVolume = 1.0;

  readonly effectiveVolume = computed(() => (this.isMuted() ? 0 : this.volume()));
  readonly volumePct = computed(() => (this.effectiveVolume() * 100) + '%');
  readonly hasAudio = computed(() => !!this.data()?.caminho_audio?.trim());

  readonly resolvedAudioUrl = computed(() => {
    const raw = this.data()?.caminho_audio?.trim();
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

  private audioBaseTime = 0;
  private audioBasePerf = 0;

  readonly cellWidth = CELL_WIDTH;

  readonly effectiveBpm = computed(() => this.data()?.bpm ?? 120);
  readonly effectiveCompasso = computed(() => this.data()?.compasso ?? '4/4');
  readonly effectiveDuracaoMs = computed(() => this.data()?.duracao_ms ?? 0);
  readonly effectiveNotas = computed(() => this.data()?.notas ?? []);

  readonly beatsPerMeasure = computed(() => {
    const comp = this.effectiveCompasso();
    const parts = comp.split('/');
    return parseInt(parts[0], 10) || 4;
  });

  readonly subdivsPerBeat = 2;
  readonly subdivsPerMeasure = computed(() => this.beatsPerMeasure() * this.subdivsPerBeat);
  readonly msPerSubdiv = computed(() => 60000 / this.effectiveBpm() / this.subdivsPerBeat);

  readonly totalDurationMs = computed(() => {
    const dur = this.effectiveDuracaoMs();
    if (dur > 0) return dur + RELIEF_MS;
    const aDur = this.audioDurationMs();
    if (aDur > 0) return aDur + RELIEF_MS;
    const notas = this.effectiveNotas();
    if (notas.length > 0) {
      const maxTempo = Math.max(...notas.map((n) => n.tempo));
      const msPerMeasure = this.subdivsPerMeasure() * this.msPerSubdiv();
      return (Math.ceil(maxTempo / msPerMeasure) * msPerMeasure || msPerMeasure) + RELIEF_MS;
    }
    return (8 * this.subdivsPerMeasure() * this.msPerSubdiv()) + RELIEF_MS;
  });

  readonly totalSteps = computed(() => {
    return Math.max(1, Math.ceil(this.totalDurationMs() / this.msPerSubdiv()));
  });

  readonly totalMeasures = computed(() => {
    return Math.max(1, Math.ceil(this.totalSteps() / this.subdivsPerMeasure()));
  });

  readonly canvasWidth = computed(() => this.totalSteps() * this.cellWidth);
  readonly steps = computed(() => Array.from({ length: this.totalSteps() }, (_, i) => i));

  readonly instruments = computed<Instrument[]>(() => {
    const notas = this.effectiveNotas();
    const msPerSub = this.msPerSubdiv();

    const hihatHits: MidiHit[] = [];
    const snareHits: MidiHit[] = [];
    const kickHits: MidiHit[] = [];

    for (const nota of notas) {
      const tempoComAlivio = nota.tempo + RELIEF_MS;
      const step = Math.round(tempoComAlivio / msPerSub);
      const comp = (nota.componente || '').toLowerCase();

      if (comp === 'chimbal' || comp === 'hihat') {
        hihatHits.push({ step });
      } else if (comp === 'caixa' || comp === 'snare') {
        snareHits.push({ step });
      } else if (comp === 'bumbo' || comp === 'kick') {
        kickHits.push({ step });
      }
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
  readonly playheadX = computed(() => this.progress() * this.canvasWidth());
  readonly currentStep = computed(() => Math.floor(this.currentTimeMs() / this.msPerSubdiv()));
  readonly seekPct = computed(() => this.progress() * 100 + '%');

  readonly formattedCurrentTime = computed(() => this.formatTime(this.currentTimeMs()));
  readonly formattedTotalTime = computed(() => this.formatTime(this.totalDurationMs()));

  readonly canvasTranslateX = signal(0);
  readonly playheadScreenX = signal(0);

  private cachedViewportW = 0;

  private animFrameId: number | null = null;
  private lastFrameTime = 0;

  private isDraggingSeek = false;

  constructor() {
    effect(() => {
      const url = this.resolvedAudioUrl();
      this.setupAudio(url);
    });
  }

  ngOnInit(): void {}

  ngAfterViewInit(): void {
    this.updateViewportWidth();
    this.updateScrollAndPlayhead();
  }

  ngOnDestroy(): void {
    this.stopPlayback();
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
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

    this.audio.addEventListener('play', () => {
      if (this.audio) {
        this.audioBaseTime = this.audio.currentTime * 1000 + RELIEF_MS;
        this.audioBasePerf = performance.now();
      }
    });

    this.audio.addEventListener('timeupdate', () => {
      if (this.audio && !this.audio.paused && !this.isDraggingSeek) {
        const audioMs = this.audio.currentTime * 1000;
        const curMs = audioMs + RELIEF_MS;
        const estimatedMs = this.audioBaseTime + (performance.now() - this.audioBasePerf);
        if (Math.abs(curMs - estimatedMs) > 60) {
          this.audioBaseTime = curMs;
          this.audioBasePerf = performance.now();
        }
      }
    });

    this.audio.addEventListener('ended', () => {
      this.pausePlayback();
      this.seekTo(0);
    });

    this.audio.addEventListener('error', (e) => {
      console.warn('Áudio não disponível ou erro ao carregar. Usando timer virtual.', e);
      if (this.audio) {
        this.audio = null;
        this.audioDurationMs.set(0);
      }
    });
  }

  isMeasureStart(step: number): boolean {
    return step % this.subdivsPerMeasure() === 0;
  }

  getHitAt(instrument: Instrument, step: number): MidiHit | undefined {
    return instrument.hits.find((h) => h.step === step);
  }

  seekBarMeasures(): number[] {
    return Array.from({ length: this.totalMeasures() }, (_, i) => i);
  }

  measureLeftPct(index: number): string {
    return (index / this.totalMeasures()) * 100 + '%';
  }

  seekTickHeight(step: number): string {
    let count = 0;
    for (const inst of this.instruments()) {
      if (inst.hits.some((h) => h.step === step)) count++;
    }
    return Math.max(2, count * 4) + 'px';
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
    if (this.isPlaying()) {
      this.pausePlayback();
    } else {
      this.startPlayback();
    }
  }

  rewind(): void {
    this.pausePlayback();
    this.seekTo(0);
  }

  goToEnd(): void {
    this.pausePlayback();
    this.seekTo(this.totalDurationMs());
  }

  seekTo(ms: number): void {
    const clamped = Math.max(0, Math.min(this.totalDurationMs(), ms));
    this.currentTimeMs.set(clamped);

    const now = performance.now();
    this.audioBaseTime = clamped;
    this.audioBasePerf = now;
    this.lastFrameTime = now;

    if (this.audio) {
      if (clamped < RELIEF_MS) {
        if (!this.audio.paused) {
          this.audio.pause();
        }
        this.audio.currentTime = 0;
      } else {
        const targetSec = (clamped - RELIEF_MS) / 1000;
        if (Math.abs(this.audio.currentTime - targetSec) > 0.05) {
          this.audio.currentTime = targetSec;
        }
        if (this.isPlaying() && this.audio.paused) {
          this.audio.play().catch((err) => console.warn(err));
        }
      }
    }

    this.updateScrollAndPlayhead();
  }

  private startPlayback(): void {
    if (this.currentTimeMs() >= this.totalDurationMs() - 100) {
      this.seekTo(0);
    }
    this.isPlaying.set(true);

    const now = performance.now();
    this.lastFrameTime = now;
    this.audioBaseTime = this.currentTimeMs();
    this.audioBasePerf = now;

    if (this.audio) {
      if (this.currentTimeMs() < RELIEF_MS) {
        this.audio.pause();
        this.audio.currentTime = 0;
      } else {
        const targetSec = (this.currentTimeMs() - RELIEF_MS) / 1000;
        if (Math.abs(this.audio.currentTime - targetSec) > 0.3) {
          this.audio.currentTime = targetSec;
        }

        this.audio.play().catch((err) => {
          console.warn('Erro ao reproduzir áudio (usando timer virtual):', err);
          this.audio = null;
        });
      }
    }

    this.tick();
  }

  private pausePlayback(): void {
    this.isPlaying.set(false);

    if (this.audio) {
      if (!this.audio.paused) {
        this.audio.pause();
      }
      if (this.currentTimeMs() >= RELIEF_MS && Number.isFinite(this.audio.currentTime)) {
        this.currentTimeMs.set(this.audio.currentTime * 1000 + RELIEF_MS);
        this.updateScrollAndPlayhead();
      }
    }

    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  private stopPlayback(): void {
    this.pausePlayback();
  }

  private tick = (): void => {
    if (!this.isPlaying()) return;

    if (!this.isDraggingSeek) {
      let nowMs: number;

      if (this.currentTimeMs() < RELIEF_MS) {
        const now = performance.now();
        const delta = now - this.lastFrameTime;
        this.lastFrameTime = now;
        nowMs = this.currentTimeMs() + delta;

        if (nowMs >= RELIEF_MS && this.audio) {
          const elapsedSinceReliefMs = nowMs - RELIEF_MS;
          this.audio.currentTime = Math.max(0, elapsedSinceReliefMs / 1000);
          this.audioBaseTime = nowMs;
          this.audioBasePerf = performance.now();
          this.audio.play().catch((err) => {
            console.warn('Erro ao iniciar áudio pós-alívio:', err);
          });
        }
      } else if (this.audio && !this.audio.paused) {
        nowMs = this.audioBaseTime + (performance.now() - this.audioBasePerf);

        if (this.audio.ended || nowMs >= this.totalDurationMs()) {
          this.pausePlayback();
          this.seekTo(0);
          return;
        }
      } else {
        const now = performance.now();
        const delta = now - this.lastFrameTime;
        this.lastFrameTime = now;
        nowMs = this.currentTimeMs() + delta;

        if (nowMs >= this.totalDurationMs()) {
          this.currentTimeMs.set(this.totalDurationMs());
          this.updateScrollAndPlayhead();
          this.pausePlayback();
          this.seekTo(0);
          return;
        }
      }

      this.currentTimeMs.set(nowMs);
      this.updateScrollAndPlayhead();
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
    if (wasPlaying && this.audio) {
      this.audio.pause();
    }

    this.isDraggingSeek = true;
    this.seekFromMouseEvent(event);

    const onMove = (e: MouseEvent) => this.seekFromMouseEvent(e);
    const onUp = () => {
      this.isDraggingSeek = false;
      if (wasPlaying) {
        this.startPlayback();
      }
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  private seekFromMouseEvent(event: MouseEvent): void {
    const bar = this.seekBarRef?.nativeElement;
    if (!bar) return;

    const rect = bar.getBoundingClientRect();
    const x = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
    const ratio = x / rect.width;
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
        this.seekTo(this.currentTimeMs() - this.msPerSubdiv() * 2);
        break;
      case 'ArrowRight':
        this.seekTo(this.currentTimeMs() + this.msPerSubdiv() * 2);
        break;
      case 'Home':
        this.rewind();
        break;
      case 'End':
        this.goToEnd();
        break;
    }
  }

  private formatTime(ms: number): string {
    const totalSec = ms / 1000;
    const min = Math.floor(totalSec / 60);
    const sec = Math.floor(totalSec % 60);
    const dec = Math.floor((totalSec % 1) * 10);
    return `${min}:${sec.toString().padStart(2, '0')}.${dec}`;
  }
}
