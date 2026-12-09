import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  FisicoData, SemanaClubeAtletaData, SIMBOLO_CLUBE_OMISSAO, corDaEquipa, equipaJogo, fisicosAntes, fisicosDepois, intervaloFisico,
  restoFisico, simboloClube, textoBalnearios, textoCasaFora, textoCategoria, textoTipo, tomEscuro
} from '../microCicloData';
import { deYyyymmdd, formataDiaMes, formataTimestamp, intervalo, nomeDia, paraYyyymmdd, hoje } from '../micro-ciclo-datas';
import { AcaoItem, EstadoTreinoAtleta, ItemSemanaAtleta, estadoDoTreino, fisicosDoAtleta, hhmm } from '../semana-atleta/semana-atleta-modelo';

/** O indicador de estado (texto curto + ícone + tom). O texto basta sem o ícone (sem rede não há Font Awesome); no confirmado é só o visto (✓), em texto pelo mesmo motivo. */
export interface IndicadorEstado { texto: string; icone: string; tom: 'ok' | 'nao' | 'aviso' | 'info' | 'neutro'; }

const INDICADOR: Record<EstadoTreinoAtleta, IndicadorEstado> = {
  POR_CONFIRMAR: { texto: 'Por responder', icone: 'fa-question', tom: 'aviso' },
  CONFIRMADO: { texto: '✓', icone: '', tom: 'ok' },
  MUDOU: { texto: 'Mudou: confirma', icone: 'fa-rotate-right', tom: 'aviso' },
  NAO_VOU: { texto: 'Não vais', icone: 'fa-circle-minus', tom: 'nao' },
  NAO_VOU_RECONFIRMAR: { texto: 'Mudou: confirma', icone: 'fa-rotate-right', tom: 'aviso' },
  PRAZO: { texto: 'Prazo terminado', icone: 'fa-lock', tom: 'neutro' },
  EM_REVISAO: { texto: 'Em revisão', icone: 'fa-pen-to-square', tom: 'info' },
  CANCELADO: { texto: 'Cancelado', icone: 'fa-ban', tom: 'nao' },
  REALIZADO: { texto: 'Realizado', icone: 'fa-check', tom: 'neutro' },
  INDISPONIVEL: { texto: 'Indisponível', icone: 'fa-ban', tom: 'nao' }
};

/** Estados em que o atleta tem de fazer alguma coisa: a linha abre-se sozinha e mostra as ações. */
const PEDE_RESPOSTA: ReadonlySet<EstadoTreinoAtleta> = new Set<EstadoTreinoAtleta>(['POR_CONFIRMAR', 'MUDOU', 'NAO_VOU_RECONFIRMAR']);

// Um item da semana do atleta (treino ou jogo), sempre como uma linha da agenda (hora, tipo, local e o indicador de
// estado); abre para os detalhes e as ações, e abre-se sozinha quando o atleta tem de responder (vista simples).
// Só apresenta: as ações sobem para a página. A cor da equipa só na faixa, nunca sob texto (R18).
@Component({
  selector: 'app-item-atleta',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './item-atleta.component.html',
  styleUrls: ['./item-atleta.component.scss']
})
export class ItemAtletaComponent implements OnChanges {
  @Input({ required: true }) item!: ItemSemanaAtleta;
  @Input() clube: SemanaClubeAtletaData | null = null;
  /** Na agenda com o filtro "Clube": mostra a etiqueta "Convocado" nos treinos do atleta (R17). */
  @Input() comEtiqueta = false;
  /** A ação em curso neste item ("A gravar…" no botão premido; todos desativados). */
  @Input() aGravar: AcaoItem | null = null;
  @Input() erro: string | null = null;
  /** Só na agenda: id e tabindex para o foco de "Ver" (o "Agora" não repete o id, R9). */
  @Input() ancora = false;
  @Output() acao = new EventEmitter<{ acao: AcaoItem; item: ItemSemanaAtleta; origem: HTMLElement }>();

  readonly formataTimestamp = formataTimestamp;
  readonly textoCategoria = textoCategoria;

  /** Q7/Q8: as opções "Afinal não vou" e "Retirar a confirmação" só aparecem depois de tocar em "✓ Vais · Alterar". */
  alterar = false;

  /** Um erro novo (409, rede) volta a abrir a linha, para a mensagem não ficar escondida (P4). */
  ngOnChanges(ch: SimpleChanges): void {
    if (ch['erro'] && this.erro) { this.abertoEscolhido = null; }
    // o gesto fecha quando o treino deixa de estar confirmado (retirado, "Não vou", prazo)
    if (ch['item'] && !(this.estado === 'CONFIRMADO' && this.item.meu?.podeResponder)) { this.alterar = false; }
  }

  get rotuloAlterar(): string { return `Vais. Alterar a resposta ao treino ${this.nome}, ${this.nomeDoDia} ${this.horaIni}`; }

  emitir(acao: AcaoItem, ev: Event): void {
    this.acao.emit({ acao, item: this.item, origem: ev.currentTarget as HTMLElement });
  }

  get idAncora(): string | null { return this.ancora ? 'mca-item-' + this.item.chave : null; }
  get idPainel(): string { return 'mca-painel-' + this.item.chave + (this.ancora ? '' : '-x'); }

  /** O estado do treino do atleta (só com os seus dados). */
  get estado(): EstadoTreinoAtleta | null { return this.item.meu ? estadoDoTreino(this.item.meu) : null; }
  get pedeResposta(): boolean { return !!this.estado && PEDE_RESPOSTA.has(this.estado) && !this.item.cancelado; }

  /** O indicador da linha: o estado do treino; no jogo, a convocatória; nos itens do clube, nada. */
  get indicador(): IndicadorEstado | null {
    const i = this.item;
    if (i.cancelado) { return INDICADOR.CANCELADO; }
    if (this.estado === 'PRAZO') {
      // Depois do início, o que interessa na agenda é a última resposta; "prazo terminado" fica no detalhe
      return this.confirmou ? INDICADOR.CONFIRMADO
        : i.meu?.ausencia ? { texto: 'Avisaste que não', icone: 'fa-circle-minus', tom: 'nao' } : INDICADOR.PRAZO;
    }
    if (this.estado) { return INDICADOR[this.estado]; }
    if (i.jogo && i.doAtleta) {
      return this.convocado ? { texto: 'Convocado', icone: 'fa-check', tom: 'ok' } : { texto: 'Jogo da tua equipa', icone: 'fa-users', tom: 'neutro' };
    }
    // Treino do atleta sem os seus dados (erro parcial) ou no filtro "Clube": a etiqueta distingue-o (R17)
    return i.doAtleta && this.comEtiqueta ? { texto: 'Convocado', icone: 'fa-check', tom: 'neutro' } : null;
  }

  // --- Abrir e fechar a linha (estado local: o ngFor com trackBy mantém o componente entre leituras) ------------
  private abertoEscolhido: boolean | null = null;
  /** Há alguma coisa para mostrar ao abrir (senão a linha não é um botão: nada de ações que não fazem nada). */
  get temDetalhe(): boolean {
    const i = this.item;
    return !!i.meu || !!i.jogo || this.fisAntes.length + this.fisDepois.length > 0;
  }
  get aberto(): boolean {
    if (!this.temDetalhe) { return false; }
    return this.abertoEscolhido ?? (this.pedeResposta || !!this.erro);
  }
  alternar(): void { this.abertoEscolhido = !this.aberto; }

  // --- Cor (só na faixa) -------------------------------------------------------------------------------
  private get cor(): string {
    const i = this.item;
    if (i.jogo) { return corDaEquipa(i.jogo.idEquipa, this.clube?.cores.find(c => c.idEquipa === i.jogo!.idEquipa)?.cor ?? i.jogo.corEquipa ?? null); }
    const c = i.clube;
    if (c?.idGrupo) { return corDaEquipa(c.idGrupo, this.clube?.grupos.find(g => g.idGrupo === c.idGrupo)?.cor ?? null); }
    if (c) { return corDaEquipa(c.idEquipa, this.clube?.cores.find(x => x.idEquipa === c.idEquipa)?.cor ?? null); }
    return corDaEquipa(0, i.meu?.corEquipa ?? null);
  }
  get fundo(): string { return this.cor; }
  get bordo(): string { return tomEscuro(this.cor); }

  // --- Conteúdo -------------------------------------------------------------------------------------------
  /** Na linha e no destaque: a hora a que o atleta começa (com o físico, se for a primeira parte). */
  get horaIni(): string {
    const i = this.item;
    if (i.emRevisao || (i.jogo && !i.inicio)) { return '--:--'; }
    return i.inicio ?? (i.clube ?? i.meu)?.horaInicio ?? '--:--';
  }
  /** A hora a que acaba (null se não houver ou se for igual ao início). */
  get horaFim(): string | null {
    const i = this.item;
    if (i.jogo || i.emRevisao) { return null; }
    const f = i.fim ?? (i.clube ?? i.meu)?.horaFim ?? null;
    return f && f !== this.horaIni ? f : null;
  }
  /** A primeira palavra da linha: o tipo ("Pista", "Físico", "Jogo", "Evento"…). */
  get titulo(): string { return this.tipo; }
  /** O resto da primeira linha: a equipa (e sub-grupo). */
  get tituloResto(): string { return this.nome; }
  /** A segunda linha: o local; no jogo, onde e contra quem. */
  get subLinha(): string | null {
    const i = this.item;
    // v2 (R60): o balneário já não faz parte desta frase; vai à parte (`balneariosCurto`)
    if (i.jogo) { return this.jogoTexto + (i.jogo.hora ? '' : '. Hora a definir'); }
    if (i.emRevisao) { return 'Horas e local por confirmar'; }
    return this.local ?? null;
  }
  /** v2 (R59): só o nome ("2"), o mesmo critério de `balnearios`; o rótulo mantém "Balneário 2". */
  get balneariosCurto(): string | null {
    const i = this.item;
    if (i.jogo) { return textoBalnearios((i.detalheJogo ?? i.jogo).balnearios?.map(b => b.nome), true); }
    return i.emRevisao || i.cancelado ? null : textoBalnearios(i.meu?.balnearios, true);
  }
  /** P15: só o balneário do próprio atleta (do seu treino, ou do lado da equipa no jogo); os itens só do clube não têm. */
  get balnearios(): string | null {
    const i = this.item;
    if (i.jogo) { return textoBalnearios((i.detalheJogo ?? i.jogo).balnearios?.map(b => b.nome)); }
    return i.emRevisao || i.cancelado ? null : textoBalnearios(i.meu?.balnearios);
  }

  get horas(): string {
    const i = this.item;
    if (i.jogo) { return hhmm(i.jogo.hora) ?? 'Hora a definir'; }
    if (i.emRevisao) { return 'Em revisão'; }
    const t = i.clube ?? i.meu!;
    return intervalo(t.horaInicio, t.horaFim);
  }
  get nome(): string {
    const i = this.item;
    if (i.jogo) { return equipaJogo(i.jogo); }
    const c = i.clube;
    const base = c?.idGrupo ? (c.nomeGrupo ?? 'Evento') : (c?.nomeEquipa ?? i.meu?.nomeEquipa ?? '');
    const sub = c?.subGrupo ?? i.meu?.subGrupo;
    return base + (sub ? ` (${sub})` : '');
  }
  get tipo(): string {
    const i = this.item;
    if (i.jogo) { return 'Jogo'; }
    if (i.clube?.idGrupo) { return 'Evento'; }
    const t = i.clube ?? i.meu!;
    return t.tipo === 'ESCALAO' ? 'Pista' : textoTipo(t);
  }
  get icone(): string {
    const i = this.item;
    if (i.jogo) { return 'fa-person-skating'; }
    if (i.clube?.idGrupo) { return 'fa-users'; }
    const t = i.clube ?? i.meu!;
    return t.tipo === 'FISICO' ? 'fa-dumbbell' : t.tipo === 'OUTRO' ? 'fa-shapes' : 'fa-hockey-puck';
  }
  get local(): string | null { return this.item.emRevisao ? null : (this.item.clube?.local ?? this.item.meu?.local ?? null); }
  get jogoTexto(): string {
    const j = this.item.jogo!;
    return `${textoCasaFora(j.casaFora)}, contra ${j.nomeAdversario || 'Adversário'}`;
  }
  get simbolo(): string { return simboloClube(this.item.jogo?.idAdversario); }
  semSimbolo(ev: Event): void { const img = ev.target as HTMLImageElement; if (!img.src.endsWith(SIMBOLO_CLUBE_OMISSAO)) { img.src = SIMBOLO_CLUBE_OMISSAO; } }
  get convocado(): boolean { return !!(this.item.jogo?.convocado || this.item.detalheJogo?.convocado); }
  /** Jogo da equipa do atleta em que não está convocado: aparece atenuado, para se distinguir do jogo em que está convocado. */
  get jogoSoDaEquipa(): boolean { return !!this.item.jogo && this.item.doAtleta && !this.convocado; }
  get podeAbrir(): boolean { const j = this.item.jogo; return !!j && !!(j.podeAbrir ?? this.convocado); }
  get etiqueta(): string | null {
    if (!this.item.doAtleta) { return null; }
    if (this.item.jogo) { return this.convocado ? 'Convocado' : 'Jogo da tua equipa'; }
    return 'Convocado';
  }
  /** O resultado, com a regra do jogo-cartao (só concluído e com os dois golos). */
  get resultado(): string | null {
    const j = this.item.detalheJogo;
    return j && j.estado === 'CONCLUIDO' && j.golosEquipa != null && j.golosAdversario != null ? `${j.golosEquipa}–${j.golosAdversario}` : null;
  }
  /** D5: a hora de concentração, só nos jogos do atleta. */
  get concentracao(): string | null {
    return this.item.doAtleta ? (hhmm(this.item.detalheJogo?.horaConcentracao) ?? this.item.detalheJogo?.horaConcentracao ?? null) : null;
  }
  /** As observações só do próprio treino (MC-Q76), nunca do item do clube. */
  get observacoes(): string | null { return this.item.meu?.observacoes ?? null; }

  /** Físicos: no clube todos (com "Fazes este" nos seus); nos treinos só do atleta, os dele. */
  private get fisicos(): FisicoData[] { return this.item.emRevisao ? [] : (this.item.clube?.fisicos ?? this.item.meu?.fisicos ?? []); }
  get fisAntes(): FisicoData[] { return fisicosAntes({ fisicos: this.fisicos }); }
  get fisDepois(): FisicoData[] { return fisicosDepois({ fisicos: this.fisicos }); }
  fazFisico(f: FisicoData): boolean { return this.item.doAtleta && fisicosDoAtleta(this.item).some(x => x.id === f.id); }
  horaFis(f: FisicoData): string { return intervaloFisico(f); }
  restoFis(f: FisicoData): string { return restoFisico(f, this.local); }

  get confirmou(): boolean { return this.item.meu?.resposta === 'VOU' && !this.item.meu.caducada; }

  get textoAusencia(): string {
    const a = this.item.meu?.ausencia;
    return a ? `Avisaste que não vais: ${textoCategoria(a.categoria)}${a.motivo ? ', ' + a.motivo : ''}` : '';
  }

  /** Indisponibilidades (R17): "Indisponível de 3 dez a 10 dez" e o motivo do próprio atleta. */
  get textoIndisponivel(): string {
    const a = this.item.meu?.ausencia;
    if (!a?.indisponivelDe || !a.indisponivelAte) { return 'Indisponível'; }
    const de = formataDiaMes(deYyyymmdd(a.indisponivelDe));
    return a.indisponivelDe === a.indisponivelAte ? `Indisponível a ${de}`
      : `Indisponível de ${de} a ${formataDiaMes(deYyyymmdd(a.indisponivelAte))}`;
  }
  get motivoIndisponivel(): string {
    const a = this.item.meu?.ausencia;
    return a ? `${textoCategoria(a.categoria)}${a.motivo ? ', ' + a.motivo : ''}` : '';
  }

  /** O texto do estado, para o leitor de ecrã (o mesmo que se vê). */
  private get textoEstado(): string {
    const t = this.item.meu;
    switch (this.estado) {
      case 'POR_CONFIRMAR': return t?.podeResponder ? 'ainda não respondeste' : '';
      case 'CONFIRMADO': return 'confirmaste que vais';
      case 'MUDOU': return 'mudou desde a tua confirmação: confirma de novo';
      case 'NAO_VOU': return this.textoAusencia;
      case 'NAO_VOU_RECONFIRMAR': return this.textoAusencia + '. Este treino mudou. Confirma se continuas a não ir';
      case 'PRAZO': return 'o prazo para avisar terminou';
      case 'EM_REVISAO': return 'em revisão: as horas e o local vão ser confirmados';
      case 'INDISPONIVEL': return `${this.textoIndisponivel}: ${this.motivoIndisponivel}. Para mudar, edita ou cancela a indisponibilidade`;
      default: return '';
    }
  }

  get nomeDoDia(): string {
    return this.item.data === paraYyyymmdd(hoje()) ? 'hoje' : nomeDia(deYyyymmdd(this.item.data));
  }

  /** F24: o texto completo do item para o leitor de ecrã. */
  get rotulo(): string {
    const i = this.item;
    const t = i.meu;
    const partes = [
      this.tipo, this.nome, `${this.nomeDoDia} ${this.horas}`, this.local ?? '', i.jogo ? this.jogoTexto : '', this.balnearios ?? '',
      ...this.fisAntes.concat(this.fisDepois).map(f => `físico ${intervaloFisico(f)}${this.fazFisico(f) ? ', fazes este físico' : ''}`),
      this.etiqueta ?? '',
      this.observacoes ?? '',
      t?.sobreposto ? 'à mesma hora de outro treino teu' : '',
      t?.convocatoriaAlterada ? 'convocatória alterada' : '',
      t?.estado === 'REALIZADO' ? 'realizado' : '',
      i.cancelado ? 'cancelado' : '',
      i.cancelado ? '' : this.textoEstado,
      i.jogo?.competicao ?? '',
      this.resultado ? `resultado ${this.resultado}` : '',
      this.concentracao ? `concentração ${this.concentracao}` : ''
    ];
    return partes.filter(p => p).join(', ');
  }
}
