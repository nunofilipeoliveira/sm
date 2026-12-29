import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { MicroCicloService } from '../../../services/micro-ciclo.service';
import {
  BalnearioData, FisicoData, GrupoEventoData, MAX_FISICOS, PosicaoFisico, TEXTO_POSICAO, TipoTreino, TreinoData, ehEvento, ehLigado,
  posicaoFisico, textoAjustadoPor
} from '../microCicloData';
import { HORA_VALIDA, deYyyymmdd, inicioPassou, intervalo, minutos, nomeDia, paraYyyymmdd, somaDias } from '../micro-ciclo-datas';
import { mensagemErroGravar } from '../../administracao/convite-link';
import { ConfirmacaoService } from '../../../services/confirmacao.service';

export interface EquipaOpcao { id: number; escalao: string; }

/** v6: uma linha da secção "Treino físico" (texto dos campos; id 0 = novo). */
interface LinhaFisico { id: number; horaInicio: string; horaFim: string; local: string; subGrupo: string; }

// Formulário do treino (criar, alterar, duplicar), num modal NgbModal (ecrã inteiro < 768px).
// A validação repete a do servidor (R2, R3); o servidor é quem decide.
@Component({
  selector: 'app-treino-editor',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './treino-editor.component.html',
  styleUrls: ['./treino-editor.component.scss']
})
export class TreinoEditorComponent implements OnInit {
  /** Treino a editar (id > 0), a duplicar ou novo (id = 0). */
  @Input() treino: Partial<TreinoData> = {};
  @Input() equipas: EquipaOpcao[] = [];
  @Input() locais: string[] = [];
  /** Segunda-feira da semana do micro ciclo (yyyymmdd). */
  @Input({ required: true }) segunda!: number;
  /** v5 (Q69): grupos de eventos do clube (o array do contentor, que recebe também os criados aqui). */
  @Input() grupos: GrupoEventoData[] = [];
  @Input() isAdmin = false;
  /** v6: as sessões da semana (sem os físicos ligados), para o campo "Treino principal" e para a sugestão. */
  @Input() treinos: TreinoData[] = [];
  /** v6 (§6.1): o backend aceita físicos ligados. Sem isto, não há secção "Treino físico" nem "Treino principal". */
  @Input() backendV6 = false;
  /** Balneários: catálogo do clube (semana.balnearios, só ADMIN); null = sem o campo (backend antigo ou sem micro ciclo). */
  @Input() balnearios: BalnearioData[] | null = null;
  /** treinador-ve-rascunho (T1): só a secção "Treino físico"; o resto do treino fica como está gravado (gravarFisicosTreino). */
  @Input() soFisicos = false;
  /** Ids escolhidos no campo "Balneários". */
  escolhidos: number[] = [];

  // v6 (R163): físicos do treino de escalão (texto dos campos) e o principal de um físico (0 = avulso)
  fisicos: LinhaFisico[] = [];
  idPrincipal = 0;
  readonly maxFisicos = MAX_FISICOS;
  /** Minutos que os físicos já foram deslocados com o botão "Deslocar o físico também" (R182). */
  private deslocadoCom = 0;

  // v5 (R122–R126): evento do clube, sem equipa
  evento = false;
  idGrupo = 0;
  jaAprovado = true;   // Q70: ligado por omissão
  novoGrupoNome = '';
  novoGrupoCor = '#BFDBFE';
  criarGrupo = false;
  aGravarGrupo = false;

  readonly tipos: { id: TipoTreino; texto: string }[] = [
    { id: 'ESCALAO', texto: 'Escalão' }, { id: 'FISICO', texto: 'Físico' }, { id: 'OUTRO', texto: 'Outro' }
  ];

  tipo: TipoTreino = 'ESCALAO';
  tipoDescricao = '';
  idEquipa = 0;
  subGrupo = '';
  dataIso = '';
  horaInicio = '';
  horaFim = '';
  local = '';
  observacoes = '';

  aGravar = false;
  erro = '';
  minIso = '';
  maxIso = '';

  constructor(public modal: NgbActiveModal, private microCicloService: MicroCicloService, private confirmacao: ConfirmacaoService) { }

  ngOnInit(): void {
    const t = this.treino;
    this.tipo = t.tipo ?? 'ESCALAO';
    this.tipoDescricao = t.tipoDescricao ?? '';
    this.idEquipa = t.idEquipa ?? 0;
    this.subGrupo = t.subGrupo ?? '';
    this.dataIso = t.data ? this.iso(t.data) : '';
    this.horaInicio = t.horaInicio ?? '';
    this.horaFim = t.horaFim ?? '';
    this.local = t.local ?? '';
    this.observacoes = t.observacoes ?? '';
    this.evento = !t.idEquipa && !!t.idGrupo;
    this.idGrupo = t.idGrupo ?? 0;
    this.jaAprovado = t.aprovarAoPublicar ?? true;
    this.fisicos = (t.fisicos ?? []).map(f => ({
      id: f.id, horaInicio: f.horaInicio, horaFim: f.horaFim ?? '', local: f.local ?? '', subGrupo: f.subGrupo ?? ''
    }));
    this.idPrincipal = t.idTreinoPrincipal ?? 0;
    this.escolhidos = this.balneariosAntes;
    this.minIso = this.iso(this.segunda);
    this.maxIso = this.iso(paraYyyymmdd(somaDias(deYyyymmdd(this.segunda), 6)));
  }

  get novo(): boolean { return !this.treino.id; }
  get titulo(): string {
    if (this.soFisicos) { return `Treino físico – ${this.treino.nomeEquipa ?? ''}`; }
    return this.evento ? (this.novo ? 'Novo evento do clube' : 'Alterar evento') : (this.novo ? 'Novo treino' : 'Alterar treino');
  }
  /** O backend não converte um treino num evento nem o contrário (400): a troca só existe ao criar. */
  /** Modo soFisicos: o treino principal, só para leitura (dia e horas). */
  get resumoPrincipal(): string {
    const t = this.treino;
    return t.data ? `${nomeDia(deYyyymmdd(t.data))}, ${intervalo(t.horaInicio ?? '', t.horaFim)}${t.local ? ', ' + t.local : ''}` : '';
  }
  get podeEscolherEvento(): boolean { return this.isAdmin && this.novo; }
  get gruposAtivos(): GrupoEventoData[] { return this.grupos.filter(g => g.ativo || g.idGrupo === this.treino.idGrupo); }
  get aprovado(): boolean { return this.treino.estado === 'APROVADO'; }
  get rejeitado(): boolean { return this.treino.estado === 'REJEITADO'; }

  /** v4 (R72): campos essenciais mudaram (data, horas, equipa, tipo)? */
  get mudouEssencial(): boolean {
    const t = this.treino;
    return this.data !== t.data || this.horaInicio !== (t.horaInicio ?? '') || this.horaFim !== (t.horaFim ?? '')
      || this.idEquipa !== t.idEquipa || this.tipo !== t.tipo || this.tipoDescricao.trim() !== (t.tipoDescricao ?? '')
      // v6 (R181): acrescentar, remover ou mudar as horas de um físico
      || (this.mostraFisicos && this.chaveFisicos(f => `${f.id}|${f.horaInicio}|${f.horaFim ?? ''}`));
  }

  get mudouInformativo(): boolean {
    const t = this.treino;
    return this.subGrupo.trim() !== (t.subGrupo ?? '') || this.local.trim() !== (t.local ?? '')
      || this.observacoes.trim() !== (t.observacoes ?? '')
      || (this.mostraFisicos && this.chaveFisicos(f => `${f.id}|${(f.local ?? '').trim()}|${(f.subGrupo ?? '').trim()}`));
  }

  // --- v6: treino físico (R158–R163, R182) -------------------------------------------------------
  /** Secção "Treino físico": só num treino de escalão de equipa, com o backend v6. */
  get mostraFisicos(): boolean { return this.backendV6 && !this.evento && this.tipo === 'ESCALAO'; }
  /** Campo "Treino principal": num físico de equipa, com o backend v6. */
  get ligacao(): boolean { return this.backendV6 && !this.evento && this.tipo === 'FISICO'; }

  /** A lista mudou em relação à gravada, segundo a chave dada? */
  private chaveFisicos(chave: (f: { id: number; horaInicio: string; horaFim: string | null; local: string | null; subGrupo: string | null }) => string): boolean {
    const antes = (this.treino.fisicos ?? []).map(chave).sort().join(';');
    const agora = this.fisicos.map(f => chave({ ...f, horaFim: f.horaFim || null })).sort().join(';');
    return antes !== agora;
  }

  /** Os treinos de escalão da mesma equipa e do mesmo dia, que podem receber este físico (R158, R163). */
  get principais(): TreinoData[] {
    if (!this.ligacao || !this.idEquipa || !this.data) { return []; }
    return this.treinos.filter(x => x.tipo === 'ESCALAO' && !ehEvento(x) && !ehLigado(x) && x.id !== this.treino.id
      && x.idEquipa === this.idEquipa && x.data === this.data && x.estado !== 'CANCELADO' && x.estado !== 'REALIZADO')
      .sort((a, b) => minutos(a.horaInicio) - minutos(b.horaInicio));
  }
  textoPrincipal(p: TreinoData): string {
    return `${p.nomeEquipa}, ${p.horaInicio}${p.horaFim ? '–' + p.horaFim : ''}${p.subGrupo ? ', ' + p.subGrupo : ''}`;
  }
  /** O principal escolhido (só se ainda estiver na lista: mudar a equipa ou o dia desfaz a escolha). */
  get principal(): TreinoData | null {
    return this.idPrincipal ? (this.principais.find(p => p.id === this.idPrincipal) ?? null) : null;
  }
  /** R162: sugestão de ligação quando é avulso e a equipa tem um único treino de pista nesse dia. */
  get sugestao(): TreinoData | null { return !this.principal && this.principais.length === 1 ? this.principais[0] : null; }

  acrescentarFisico(): void {
    if (this.fisicos.length >= MAX_FISICOS) { return; }
    // Por omissão, a seguir ao treino de pista (uma hora), que é o caso mais comum
    const fim = HORA_VALIDA.test(this.horaFim) ? minutos(this.horaFim) : NaN;
    const ok = !isNaN(fim) && fim + 60 <= 23 * 60 + 59;
    this.fisicos.push({ id: 0, horaInicio: ok ? this.hhmm(fim) : '', horaFim: ok ? this.hhmm(fim + 60) : '', local: '', subGrupo: '' });
  }

  removerFisico(i: number): void { this.fisicos.splice(i, 1); }

  posicao(f: LinhaFisico): string {
    if (!HORA_VALIDA.test(f.horaInicio) || !HORA_VALIDA.test(this.horaInicio)) { return ''; }
    const p: PosicaoFisico = posicaoFisico({ horaInicio: this.horaInicio, horaFim: this.horaFim || null }, f.horaInicio,
      HORA_VALIDA.test(f.horaFim) ? f.horaFim : null);
    return TEXTO_POSICAO[p];
  }

  /** R182: minutos que a hora de início do principal mudou e que os físicos ainda não acompanharam (0 = nada a propor). */
  get deltaPorDeslocar(): number {
    const orig = this.treino.horaInicio;
    if (!this.fisicos.length || !orig || !HORA_VALIDA.test(this.horaInicio)) { return 0; }
    return minutos(this.horaInicio) - minutos(orig) - this.deslocadoCom;
  }
  get textoDelta(): string { const d = this.deltaPorDeslocar; return `${d > 0 ? '+' : '−'}${Math.abs(d)} min`; }

  deslocarFisicos(): void {
    const d = this.deltaPorDeslocar;
    const mover = (h: string) => HORA_VALIDA.test(h) ? this.hhmm(Math.min(23 * 60 + 59, Math.max(0, minutos(h) + d))) : h;
    this.fisicos.forEach(f => { f.horaInicio = mover(f.horaInicio); f.horaFim = mover(f.horaFim); });
    this.deslocadoCom += d;
  }

  // --- Balneários (FE-3): não entram em mudouEssencial (R12) -------------------------------------
  /** O que o utilizador viu ao abrir (num novo é sempre vazio: não há nada gravado). */
  private get balneariosAntes(): number[] { return this.novo ? [] : (this.treino.balnearios ?? []).map(b => b.id); }

  /** Os ativos e os já atribuídos, pela ordem do clube. */
  get opcoesBalnearios(): BalnearioData[] {
    const antes = this.balneariosAntes;
    return (this.balnearios ?? []).filter(b => b.ativo || antes.includes(b.id));
  }

  /** Só o ADMIN, com o catálogo, fora de um físico ligado (o balneário é da sessão do principal). */
  get mostraBalnearios(): boolean {
    return this.isAdmin && this.balnearios !== null && !this.principal && this.opcoesBalnearios.length > 0;
  }

  /** v2 (R57, W2): "só …"/"exclui …" num balneário que o treino gravado não pode usar; num novo não há nota. */
  notaUso(b: BalnearioData): string | null {
    return !this.novo && this.treino.balneariosNaoPermitidos?.includes(b.id) ? b.notaUso ?? null : null;
  }

  marcarBalneario(id: number, marcado: boolean): void {
    this.escolhidos = marcado ? [...this.escolhidos.filter(x => x !== id), id] : this.escolhidos.filter(x => x !== id);
  }

  private hhmm(m: number): string { return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  trackIndice(i: number): number { return i; }

  /** v4 (R74, CA56): mudar a equipa de um treino com ausências avisadas descarta-as. */
  get ausenciasADescartar(): number {
    return !this.novo && this.idEquipa !== this.treino.idEquipa ? (this.treino.numAusencias ?? 0) : 0;
  }

  private iso(n: number): string {
    return `${Math.floor(n / 10000)}-${String(Math.floor(n / 100) % 100).padStart(2, '0')}-${String(n % 100).padStart(2, '0')}`;
  }

  private get data(): number { return Number(this.dataIso.replace(/-/g, '')) || 0; }

  /** Erros por campo (vazio = válido). */
  get erros(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!this.evento && this.tipo === 'OUTRO' && !this.tipoDescricao.trim()) { e['tipoDescricao'] = 'Escreva a descrição do treino.'; }
    if (this.tipoDescricao.trim().length > 50) { e['tipoDescricao'] = 'Máximo 50 caracteres.'; }
    if (this.evento) {
      if (!this.idGrupo) { e['grupo'] = 'Escolha o grupo.'; }
    } else if (!this.idEquipa) { e['equipa'] = 'Escolha a equipa.'; }
    if (this.subGrupo.trim().length > 50) { e['subGrupo'] = 'Máximo 50 caracteres.'; }
    const d = this.data;
    if (!d || this.dataIso < this.minIso || this.dataIso > this.maxIso) { e['data'] = 'Escolha um dia desta semana.'; }
    if (!HORA_VALIDA.test(this.horaInicio)) {
      e['horaInicio'] = 'Indique a hora de início.';
    } else if (d && inicioPassou(d, this.horaInicio)) {
      e['horaInicio'] = 'Esta hora já passou. Escolha uma data e hora futuras.';
    }
    if (this.horaFim) {
      if (!HORA_VALIDA.test(this.horaFim)) { e['horaFim'] = 'Hora inválida.'; }
      else if (minutos(this.horaFim) <= minutos(this.horaInicio)) { e['horaFim'] = 'A hora de fim tem de ser depois da de início.'; }
    } else if (this.tipo === 'ESCALAO' && !this.evento) {
      e['horaFim'] = 'Indique a hora de fim.';
    }
    if (this.local.trim().length > 100) { e['local'] = 'Máximo 100 caracteres.'; }
    if (this.observacoes.trim().length > 500) { e['observacoes'] = 'Máximo 500 caracteres.'; }
    // v6: as mesmas regras do servidor para os físicos (R159, R10, X13)
    if (this.backendV6 && (this.treino.fisicos?.length ?? 0) > 0 && (this.evento || this.tipo !== 'ESCALAO')) {
      e['tipo'] = 'Um treino com físico tem de ser de escalão. Para mudar o tipo, remova primeiro o treino físico.';
    }
    if (this.mostraFisicos) {
      if (this.fisicos.length > MAX_FISICOS) { e['fisicos'] = `No máximo ${MAX_FISICOS} treinos físicos.`; }
      this.fisicos.forEach((f, i) => {
        const msg = !HORA_VALIDA.test(f.horaInicio) ? 'Indique a hora de início do físico.'
          : d && inicioPassou(d, f.horaInicio) ? `O físico das ${f.horaInicio} ficaria numa hora que já passou.`
          : f.horaFim && !HORA_VALIDA.test(f.horaFim) ? 'Hora de fim do físico inválida.'
          : f.horaFim && minutos(f.horaFim) <= minutos(f.horaInicio) ? 'A hora de fim do físico tem de ser depois da de início.'
          : f.local.trim().length > 100 ? 'Local do físico: máximo 100 caracteres.'
          : f.subGrupo.trim().length > 50 ? 'Sub-grupo do físico: máximo 50 caracteres.' : '';
        if (msg) { e['fis' + i] = msg; }
      });
    }
    // soFisicos: os campos do principal não se mudam aqui; só contam os erros dos físicos
    if (this.soFisicos) { Object.keys(e).filter(k => !k.startsWith('fis')).forEach(k => delete e[k]); }
    return e;
  }

  get valido(): boolean { return Object.keys(this.erros).length === 0; }

  private vazioNulo(v: string): string | null { return v.trim() === '' ? null : v.trim(); }

  async gravar(): Promise<void> {
    if (!this.valido || this.aGravar) { return; }
    if (this.soFisicos) { this.gravarFisicos(); return; }
    const n = this.evento ? 0 : this.ausenciasADescartar;
    // treinador-ve-rascunho (R13): mudar a equipa desfaz os ajustes dos treinadores; uma só confirmação
    const ajustes = !this.evento && !this.novo && this.idEquipa !== this.treino.idEquipa ? textoAjustadoPor(this.treino) : '';
    if ((n > 0 || ajustes) && !(await this.confirmacao.confirmar({
      titulo: 'Mudar a equipa?',
      texto: n > 0 ? `A convocatória passa a ser a da nova equipa e ${n === 1 ? 'descarta 1 ausência avisada' : 'descarta ' + n + ' ausências avisadas'}.`
        : 'A convocatória passa a ser a da nova equipa.',
      detalhes: ajustes ? [ajustes] : undefined,
      botaoConfirmar: 'Mudar a equipa', perigo: true
    }))) { return; }
    const t = this.treino;
    // v6 (R186, X11): ligar um físico avulso existente com ausências descarta-as; confirma antes
    const principal = this.ligacao ? this.principal : null;
    const ausencias = principal && !this.novo && !t.idTreinoPrincipal ? (t.numAusencias ?? 0) : 0;
    if (ausencias > 0 && !(await this.confirmacao.confirmar({
      titulo: 'Ligar o treino físico?',
      texto: `${ausencias === 1 ? '1 ausência deste físico é descartada' : ausencias + ' ausências deste físico são descartadas'}; vale o "Não vou" do treino principal.`,
      botaoConfirmar: 'Ligar físico', perigo: true
    }))) { return; }
    const pedido: Partial<TreinoData> = {
      id: t.id ?? 0,
      idMicroCiclo: t.idMicroCiclo,
      versao: t.versao ?? 0,
      idEquipa: this.evento ? 0 : this.idEquipa,
      tipo: this.evento ? 'OUTRO' : this.tipo,
      tipoDescricao: !this.evento && this.tipo === 'OUTRO' ? this.vazioNulo(this.tipoDescricao) : null,
      idGrupo: this.evento ? this.idGrupo : 0,
      aprovarAoPublicar: this.evento ? this.jaAprovado : false,
      subGrupo: this.vazioNulo(this.subGrupo),
      data: this.data,
      horaInicio: this.horaInicio,
      horaFim: this.vazioNulo(this.horaFim),
      local: this.vazioNulo(this.local),
      // o físico ligado não tem observações próprias (são as do principal)
      observacoes: principal ? null : this.vazioNulo(this.observacoes)
    };
    // v6 (X4): a lista só vai com o backend v6 (lista = sincronizar; sem o campo = não mexer)
    if (this.mostraFisicos) { pedido.fisicos = this.pedidoFisicos(); }
    // Balneários (B3): só com o campo visível; nunca se devolve o `balnearios` da resposta
    if (this.mostraBalnearios) {
      pedido.idsBalnearios = this.opcoesBalnearios.map(b => b.id).filter(id => this.escolhidos.includes(id));
      pedido.idsBalneariosAntes = this.balneariosAntes;
    }
    if (principal) {
      pedido.idTreinoPrincipal = principal.id;
      if (ausencias > 0) { pedido.descartarAusencias = true; }
    }
    this.aGravar = true;
    this.erro = '';
    this.microCicloService.gravarTreino(pedido).subscribe({
      next: (gravado) => {
        this.aGravar = false;
        this.modal.close(gravado);
      },
      error: (err) => {
        console.error('TreinoEditor | gravar | erro', err);
        this.aGravar = false;
        // 409 sem micro ciclo na semana (desvio 5 do backend)
        this.erro = err?.status === 409 && /não há micro ciclo/i.test(err?.error?.message ?? '')
          ? 'Esta semana ainda não tem micro ciclo. Crie primeiro o micro ciclo e depois adicione o treino.'
          : mensagemErroGravar(err, 'Não foi possível gravar o treino.');
      }
    });
  }

  private pedidoFisicos(): FisicoData[] {
    return this.fisicos.map((f): FisicoData => ({
      id: f.id, horaInicio: f.horaInicio, horaFim: this.vazioNulo(f.horaFim), local: this.vazioNulo(f.local), subGrupo: this.vazioNulo(f.subGrupo)
    }));
  }

  /** treinador-ve-rascunho (T1): grava só a lista de físicos; fecha com o TreinoDetalheData. */
  private gravarFisicos(): void {
    this.aGravar = true;
    this.erro = '';
    this.microCicloService.gravarFisicosTreino(this.treino.id ?? 0, this.treino.versao ?? 0, this.pedidoFisicos()).subscribe({
      next: (detalhe) => {
        this.aGravar = false;
        this.modal.close(detalhe);
      },
      error: (err) => {
        console.error('TreinoEditor | gravarFisicos | erro', err);
        this.aGravar = false;
        this.erro = err?.status === 409 && /alterado entretanto/i.test(err?.error?.message ?? '')
          ? 'O treino foi alterado entretanto. Recarregue.'
          : mensagemErroGravar(err, 'Não foi possível gravar o treino físico.');
      }
    });
  }

  /** "Novo grupo…" no próprio editor (nome + cor → gravarGrupoEvento). */
  gravarNovoGrupo(): void {
    const nome = this.novoGrupoNome.trim();
    if (!nome || this.aGravarGrupo) { return; }
    this.aGravarGrupo = true;
    this.erro = '';
    this.microCicloService.gravarGrupoEvento({ idGrupo: 0, nome, cor: this.novoGrupoCor.toUpperCase(), ativo: true }).subscribe({
      next: (g) => {
        this.aGravarGrupo = false;
        this.grupos.push(g);
        this.idGrupo = g.idGrupo;
        this.criarGrupo = false;
        this.novoGrupoNome = '';
      },
      error: (err) => {
        this.aGravarGrupo = false;
        this.erro = err?.status === 409 ? `Já existe um grupo chamado ${nome}.` : mensagemErroGravar(err, 'Não foi possível criar o grupo.');
      }
    });
  }
}
