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
});
