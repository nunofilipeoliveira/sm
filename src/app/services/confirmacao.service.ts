import { Injectable } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { ConfirmacaoComponent } from '../shared/confirmacao/confirmacao.component';

export interface OpcoesConfirmacao {
  titulo: string;
  texto?: string;
  detalhes?: string[];
  /** Texto da ação, ex. "Apagar treino" (nunca só "OK"). */
  botaoConfirmar: string;
  botaoCancelar?: string;
  /** Ação destrutiva: botão vermelho. */
  perigo?: boolean;
}

/** Confirmação com o modal do tema, no lugar do confirm() nativo (v5, W11). Resolve true só se confirmar. */
@Injectable({
  providedIn: 'root'
})
export class ConfirmacaoService {

  constructor(private modalService: NgbModal) { }

  confirmar(o: OpcoesConfirmacao): Promise<boolean> {
    const ref = this.modalService.open(ConfirmacaoComponent, {
      ariaLabelledBy: 'confirmacao-titulo', ariaDescribedBy: 'confirmacao-texto', modalDialogClass: 'modal-fullscreen-sm-down'
    });
    Object.assign(ref.componentInstance, {
      titulo: o.titulo, texto: o.texto ?? '', detalhes: o.detalhes ?? [], botaoConfirmar: o.botaoConfirmar,
      botaoCancelar: o.botaoCancelar ?? 'Cancelar', perigo: !!o.perigo
    });
    return ref.result.then(r => r === true, () => false);
  }
}
