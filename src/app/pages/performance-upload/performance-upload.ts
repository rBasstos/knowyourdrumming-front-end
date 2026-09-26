import { Component, inject, input, numberAttribute, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { trigger, transition, style, animate } from '@angular/animations';
import { ReferenciaTimelineResponse } from '../../models/referencia.model';
import { ReferenciaService } from '../../services/referencia';
import { MidiTimeline } from '../../components/midi-timeline/midi-timeline';
import { LoadingSpinner } from '../../components/loading-spinner/loading-spinner';
import { PerformanceResult } from '../../components/performance-result/performance-result';
import { PerformanceService } from '../../services/performance';
import { AnaliseResponse } from '../../models/performance.model';

export type PerformanceUploadStep = 'upload' | 'loading' | 'result';

@Component({
  selector: 'app-performance-upload',
  imports: [
    CommonModule,
    RouterLink,
    MatIconModule,
    MidiTimeline,
    LoadingSpinner,
    PerformanceResult,
  ],
  templateUrl: './performance-upload.html',
  styleUrl: './performance-upload.scss',
  animations: [
    trigger('fadeIn', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(-10px)' }),
        animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' })),
      ]),
    ]),
    trigger('cardFadeIn', [
      transition(':enter', [
        style({ opacity: 0, transform: 'scale(0.96) translateY(12px)' }),
        animate('350ms 80ms cubic-bezier(0.16, 1, 0.3, 1)', style({ opacity: 1, transform: 'scale(1) translateY(0)' })),
      ]),
    ]),
  ],
})
export class PerformanceUpload implements OnInit {
  private readonly referenciaService = inject(ReferenciaService);
  private readonly performanceService = inject(PerformanceService);

  readonly trilhaData = signal<ReferenciaTimelineResponse | null>(null);
  readonly analiseResult = signal<AnaliseResponse | null>(null);

  readonly step = signal<PerformanceUploadStep>('upload');

  readonly scoreFinal = signal<number | null>(null);
  readonly acuraciaGeral = signal<number | null>(null);
  readonly timingScore = signal<number | null>(null);
  readonly performanceAudioUrl = signal<string | null>(null);

  isDragging = signal(false);
  selectedFile = signal<File | null>(null);
  errorMessage = signal<string | null>(null);
  refId = input.required({ transform: numberAttribute });
  bpm = signal<number | undefined>(undefined);
  titulo = signal<string | undefined>(undefined);
  compasso = signal<string | undefined>(undefined);

  readonly acceptedExtensions = ['.mp3', '.wav', '.m4a'];
  readonly acceptedMimeTypes = ['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/wave'];

  ngOnInit(): void {
    this.referenciaService.obterTrilhaReferencia(this.refId()).subscribe({
      next: (res) => {
        this.titulo.set(res?.titulo);
        this.bpm.set(res?.bpm);
        this.compasso.set(res?.compasso);
        this.trilhaData.set(res);
      },
      error: (err) => {
        console.error('Erro ao buscar timeline da referência 1:', err);
      }
    });
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.handleFile(files[0]);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.handleFile(input.files[0]);
    }
  }

  handleFile(file: File): void {
    this.errorMessage.set(null);

    const fileName = file.name.toLowerCase();
    const hasValidExtension = this.acceptedExtensions.some((ext) => fileName.endsWith(ext));
    const hasValidType = file.type ? (file.type.startsWith('audio/') || this.acceptedMimeTypes.includes(file.type)) : true;

    if (!hasValidExtension && !hasValidType) {
      this.errorMessage.set('Formato não suportado. Por favor, selecione um arquivo MP3, WAV ou M4A.');
      return;
    }

    this.selectedFile.set(file);
  }

  private currentBlobUrl: string | null = null;

  removeFile(event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
      this.currentBlobUrl = null;
    }
    this.performanceAudioUrl.set(null);
    this.selectedFile.set(null);
    this.errorMessage.set(null);
  }

  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  onUploadSubmit(): void {
    const file = this.selectedFile();
    if (!file) return;

    this.step.set('loading');
    this.errorMessage.set(null);

    this.performanceService.analisarPerformance(this.refId(), file).subscribe({
      next: (res) => {
        if (this.currentBlobUrl) {
          URL.revokeObjectURL(this.currentBlobUrl);
        }
        this.currentBlobUrl = URL.createObjectURL(file);
        this.performanceAudioUrl.set(this.currentBlobUrl);

        this.analiseResult.set(res);
        this.scoreFinal.set(Math.round(res.overall_score));
        this.acuraciaGeral.set(Math.round(res.overall_acuracia_pct));
        this.timingScore.set(Math.round(res.overall_timing_score));
        this.step.set('result');
      },
      error: (err) => {
        console.error('Erro na análise da performance:', err);
        this.errorMessage.set(
          err.error?.detail || 'Erro ao processar o áudio. Verifique o arquivo e tente novamente.'
        );
        this.step.set('upload');
      }
    });
  }

  resetUpload(): void {
    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
      this.currentBlobUrl = null;
    }
    this.performanceAudioUrl.set(null);
    this.selectedFile.set(null);
    this.errorMessage.set(null);
    this.scoreFinal.set(null);
    this.acuraciaGeral.set(null);
    this.timingScore.set(null);
    this.analiseResult.set(null);
    this.step.set('upload');
  }

  setStep(newStep: PerformanceUploadStep): void {
    this.step.set(newStep);
  }
}
