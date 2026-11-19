import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ICONE_ESTADO, TEXTO_ESTADO, TreinoData, corDaEquipa, ehEvento, textoTipo, contrasteDe, tomEscuro } from '../microCicloData';
import { deYyyymmdd, intervalo, nomeDia } from '../micro-ciclo-datas';

// Cartão de um treino na grelha (só apresentação). Um <button>: Tab + Enter abre o detalhe (R25).
@Component({
  selector: 'app-treino-cartao',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './treino-cartao.component.html',
  styleUrls: ['./treino-cartao.component.scss']
})
export class TreinoCartaoComponent {
  @Input({ required: true }) treino!: TreinoData;
  @Output() abrir = new EventEmitter<TreinoData>();
  /** v3 (R69, opcional): "Aprovar" rápido, sem ajustes de convocatória. O contentor confirma e grava. */
  @Output() aprovar = new EventEmitter<TreinoData>();
  /** v4 (R86): "Copiar para outros dias", só para o ADMIN numa semana editável. */
  @Input() podeCopiar = false;
  @Output() copiar = new EventEmitter<TreinoData>();

  readonly textoEstado = TEXTO_ESTADO;
  readonly iconeEstado = ICONE_ESTADO;

  get horas(): string { return intervalo(this.treino.horaInicio, this.treino.horaFim); }
  get tipo(): string { return textoTipo(this.treino); }
  /** Cor guardada da equipa (época) ou a automática de antes. */
  private get base(): string { return corDaEquipa(this.evento ? (this.treino.idGrupo ?? 0) : this.treino.idEquipa, this.treino.corEquipa); }
  /** Fundo na cor escolhida, texto no contraste calculado, faixa e bordo no tom escuro. */
  get cor(): string { return this.base; }
  get corTexto(): string { return contrasteDe(this.base); }
  get corBordo(): string { return tomEscuro(this.base); }
  /** v5 (R123): evento do clube, sem equipa. */
  get evento(): boolean { return ehEvento(this.treino); }
  get nome(): string { return this.evento ? (this.treino.nomeGrupo ?? 'Evento') : this.treino.nomeEquipa; }
  get nomeCurto(): string { return this.nome + (this.treino.subGrupo ? ' ' + this.treino.subGrupo : ''); }

  get aprovavel(): boolean {
    return this.treino.estado === 'PENDENTE' && this.treino.podeAprovar && !this.treino.naoAprovadoATempo;
  }
  get sobreposto(): boolean { return (this.treino.avisos?.length ?? 0) > 0; }

  get rotulo(): string {
    const t = this.treino;
    const partes = [
      (this.evento ? '' : '') + this.nomeCurto,
      `${nomeDia(deYyyymmdd(t.data))} ${this.horas}`,
      t.tipo !== 'ESCALAO' && !this.evento ? this.tipo : '',
      t.local ? 'local ' + t.local : '',
      TEXTO_ESTADO[t.estado],
      t.naoAprovadoATempo ? 'não aprovado a tempo' : '',
      this.evento ? '' : `${t.numConvocados} convocados`,
      t.numAusencias > 0 ? `${t.numAusencias} ${t.numAusencias === 1 ? 'avisou que não vem' : 'avisaram que não vêm'}` : '',
      this.sobreposto ? 'com sobreposição' : ''
    ];
    return partes.filter(p => p).join(', ');
  }
}
