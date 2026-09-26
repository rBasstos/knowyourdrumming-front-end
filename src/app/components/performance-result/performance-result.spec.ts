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
});
