import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  ICONE_ESTADO, TEXTO_ESTADO, TEXTO_POSICAO, FisicoData, TreinoData, corDaEquipa, ehEvento, ehLigado, textoTipo, restoFisico, intervaloFisico,
  fisicosAntes, fisicosDepois, contrasteDe, tomEscuro, contagemFisico, ninguemFaz, rotuloContagem, ContagemRespostas
} from '../microCicloData';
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

  // v6 (R165): físicos ligados (as linhas do cartão) e o físico avulso (contorno "fora da pista", Q85)
  get antes(): FisicoData[] { return fisicosAntes(this.treino); }
  get depois(): FisicoData[] { return fisicosDepois(this.treino); }
  // v6.3: as horas num elemento à parte, que nunca parte (o resto pode passar à linha seguinte)
  horaFis(f: FisicoData): string { return intervaloFisico(f); }
  restoFis(f: FisicoData): string { return restoFisico(f, this.treino.local); }
  // v7 (R193): "8 de 14" (sem dados v7 não aparece) e o aviso com 0 participantes
  contagem(f: FisicoData): string | null { return ninguemFaz(f) ? null : contagemFisico(f, this.treino.numConvocados); }
  ninguem(f: FisicoData): boolean { return ninguemFaz(f); }
  rotuloResp(r: ContagemRespostas): string { return rotuloContagem(r); }
  get foraPista(): boolean { return this.treino.tipo === 'FISICO' && !ehLigado(this.treino) && !this.evento; }

  get rotulo(): string {
    const t = this.treino;
    const fis = (l: FisicoData[]) => l.map(f => `físico ${intervaloFisico(f)}${f.posicao ? ' ' + TEXTO_POSICAO[f.posicao] : ''}`
      + (ninguemFaz(f) ? ', ninguém faz o físico' : this.contagem(f) ? `, ${this.contagem(f)} fazem o físico` : ''));
    const partes = [
      (this.evento ? '' : '') + this.nomeCurto,
      nomeDia(deYyyymmdd(t.data)),
      ...fis(this.antes),
      (t.fisicos?.length ? 'pista ' : '') + this.horas,
      ...fis(this.depois),
      t.tipo !== 'ESCALAO' && !this.evento ? this.tipo : '',
      t.local ? 'local ' + t.local : '',
      TEXTO_ESTADO[t.estado],
      t.naoAprovadoATempo ? 'não aprovado a tempo' : '',
      this.evento ? '' : `${t.numConvocados} convocados`,
      t.respostas ? rotuloContagem(t.respostas)
        : t.numAusencias > 0 ? `${t.numAusencias} ${t.numAusencias === 1 ? 'avisou que não vem' : 'avisaram que não vêm'}` : '',
      this.sobreposto ? 'com sobreposição' : ''
    ];
    return partes.filter(p => p).join(', ');
  }
}
