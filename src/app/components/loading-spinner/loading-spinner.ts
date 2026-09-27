import { Component, input } from '@angular/core';

@Component({
  selector: 'loading-spinner',
  imports: [],
  templateUrl: './loading-spinner.html',
  styleUrl: './loading-spinner.scss',
})
export class LoadingSpinner {
  readonly message = input<string>('Gerando análise da performance...');
  readonly submessage = input<string>('Processando áudio, calculando métricas e gerando feedback...');
}
