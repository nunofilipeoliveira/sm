import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { MicroCicloService } from '../../../services/micro-ciclo.service';
import { GrupoEventoData, TipoTreino, TreinoData } from '../microCicloData';
import { HORA_VALIDA, deYyyymmdd, inicioPassou, minutos, paraYyyymmdd, somaDias } from '../micro-ciclo-datas';
import { mensagemErroGravar } from '../../administracao/convite-link';
import { ConfirmacaoService } from '../../../services/confirmacao.service';

export interface EquipaOpcao { id: number; escalao: string; }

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
    this.minIso = this.iso(this.segunda);
    this.maxIso = this.iso(paraYyyymmdd(somaDias(deYyyymmdd(this.segunda), 6)));
  }

  get novo(): boolean { return !this.treino.id; }
  get titulo(): string {
    return this.evento ? (this.novo ? 'Novo evento do clube' : 'Alterar evento') : (this.novo ? 'Novo treino' : 'Alterar treino');
  }
  /** O backend não converte um treino num evento nem o contrário (400): a troca só existe ao criar. */
  get podeEscolherEvento(): boolean { return this.isAdmin && this.novo; }
  get gruposAtivos(): GrupoEventoData[] { return this.grupos.filter(g => g.ativo || g.idGrupo === this.treino.idGrupo); }
  get aprovado(): boolean { return this.treino.estado === 'APROVADO'; }
  get rejeitado(): boolean { return this.treino.estado === 'REJEITADO'; }

  /** v4 (R72): campos essenciais mudaram (data, horas, equipa, tipo)? */
  get mudouEssencial(): boolean {
    const t = this.treino;
    return this.data !== t.data || this.horaInicio !== (t.horaInicio ?? '') || this.horaFim !== (t.horaFim ?? '')
      || this.idEquipa !== t.idEquipa || this.tipo !== t.tipo || this.tipoDescricao.trim() !== (t.tipoDescricao ?? '');
  }

  get mudouInformativo(): boolean {
    const t = this.treino;
    return this.subGrupo.trim() !== (t.subGrupo ?? '') || this.local.trim() !== (t.local ?? '')
      || this.observacoes.trim() !== (t.observacoes ?? '');
  }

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
    return e;
  }

  get valido(): boolean { return Object.keys(this.erros).length === 0; }

  private vazioNulo(v: string): string | null { return v.trim() === '' ? null : v.trim(); }

  async gravar(): Promise<void> {
    if (!this.valido || this.aGravar) { return; }
    const n = this.evento ? 0 : this.ausenciasADescartar;
    if (n > 0 && !(await this.confirmacao.confirmar({
      titulo: 'Mudar a equipa?', texto: `A convocatória passa a ser a da nova equipa e ${n === 1 ? 'descarta 1 ausência avisada' : 'descarta ' + n + ' ausências avisadas'}.`,
      botaoConfirmar: 'Mudar a equipa', perigo: true
    }))) { return; }
    const t = this.treino;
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
      observacoes: this.vazioNulo(this.observacoes)
    };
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
