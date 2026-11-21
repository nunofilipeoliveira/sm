import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AtletaSemana, ItemAtletaSemana, PosicaoFisico, SemanaAtletasData, TEXTO_POSICAO, chaveJogo, comparaItens, contrasteDe,
  corDaEquipa, equipaJogo, posicaoFisico, textoCasaFora, textoCategoria, tomEscuro, ICONE_RESPOSTA, TEXTO_RESPOSTA, RespostaItem
} from '../microCicloData';
import { formataTimestamp, intervalo } from '../micro-ciclo-datas';

/** O que a vista precisa de cada dia (o Dia do micro-ciclo.component cumpre esta forma). */
export interface DiaAtletas { data: number; nome: string; abrev: string; diaMes: string; hoje: boolean; date: Date; }

/** Uma sessão numa célula: o item (treino, físico avulso ou jogo) e os físicos ligados agrafados a ele. */
interface Sessao { item: ItemAtletaSemana; antes: ItemAtletaSemana[]; depois: ItemAtletaSemana[]; }

interface Linha {
  atleta: AtletaSemana;
  /** Uma lista de sessões por dia da semana (índice 0 = segunda). */
  dias: Sessao[][];
  /** Textos de conflito por dia. */
  conflitos: string[][];
}

interface Grupo { nome: string; linhas: Linha[]; }

// v7 (R205–R214): "Os meus atletas". Atletas em linhas, dias em colunas (≥ 768px) ou um dia de cada vez (< 768px).
// Só leitura (R213): os itens das equipas do utilizador abrem o detalhe; os de outras equipas não (R210).
@Component({
  selector: 'app-meus-atletas',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './meus-atletas.component.html',
  styleUrls: ['./meus-atletas.component.scss']
})
export class MeusAtletasComponent implements OnChanges {
  @Input({ required: true }) semana!: SemanaAtletasData;
  @Input({ required: true }) dias: DiaAtletas[] = [];
  /** ≥ 768px: a grelha; abaixo, um dia de cada vez. */
  @Input() largo = true;
  @Output() abrir = new EventEmitter<number>();

  soConflitos = false;
  /** v8: "Só atletas sem resposta" (porConfirmar). */
  soSemResposta = false;
  readonly textoResposta = TEXTO_RESPOSTA;
  readonly iconeResposta = ICONE_RESPOSTA;
  dia = 0;
  grupos: Grupo[] = [];
  private cores = new Map<number, string>();

  ngOnChanges(): void {
    const hoje = this.dias.findIndex(d => d.hoje);
    if (hoje >= 0 && !this.diaEscolhidoPeloUtilizador) { this.dia = hoje; }
    this.cores = new Map((this.semana?.equipas ?? []).map(e => [e.idEquipa, corDaEquipa(e.idEquipa, e.cor)] as [number, string]));
    this.montar();
  }

  private diaEscolhidoPeloUtilizador = false;
  escolherDia(i: number): void { this.dia = i; this.diaEscolhidoPeloUtilizador = true; }

  alternarConflitos(): void { this.soConflitos = !this.soConflitos; this.montar(); }
  alternarSemResposta(): void { this.soSemResposta = !this.soSemResposta; this.montar(); }
  /** O backend é v8 (manda o contador). */
  get comRespostas(): boolean { return this.semana?.numAtletasPorConfirmar !== undefined && this.semana?.numAtletasPorConfirmar !== null; }
  get numPorConfirmar(): number { return this.semana?.numAtletasPorConfirmar ?? 0; }
  /** No corpo, o "Não vai" fica na linha da ausência (com o motivo, quando vem); não se repete. */
  iconeDe(r: RespostaItem): string { return ICONE_RESPOSTA[r.estado]; }
  respostaCorpo(i: ItemAtletaSemana): RespostaItem | null { return i.resposta && !(i.resposta.estado === 'NAO_VOU' && i.ausencia) ? i.resposta : null; }
  /** "Vai · respondeu a 17/11 20:14" (a data só vem nas equipas do utilizador, R234). */
  textoRespostaItem(r: RespostaItem): string { return TEXTO_RESPOSTA[r.estado] + (r.data ? " · " + formataTimestamp(r.data, true) : ""); }

  get numComConflitos(): number {
    return this.semana?.numAtletasComConflitos ?? (this.semana?.atletas ?? []).filter(a => a.comConflitos).length;
  }

  // --- Montagem: agrupar por equipa (a primeira do atleta, pela ordem das equipas do pedido), por nome ----------------
  private montar(): void {
    const atletas = (this.semana?.atletas ?? []).filter(a => (!this.soConflitos || a.comConflitos) && (!this.soSemResposta || a.porConfirmar));
    const ordemEquipas = (this.semana?.equipas ?? []).map(e => e.idEquipa);
    const grupos = new Map<number, Grupo>();
    for (const id of ordemEquipas) { grupos.set(id, { nome: this.nomeEquipa(id), linhas: [] }); }
    for (const a of [...atletas].sort((x, y) => x.nome.localeCompare(y.nome, 'pt'))) {
      // a primeira das equipas do atleta pela ordem das equipas da resposta (um atleta em duas aparece uma só vez)
      const id = ordemEquipas.find(e => a.equipas.includes(e)) ?? a.equipas[0] ?? 0;
      if (!grupos.has(id)) { grupos.set(id, { nome: this.nomeEquipa(id), linhas: [] }); }
      grupos.get(id)!.linhas.push(this.linha(a));
    }
    this.grupos = [...grupos.values()].filter(g => g.linhas.length > 0);
  }

  private linha(a: AtletaSemana): Linha {
    return {
      atleta: a,
      dias: this.dias.map(d => this.sessoes(a.itens.filter(i => i.data === d.data))),
      conflitos: this.dias.map(d => a.conflitos.filter(c => c.data === d.data).map(c => c.texto))
    };
  }

  /** Os físicos ligados agrafam-se ao seu principal (antes ou depois, pelas horas); sem principal, ficam sozinhos. */
  private sessoes(itens: ItemAtletaSemana[]): Sessao[] {
    const principais = new Map<string, Sessao>();
    const soltos: Sessao[] = [];
    for (const i of itens.filter(x => x.tipo !== 'FISICO' || !x.idPrincipal)) {
      const s: Sessao = { item: i, antes: [], depois: [] };
      principais.set(i.chave, s);
      soltos.push(s);
    }
    for (const f of itens.filter(x => x.tipo === 'FISICO' && x.idPrincipal)) {
      const p = principais.get('t' + f.idPrincipal);
      if (!p) { soltos.push({ item: f, antes: [], depois: [] }); continue; }
      (this.posicao(p.item, f) === 'ANTES' ? p.antes : p.depois).push(f);
    }
    return soltos.sort((x, y) => comparaItens(this.chave(x.item), this.chave(y.item)));
  }

  private chave(i: ItemAtletaSemana) {
    if (i.tipo === 'JOGO') { return chaveJogo({ nomeEquipa: i.nomeEquipa, tipoEquipa: i.tipoEquipa ?? null, hora: i.horaInicio }); }
    const m = (h: string | null | undefined) => { const r = /^(\d{2}):(\d{2})$/.exec(h ?? ''); return r ? Number(r[1]) * 60 + Number(r[2]) : 24 * 60 + 1; };
    return { ini: m(i.horaInicio), escalao: i.nomeEquipa, grupo: null, tipo: i.tipoTreino === 'ESCALAO' ? 1 : 2, sub: i.subGrupo ?? '', fim: m(i.horaFim) };
  }

  private posicao(p: ItemAtletaSemana, f: ItemAtletaSemana): PosicaoFisico {
    return posicaoFisico({ horaInicio: p.horaInicio ?? '00:00', horaFim: p.horaFim ?? null }, f.horaInicio ?? '00:00', f.horaFim ?? null);
  }

  // --- Apresentação ---------------------------------------------------------------------------------------
  nomeEquipa(id: number): string { return this.semana?.equipas.find(e => e.idEquipa === id)?.nome ?? ''; }
  cor(i: ItemAtletaSemana): string { return this.cores.get(i.idEquipa) ?? corDaEquipa(i.idEquipa, null); }
  corTexto(i: ItemAtletaSemana): string { return contrasteDe(this.cor(i)); }
  corBordo(i: ItemAtletaSemana): string { return tomEscuro(this.cor(i)); }
  corEquipa(id: number): string { return this.cores.get(id) ?? corDaEquipa(id, null); }
  corEquipaBordo(id: number): string { return tomEscuro(this.corEquipa(id)); }
  corEquipaTexto(id: number): string { return contrasteDe(this.corEquipa(id)); }

  horas(i: ItemAtletaSemana): string {
    if (i.tipo === 'JOGO') { return i.horaInicio ?? 'Hora a definir'; }
    return intervalo(i.horaInicio ?? '', i.horaFim);
  }

  tipo(i: ItemAtletaSemana): string {
    if (i.tipo === 'JOGO') { return 'Jogo'; }
    if (i.tipo === 'FISICO' || i.tipoTreino === 'FISICO') { return 'Físico'; }
    if (i.tipoTreino === 'OUTRO') { return i.tipoDescricao || 'Outro'; }
    return 'Pista';
  }

  icone(i: ItemAtletaSemana): string {
    if (i.tipo === 'JOGO') { return 'fa-person-skating'; }
    if (i.tipo === 'FISICO' || i.tipoTreino === 'FISICO') { return 'fa-dumbbell'; }
    return i.tipoTreino === 'OUTRO' ? 'fa-shapes' : 'fa-flag-checkered';
  }

  equipa(i: ItemAtletaSemana): string {
    if (i.tipo === 'JOGO') { return equipaJogo({ nomeEquipa: i.nomeEquipa, tipoEquipa: i.tipoEquipa ?? null }); }
    return i.nomeEquipa + (i.subGrupo ? ` (${i.subGrupo})` : '');
  }

  jogoTexto(i: ItemAtletaSemana): string {
    return `${textoCasaFora(i.casaFora)}${i.nomeAdversario ? ', contra ' + i.nomeAdversario : ''}`;
  }

  /** "Avisou que não vai" e, nas equipas do utilizador, "· Escola: Teste" (R211). */
  ausencia(i: ItemAtletaSemana): string | null {
    const a = i.ausencia;
    if (!a) { return null; }
    const detalhe = a.categoria ? textoCategoria(a.categoria) + (a.motivo ? ': ' + a.motivo : '') : '';
    return 'Avisou que não vai' + (detalhe ? ' · ' + detalhe : '');
  }

  posicaoTexto(p: ItemAtletaSemana, f: ItemAtletaSemana): string { return TEXTO_POSICAO[this.posicao(p, f)]; }

  /** Texto escondido da célula (o leitor de ecrã anuncia atleta e dia, além dos cabeçalhos; CA151). */
  rotuloCelula(l: Linha, d: DiaAtletas): string { return `${l.atleta.nome}, ${d.nome}`; }

  rotuloItem(s: Sessao): string {
    const i = s.item;
    const partes = [
      ...s.antes.map(f => `físico ${this.horas(f)} antes`),
      `${this.tipo(i)} ${this.horas(i)}`, this.equipa(i), i.local ?? '', i.tipo === 'JOGO' ? this.jogoTexto(i) : '',
      ...s.depois.map(f => `físico ${this.horas(f)} ${this.posicaoTexto(i, f)}`),
      i.minha ? '' : 'outro escalão', i.estado === 'PENDENTE' ? 'por aprovar' : '', i.estado === 'RASCUNHO' ? 'rascunho' : '',
      this.ausencia(i) ?? '', i.resposta ? this.textoRespostaItem(i.resposta) : '', i.conflito ? 'com sobreposição' : '', i.idTreino ? 'abrir o detalhe' : ''
    ];
    return partes.filter(p => p).join(', ');
  }

  abrirItem(s: Sessao): void { if (s.item.idTreino) { this.abrir.emit(s.item.idTreino); } }

  trackGrupo(_: number, g: Grupo): string { return g.nome; }
  trackLinha(_: number, l: Linha): number { return l.atleta.idJogador; }
}
