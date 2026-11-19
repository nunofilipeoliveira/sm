import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';

/**
 * Modal de confirmação do tema (v5, R154–R156; W11). Não se usa diretamente: use o ConfirmacaoService.
 *
 * Como usar (também para migrar os confirm() nativos que ainda existem fora do Micro Ciclo):
 *   if (!(await this.confirmacao.confirmar({ titulo: 'Apagar o treino?', texto: 'Sub-15, terça 18:00.',
 *         botaoConfirmar: 'Apagar treino', perigo: true }))) { return; }
 * O botão de confirmar tem sempre o texto da ação. O foco começa no "Cancelar" (o botão seguro);
 * Escape e o fundo cancelam. Abaixo de 576px ocupa o ecrã inteiro. Para resultados use o ToastrService, não um modal.
 */
@Component({
  selector: 'app-confirmacao',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './confirmacao.component.html',
  styleUrls: ['./confirmacao.component.scss']
})
export class ConfirmacaoComponent {
  @Input() titulo = '';
  @Input() texto = '';
  @Input() detalhes: string[] = [];
  @Input() botaoConfirmar = 'Confirmar';
  @Input() botaoCancelar = 'Cancelar';
  @Input() perigo = false;

  constructor(public modal: NgbActiveModal) { }
}
