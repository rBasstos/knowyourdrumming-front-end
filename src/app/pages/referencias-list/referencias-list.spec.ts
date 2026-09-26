import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ReferenciasList } from './referencias-list';

describe('ReferenciasList', () => {
  let component: ReferenciasList;
  let fixture: ComponentFixture<ReferenciasList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReferenciasList],
      providers: [provideHttpClient(), provideRouter([]), provideNoopAnimations()],
    })
    .compileComponents();

    fixture = TestBed.createComponent(ReferenciasList);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
