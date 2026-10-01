import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { MidiTimeline } from './midi-timeline';
import { ReferenciaTimelineResponse } from '../../models/referencia.model';
import { AnaliseResponse } from '../../models/performance.model';

describe('MidiTimeline', () => {
  let component: MidiTimeline;
  let fixture: ComponentFixture<MidiTimeline>;

  const mockRefData: ReferenciaTimelineResponse = {
    id: 1,
    titulo: 'Rock Beat Básico',
    bpm: 120, // 500ms por beat
    compasso: '4/4',
    duracao_ms: 4000,
    total_notas: 4,
    caminho_audio: '/audio/test.mp3',
    notas: [
      { componente: 'chimbal', tempo: 0 },
      { componente: 'bumbo', tempo: 0 },
      { componente: 'chimbal', tempo: 500 },
      { componente: 'caixa', tempo: 1000 },
    ],
  };

  const mockPerformanceData: AnaliseResponse = {
    overall_acuracia_pct: 95,
    overall_timing_score: 90,
    overall_dinamica_score: 85,
    overall_dinamica_rms: 0.12,
    overall_score: 90,
    offset_ms: 0,
    total_notas_referencia: 4,
    total_notas_performance: 4,
    metricas_por_componente: [],
    padroes_de_erro: [],
    comparacoes_notas: [],
    feedback: 'Bom desempenho!',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MidiTimeline],
    }).compileComponents();

    fixture = TestBed.createComponent(MidiTimeline);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  it('deve renderizar o botao de voltar ao inicio a esquerda do botao de play', () => {
    const centerEl = fixture.nativeElement.querySelector('.transport-center');
    expect(centerEl).toBeTruthy();

    const buttons = centerEl.querySelectorAll('button');
    expect(buttons.length).toBeGreaterThanOrEqual(2);

    const firstBtn = buttons[0];
    const secondBtn = buttons[1];

    expect(firstBtn.classList.contains('rewind-btn')).toBeTrue();
    expect(firstBtn.querySelector('mat-icon')?.textContent?.trim()).toBe('skip_previous');
    expect(firstBtn.getAttribute('title')).toBe('Voltar ao início');

    expect(secondBtn.classList.contains('play-btn')).toBeTrue();
  });

  it('deve posicionar as notas no tempo 0 com offset visual para nao cortar bolinhas no inicio', () => {
    fixture.componentRef.setInput('data', mockRefData);
    fixture.detectChanges();

    const instruments = component.instruments();
    const chimbal = instruments.find((i) => i.id === 'hihat');
    expect(chimbal).toBeTruthy();

    const firstHit = chimbal?.hits[0];
    expect(firstHit).toBeTruthy();
    expect(firstHit?.tempoMs).toBe(0);
    // No tempo 0ms, deve estar posicionado em 150px (TRACK_START_OFFSET_PX) e não cortado em 0
    expect(firstHit?.xPx).toBe(150);
    expect(component.trackStartOffsetPx).toBe(150);
  });

  it('deve iniciar contagem de 4, 3, 2, 1 baseada no BPM em caso de referencia ao dar play pela primeira vez', fakeAsync(() => {
    fixture.componentRef.setInput('data', mockRefData);
    fixture.detectChanges();

    expect(component.isPerformanceAnalysis()).toBeFalse();
    expect(component.isCountingDown()).toBeFalse();

    // Inicia reprodução
    component.togglePlay();
    fixture.detectChanges();

    // Deve estar no 4
    expect(component.isCountingDown()).toBeTrue();
    expect(component.countdownValue()).toBe(4);
    expect(component.isPlaying()).toBeFalse();

    // Avança 1 beat (500ms para BPM 120) -> vai para o 3
    tick(500);
    fixture.detectChanges();
    expect(component.countdownValue()).toBe(3);
    expect(component.isPlaying()).toBeFalse();

    // Avança mais 1 beat -> vai para o 2
    tick(500);
    fixture.detectChanges();
    expect(component.countdownValue()).toBe(2);
    expect(component.isPlaying()).toBeFalse();

    // Avança mais 1 beat -> vai para o 1
    tick(500);
    fixture.detectChanges();
    expect(component.countdownValue()).toBe(1);
    expect(component.isPlaying()).toBeFalse();

    // Avança o último beat: contagem finaliza e playback inicia
    tick(500);
    fixture.detectChanges();
    expect(component.isCountingDown()).toBeFalse();
    expect(component.countdownValue()).toBeNull();
    expect(component.isPlaying()).toBeTrue();

    // Limpa reprodução
    component.togglePlay();
  }));

  it('nao deve iniciar contagem de 4, 3, 2, 1 caso seja analise de performance', () => {
    fixture.componentRef.setInput('data', mockRefData);
    fixture.componentRef.setInput('performanceData', mockPerformanceData);
    fixture.detectChanges();

    expect(component.isPerformanceAnalysis()).toBeTrue();

    component.togglePlay();
    fixture.detectChanges();

    // Não deve contar, deve dar play direto
    expect(component.isCountingDown()).toBeFalse();
    expect(component.isPlaying()).toBeTrue();

    component.togglePlay();
  });

  it('nao deve fazer contagem se pausar no meio da musica e der play novamente, mas deve fazer se clicar no botao de voltar ao inicio', fakeAsync(() => {
    fixture.componentRef.setInput('data', mockRefData);
    fixture.detectChanges();

    // Primeiro play -> contagem (4 beats x 500ms = 2000ms)
    component.togglePlay();
    tick(2000); // completa a contagem de 4, 3, 2, 1
    fixture.detectChanges();
    expect(component.isPlaying()).toBeTrue();

    // Simula que a música tocou um pouco e pausa
    component.seekTo(1000);
    component.togglePlay(); // pausa
    fixture.detectChanges();
    expect(component.isPlaying()).toBeFalse();
    expect(component.currentTimeMs()).toBe(1000);

    // Segundo play (no meio da música) -> não deve ter contagem
    component.togglePlay();
    fixture.detectChanges();
    expect(component.isCountingDown()).toBeFalse();
    expect(component.isPlaying()).toBeTrue();

    // Pausa novamente
    component.togglePlay();
    expect(component.isPlaying()).toBeFalse();

    // Clica no botão de voltar ao início
    const rewindBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.rewind-btn');
    rewindBtn.click();
    fixture.detectChanges();

    expect(component.currentTimeMs()).toBe(0);

    // Ao dar play novamente após rewind -> DEVE iniciar a contagem de 4, 3, 2, 1
    component.togglePlay();
    fixture.detectChanges();

    expect(component.isCountingDown()).toBeTrue();
    expect(component.countdownValue()).toBe(4);

    tick(2000);
    fixture.detectChanges();
    expect(component.isCountingDown()).toBeFalse();
    expect(component.isPlaying()).toBeTrue();

    component.togglePlay();
  }));

  it('deve cancelar a contagem regressiva se o usuario clicar no botao play/stop durante a contagem', fakeAsync(() => {
    fixture.componentRef.setInput('data', mockRefData);
    fixture.detectChanges();

    component.togglePlay();
    fixture.detectChanges();

    expect(component.countdownValue()).toBe(4);

    tick(500);
    fixture.detectChanges();
    expect(component.countdownValue()).toBe(3);

    // Clica para parar durante a contagem
    component.togglePlay();
    fixture.detectChanges();

    expect(component.isCountingDown()).toBeFalse();
    expect(component.countdownValue()).toBeNull();
    expect(component.isPlaying()).toBeFalse();

    // Ao dar play depois, deve reiniciar a contagem pois não tocou ainda
    component.togglePlay();
    fixture.detectChanges();
    expect(component.countdownValue()).toBe(4);

    tick(2000);
    fixture.detectChanges();
    expect(component.isPlaying()).toBeTrue();

    component.togglePlay();
  }));

  it('deve emitir som de clique na contagem apenas se o metronomo estiver ativo', fakeAsync(() => {
    fixture.componentRef.setInput('data', mockRefData);
    fixture.detectChanges();

    const scheduleClickSpy = spyOn<any>(component, 'scheduleMetronomeClick');

    // Metrônomo desativado (padrão)
    expect(component.isMetronomeActive()).toBeFalse();
    component.togglePlay();
    fixture.detectChanges();

    expect(scheduleClickSpy).not.toHaveBeenCalled();

    tick(2000);
    fixture.detectChanges();
    component.togglePlay(); // pausa
    scheduleClickSpy.calls.reset();

    // Agora ativa o metrônomo e volta ao início
    component.rewind();
    component.toggleMetronome();
    fixture.detectChanges();
    expect(component.isMetronomeActive()).toBeTrue();

    component.togglePlay();
    fixture.detectChanges();

    // No tempo 4
    expect(scheduleClickSpy).toHaveBeenCalledWith(false, 0);
    scheduleClickSpy.calls.reset();

    // No tempo 3
    tick(500);
    expect(scheduleClickSpy).toHaveBeenCalledWith(false, 0);
    scheduleClickSpy.calls.reset();

    // No tempo 2
    tick(500);
    expect(scheduleClickSpy).toHaveBeenCalledWith(false, 0);
    scheduleClickSpy.calls.reset();

    // No tempo 1
    tick(500);
    expect(scheduleClickSpy).toHaveBeenCalledWith(false, 0);

    tick(500);
    fixture.detectChanges();
    component.togglePlay();
  }));

  it('deve adicionar 1 compasso extra de silencio no final da trilha', () => {
    fixture.componentRef.setInput('data', mockRefData);
    fixture.detectChanges();

    // mockRefData tem 4000ms de duração (2 compassos de 2000ms)
    // Com 1 compasso extra de silêncio, a duração total deve ser 3 compassos (6000ms)
    const msMeasure = component.msPerMeasure(); // 2000ms
    expect(component.totalDurationMs()).toBe(6000);
    expect(component.measures().length).toBe(3);
  });

  it('deve parar ao chegar no final da trilha e nao voltar ao inicio automaticamente', () => {
    fixture.componentRef.setInput('data', mockRefData);
    fixture.detectChanges();

    const total = component.totalDurationMs();
    (component as any).startPlayback();
    expect(component.isPlaying()).toBeTrue();

    // Simula que o tempo ultrapassou o total da trilha
    (component as any).lastFrameTime = performance.now() - 100;
    component.currentTimeMs.set(total - 10);
    (component as any).tick();

    // Deve parar de reproduzir
    expect(component.isPlaying()).toBeFalse();
    // NÃO deve ter voltado para 0 automaticamente, deve estar parado no final
    expect(component.currentTimeMs()).toBe(total);
  });
});
