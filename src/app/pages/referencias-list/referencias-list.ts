import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { trigger, transition, style, animate, query, stagger } from '@angular/animations';

import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatRippleModule } from '@angular/material/core';

import { Referencia, ReferenciaTimelineResponse } from '../../models/referencia.model';
import { ReferenciaService } from '../../services/referencia';
import { Router } from '@angular/router';

@Component({
  selector: 'app-referencias-list',
  imports: [
    FormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatRippleModule,
  ],
  templateUrl: './referencias-list.html',
  styleUrl: './referencias-list.scss',
  animations: [
    trigger('listAnimation', [
      transition(':enter', [
        query('.ref-card', [
          style({ opacity: 0, transform: 'translateY(20px)' }),
          stagger(80, [
            animate('400ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
          ])
        ], { optional: true })
      ])
    ]),
    trigger('fadeIn', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(-10px)' }),
        animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ])
  ]
})
export class ReferenciasList implements OnInit {
  private readonly referenciaService = inject(ReferenciaService);
  private router = inject(Router)

  referencias = signal<Referencia[]>([]);
  busca = signal('');

  referenciasFiltradas = computed(() => {
    const termo = this.busca().toLowerCase().trim();
    const lista = this.referencias();

    if (!termo) return lista;

    return lista.filter(ref =>
      ref.titulo.toLowerCase().includes(termo) ||
      ref.bpm.toString().includes(termo) ||
      ref.compasso.toLowerCase().includes(termo) ||
      ref.dificuldade.toLowerCase().includes(termo)
    );
  });

  ngOnInit(): void {
    this.referenciaService.listarReferencias().subscribe({
      next: (data) => this.referencias.set(data),
      error: (err) => console.error('Erro ao carregar referências:', err)
    });
  }

  formatarNumero(id: number): string {
    return id.toString().padStart(2, '0');
  }

  dificuldadeInfo(dificuldade: string): { classe: string; label: string } {
    const d = (dificuldade || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

    if (d.includes('medio') || d.includes('intermediario')) {
      return { classe: 'intermediario', label: 'Intermediário' };
    }
    if (d.includes('dificil') || d.includes('avancado')) {
      return { classe: 'avancado', label: 'Avançado' };
    }
    return { classe: 'basico', label: 'Básico' };
  }

  onBuscaChange(valor: string): void {
    this.busca.set(valor);
  }

  selecionarReferencia(ref: Referencia): void {
    this.router.navigate(['/upload', ref.id])
  }
}
