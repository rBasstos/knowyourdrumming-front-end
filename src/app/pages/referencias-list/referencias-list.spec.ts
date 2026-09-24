import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ReferenciasList } from './referencias-list';

describe('ReferenciasList', () => {
  let component: ReferenciasList;
  let fixture: ComponentFixture<ReferenciasList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReferenciasList]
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
