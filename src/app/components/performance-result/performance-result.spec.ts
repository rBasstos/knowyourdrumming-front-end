import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PerformanceResult } from './performance-result';

describe('PerformanceResult', () => {
  let component: PerformanceResult;
  let fixture: ComponentFixture<PerformanceResult>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PerformanceResult],
    }).compileComponents();

    fixture = TestBed.createComponent(PerformanceResult);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should calculate semicircle offset for value 50 when animated', () => {
    component.animated.set(true);
    fixture.componentRef.setInput('scoreFinal', 50);
    fixture.detectChanges();
    expect(component.scoreFinalOffset()).toBeCloseTo(component.largeCircumference * 0.5, 1);
  });

  it('should format **bold** text in feedback into <strong> tags', () => {
    fixture.componentRef.setInput('performanceData', {
      overall_acuracia_pct: 90,
      overall_timing_score: 85,
      overall_dinamica_score: 80,
      overall_dinamica_rms: 0.1,
      overall_score: 85,
      offset_ms: 10,
      total_notas_referencia: 100,
      total_notas_performance: 100,
      metricas_por_componente: [],
      padroes_de_erro: [],
      comparacoes_notas: [],
      feedback: 'O bumbo com **+37 ms** desacelerou.',
    });
    fixture.detectChanges();

    expect(component.formattedFeedback()).toContain('<strong>+37 ms</strong>');
  });

  it('should open and close modals for each instrument', () => {
    expect(component.activeModal()).toBeNull();

    component.openModal('chimbal');
    fixture.detectChanges();
    expect(component.activeModal()).toBe('chimbal');
    let titleEl = fixture.nativeElement.querySelector('.modal-title');
    expect(titleEl?.textContent?.trim()).toBe('Chimbal');

    component.openModal('caixa');
    fixture.detectChanges();
    expect(component.activeModal()).toBe('caixa');
    titleEl = fixture.nativeElement.querySelector('.modal-title');
    expect(titleEl?.textContent?.trim()).toBe('Caixa');

    component.openModal('bumbo');
    fixture.detectChanges();
    expect(component.activeModal()).toBe('bumbo');
    titleEl = fixture.nativeElement.querySelector('.modal-title');
    expect(titleEl?.textContent?.trim()).toBe('Bumbo');

    component.closeModal();
    fixture.detectChanges();
    expect(component.activeModal()).toBeNull();
    expect(fixture.nativeElement.querySelector('.modal-overlay')).toBeNull();
  });

  it('should close modal on escape key', () => {
    component.openModal('chimbal');
    expect(component.activeModal()).toBe('chimbal');

    component.onEscapeKey();
    expect(component.activeModal()).toBeNull();
  });

  describe('temporal trend formatting and styling', () => {
    it('should format oscilante trend label correctly', () => {
      expect(component.formatTendencia('oscilante')).toBe('Oscilante');
      expect(component.formatTendencia('OSCILANTE')).toBe('Oscilante');
      expect(component.formatTendencia('oscilando')).toBe('Oscilante');
    });

    it('should return yellow trend class (trend-mild) for oscilante', () => {
      expect(component.tendenciaClass('oscilante')).toBe('trend-mild');
      expect(component.tendenciaClass('OSCILANTE')).toBe('trend-mild');
      expect(component.tendenciaClass('oscilando')).toBe('trend-mild');
    });
  });

  describe('instrument modal content', () => {
    const metrica = (componente: string) => ({
      componente,
      notas_totais: 10,
      hits: 8,
      misses: 2,
      extras: 1,
      acuracia_pct: 73,
      avg_desvio_de_timing: 22,
      std_desvio_de_timing: 12,
      avg_desvio_de_intensidade: 0,
      rms_desvio_de_intensidade: 0,
      tendencia_temporal: 'atrasando levemente',
      tendencia_da_dinamica: '',
    });

    beforeEach(() => {
      fixture.componentRef.setInput('performanceData', {
        overall_acuracia_pct: 90,
        overall_timing_score: 85,
        overall_dinamica_score: 0,
        overall_dinamica_rms: 0,
        overall_score: 85,
        offset_ms: 0,
        total_notas_referencia: 30,
        total_notas_performance: 30,
        metricas_por_componente: [metrica('chimbal'), metrica('caixa'), metrica('bumbo')],
        padroes_de_erro: [
          { descricao: 'Chimbal atrasado', frequencia: 8, gravidade: 'media', componentes_afetados: ['chimbal'] },
          { descricao: 'Bumbo oscilando', frequencia: 8, gravidade: 'alta', componentes_afetados: ['bumbo'] },
          { descricao: 'Atrasa caixa após chimbal', frequencia: 3, gravidade: 'alta', componentes_afetados: ['chimbal', 'caixa'] },
        ],
        comparacoes_notas: [],
        feedback: '',
      });
      fixture.detectChanges();
    });

    it('should expose the metrics of the active instrument', () => {
      component.openModal('caixa');
      expect(component.activeInstrumentMetrics()?.componente).toBe('caixa');
    });

    it('should show coordination patterns only for the second instrument of the array', () => {
      component.openModal('chimbal');
      expect(component.activeInstrumentPatterns().map((p) => p.descricao)).toEqual(['Chimbal atrasado']);

      component.openModal('caixa');
      expect(component.activeInstrumentPatterns().map((p) => p.descricao)).toEqual(['Atrasa caixa após chimbal']);

      component.openModal('bumbo');
      expect(component.activeInstrumentPatterns().map((p) => p.descricao)).toEqual(['Bumbo oscilando']);
    });

    it('should render metrics and patterns inside the modal', () => {
      component.openModal('caixa');
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      expect(el.querySelectorAll('.instrument-metric').length).toBeGreaterThan(0);
      expect(el.querySelectorAll('.error-pattern-item').length).toBe(1);
      expect(el.querySelector('.pattern-tag')).toBeTruthy();
    });

    it('should display oscilante trend in yellow badge when metric has tendencia_temporal oscilante', () => {
      const caixaMetric = metrica('caixa');
      caixaMetric.tendencia_temporal = 'oscilante';

      fixture.componentRef.setInput('performanceData', {
        overall_acuracia_pct: 90,
        overall_timing_score: 85,
        overall_dinamica_score: 0,
        overall_dinamica_rms: 0,
        overall_score: 85,
        offset_ms: 0,
        total_notas_referencia: 30,
        total_notas_performance: 30,
        metricas_por_componente: [caixaMetric],
        padroes_de_erro: [],
        comparacoes_notas: [],
        feedback: '',
      });
      component.openModal('caixa');
      fixture.detectChanges();

      const badge: HTMLElement | null = fixture.nativeElement.querySelector('.trend-badge');
      expect(badge?.textContent?.trim()).toBe('Oscilante');
      expect(badge?.classList.contains('trend-mild')).toBeTrue();
    });
  });
});
