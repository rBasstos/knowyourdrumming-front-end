import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { PerformanceUpload } from './performance-upload';

describe('PerformanceUpload', () => {
  let component: PerformanceUpload;
  let fixture: ComponentFixture<PerformanceUpload>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PerformanceUpload],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PerformanceUpload);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
