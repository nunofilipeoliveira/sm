import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastrService } from 'ngx-toastr';
import { BalnearioService } from '../../../services/balneario.service';
import {
  BalnearioAtribuidoData, BalnearioData, CalculoBalneariosData, ItemCalculoBalneario, JogoSemanaData, MudancaBalneario,
  PedidoBalneariosData, SemanaMicroCicloData, TreinoData, ehEvento, ehLigado, equipaJogo, textoTipo
} from '../microCicloData';
import { HORA_VALIDA, deYyyymmdd, formataDiaMes, inicioPassou, intervalo, nomeDia } from '../micro-ciclo-datas';
import { mensagemErroGravar } from '../../administracao/convite-link';

/** Um evento do painel: uma sessão de treino (não ligada) ou um jogo em casa. */
interface EventoBalneario {
  chave: string;
  treino?: TreinoData;
  jogo?: JogoSemanaData;
  hora: string;
  titulo: string;
  /** Treino: um lado; jogo: equipa e adversário. */
  lados: { lado: 'EQUIPA' | 'ADVERSARIO' | null; rotulo: string | null; atuais: BalnearioAtribuidoData[];
    /** v2: ids que este lado não pode usar (só ADMIN; null sem regras). */
    naoPermitidos?: number[] | null }[];
  avisos: string[];
  editavel: boolean;
}

interface DiaBalnearios { data: number; titulo: string; eventos: EventoBalneario[]; }

const TEXTO_MUDANCA: Record<MudancaBalneario, string> = {
  NOVO: 'Novo', ALTERADO: 'Muda', RETIRADO: 'Fica sem', IGUAL: 'Igual', SEM_LIVRE: 'Sem livre'
};

// Painel "Balneários da semana" (FE-4, só ADMIN): o que está atribuído por dia, alteração manual por evento e o cálculo
// automático com pré-visualização. Esconder os botões não protege nada: o servidor valida e responde 409 se mudou.
@Component({
  selector: 'app-balnearios-semana',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './balnearios-semana.component.html',
  styleUrls: ['./balnearios-semana.component.scss']
})
export class BalneariosSemanaComponent {
  @Input({ required: true }) semana!: SemanaMicroCicloData;
  @Input() podeEditar = false;
  @Output() semanaMudou = new EventEmitter<SemanaMicroCicloData>();
  /** 409: os dados que o ADMIN viu já não são os do servidor; a página volta a carregar a semana. */
  @Output() recarregar = new EventEmitter<void>();

  readonly textoMudanca = TEXTO_MUDANCA;

  /** O evento em edição e as escolhas por lado. */
  aEditar: string | null = null;
  escolha: Record<string, number[]> = {};
  aGravar = false;
  mensagem = '';
  erro = '';

  calculo: CalculoBalneariosData | null = null;
  aCalcular = false;

  constructor(private balnearioService: BalnearioService, private toastr: ToastrService) { }

  get catalogo(): BalnearioData[] { return this.semana.balnearios ?? []; }
  get temAtivos(): boolean { return this.catalogo.some(b => b.ativo); }

  // --- Leitura ----------------------------------------------------------------------------------------
  get dias(): DiaBalnearios[] {
    const treinos = (this.semana.treinos ?? []).filter(t => !ehLigado(t) && t.balnearios != null
      && t.estado !== 'CANCELADO' && t.estado !== 'REJEITADO');
    const jogos = (this.semana.jogos ?? []).filter(j => j.casaFora === 'CASA' && j.balnearios != null);
    const datas = [...new Set([...treinos.map(t => t.data), ...jogos.map(j => j.data)])].sort((a, b) => a - b);
    return datas.map(data => {
      const d = deYyyymmdd(data);
      const eventos: EventoBalneario[] = [
        ...jogos.filter(j => j.data === data).map(j => this.eventoJogo(j)),
        ...treinos.filter(t => t.data === data).map(t => this.eventoTreino(t))
      ].sort((a, b) => (a.hora || '99:99').localeCompare(b.hora || '99:99'));
      return { data, titulo: `${nomeDia(d)[0].toUpperCase()}${nomeDia(d).slice(1)}, ${formataDiaMes(d)}`, eventos };
    });
  }

  private eventoTreino(t: TreinoData): EventoBalneario {
    const nome = ehEvento(t) ? (t.nomeGrupo ?? 'Evento') : t.nomeEquipa;
    const tipo = ehEvento(t) ? 'Evento' : t.tipo === 'ESCALAO' ? '' : textoTipo(t);
    const ini = t.inicioSessao ?? t.horaInicio;
    return {
      chave: 't' + t.id, treino: t, hora: ini,
      titulo: [nome + (t.subGrupo ? ` (${t.subGrupo})` : ''), tipo].filter(Boolean).join(', ') + ' ' + intervalo(t.horaInicio, t.horaFim),
      lados: [{ lado: null, rotulo: null, atuais: t.balnearios ?? [], naoPermitidos: t.balneariosNaoPermitidos }],
      avisos: t.avisosBalnearios ?? [],
      editavel: this.podeEditar && !['CANCELADO', 'REJEITADO', 'REALIZADO'].includes(t.estado) && !inicioPassou(t.data, ini)
    };
  }

  private eventoJogo(j: JogoSemanaData): EventoBalneario {
    // Sem hora válida, "começou" ao fim do dia (V7)
    const hora = HORA_VALIDA.test(j.hora ?? '') ? j.hora! : '';
    return {
      chave: 'j' + j.id, jogo: j, hora,
      titulo: `Jogo ${equipaJogo(j)} ${hora || '(hora a definir)'}, contra ${j.nomeAdversario || 'Adversário'}`,
      lados: [
        { lado: 'EQUIPA', rotulo: 'Equipa', atuais: j.balnearios ?? [], naoPermitidos: j.balneariosNaoPermitidos },
        { lado: 'ADVERSARIO', rotulo: 'Adversário', atuais: j.balneariosAdversario ?? [], naoPermitidos: j.balneariosNaoPermitidosAdversario }
      ],
      avisos: j.avisosBalnearios ?? [],
      editavel: this.podeEditar && j.estado !== 'CONCLUIDO' && !inicioPassou(j.data, hora || '23:59')
    };
  }

  nomes(l: BalnearioAtribuidoData[]): string { return l.map(b => b.nome + (b.ativo === false ? ' (inativo)' : '')).join(', '); }

  // --- Alteração manual ----------------------------------------------------------------------------------
  private chaveLado(e: EventoBalneario, lado: string | null): string { return e.chave + ':' + (lado ?? ''); }

  alterar(e: EventoBalneario): void {
    this.fecharCalculo();
    this.aEditar = e.chave;
    this.erro = '';
    this.mensagem = '';
    this.escolha = {};
    e.lados.forEach(l => this.escolha[this.chaveLado(e, l.lado)] = l.atuais.map(b => b.id));
  }

  cancelarAlteracao(): void { this.aEditar = null; this.erro = ''; }

  /** Ativos e os já atribuídos a esse lado, pela ordem do clube (um inativo atribuído pode sair mas não voltar). */
  opcoes(e: EventoBalneario, lado: { atuais: BalnearioAtribuidoData[] }): BalnearioData[] {
    const ids = lado.atuais.map(b => b.id);
    return this.catalogo.filter(b => b.ativo || ids.includes(b.id));
  }

  /** v2 (R57): "só …"/"exclui …" num balneário que este lado não pode usar; continua disponível. */
  notaUso(lado: { naoPermitidos?: number[] | null }, b: BalnearioData): string | null {
    return lado.naoPermitidos?.includes(b.id) ? b.notaUso ?? null : null;
  }

  /** v2 (R55): o motivo distingue "sem permitido" de "sem livre"; senão a marca da v1. */
  marca(i: ItemCalculoBalneario): string {
    return i.motivo === 'SEM_PERMITIDO' ? 'Sem permitido' : TEXTO_MUDANCA[i.mudanca];
  }

  marcado(e: EventoBalneario, lado: string | null, id: number): boolean {
    return (this.escolha[this.chaveLado(e, lado)] ?? []).includes(id);
  }

  marcar(e: EventoBalneario, lado: string | null, id: number, sim: boolean): void {
    const k = this.chaveLado(e, lado);
    const l = (this.escolha[k] ?? []).filter(x => x !== id);
    this.escolha[k] = sim ? [...l, id] : l;
  }

  gravar(e: EventoBalneario): void {
    if (this.aGravar) { return; }
    const ordem = this.catalogo.map(b => b.id);
    const nova = (lado: string | null) => ordem.filter(id => (this.escolha[this.chaveLado(e, lado)] ?? []).includes(id));
    const igual = (a: number[], b: number[]) => a.length === b.length && a.every(x => b.includes(x));
    let pedido: PedidoBalneariosData;
    if (e.treino) {
      pedido = { idTreino: e.treino.id, ids: nova(null), idsAntes: e.lados[0].atuais.map(b => b.id) };
    } else {
      const [eq, adv] = e.lados;
      const idsEq = nova('EQUIPA');
      const idsAdv = nova('ADVERSARIO');
      const antesEq = eq.atuais.map(b => b.id);
      const antesAdv = adv.atuais.map(b => b.id);
      // um lado sem mudança vai a null: o servidor não lhe toca
      pedido = {
        idJogo: e.jogo!.id, idsEquipa: igual(idsEq, antesEq) ? null : idsEq, idsEquipaAntes: antesEq,
        idsAdversario: igual(idsAdv, antesAdv) ? null : idsAdv, idsAdversarioAntes: antesAdv
      };
    }
    this.aGravar = true;
    this.erro = '';
    this.balnearioService.gravarBalnearios(pedido).subscribe({
      next: (s) => {
        this.aGravar = false;
        this.aEditar = null;
        this.mensagem = 'Balneários gravados.';
        this.toastr.success('Balneários gravados.');
        this.semanaMudou.emit(s);
      },
      error: (err) => this.falhou(err, 'Não foi possível gravar os balneários.')
    });
  }

  // --- Cálculo automático ------------------------------------------------------------------------------------
  calcular(): void {
    if (!this.semana.microCiclo || this.aCalcular) { return; }
    this.aEditar = null;
    this.aCalcular = true;
    this.erro = '';
    this.mensagem = '';
    this.balnearioService.calcular(this.semana.microCiclo.id).subscribe({
      next: (c) => { this.aCalcular = false; this.calculo = c; },
      error: (err) => { this.aCalcular = false; this.falhou(err, 'Não foi possível calcular os balneários.'); }
    });
  }

  /** A pré-visualização agrupada por dia, pela ordem do cálculo. */
  get diasCalculo(): { titulo: string; itens: ItemCalculoBalneario[] }[] {
    const itens = this.calculo?.itens ?? [];
    const datas = [...new Set(itens.map(i => i.data))];
    return datas.map(data => {
      const d = deYyyymmdd(data);
      return { titulo: `${nomeDia(d)[0].toUpperCase()}${nomeDia(d).slice(1)}, ${formataDiaMes(d)}`, itens: itens.filter(i => i.data === data) };
    });
  }

  rotuloLado(i: ItemCalculoBalneario): string { return i.lado === 'ADVERSARIO' ? ' (adversário)' : i.lado === 'EQUIPA' ? ' (equipa)' : ''; }

  gravarCalculo(): void {
    const c = this.calculo;
    if (!c || this.aGravar || c.alteracoes === 0) { return; }
    this.aGravar = true;
    this.erro = '';
    this.balnearioService.gravarCalculo(c.idMicroCiclo, c.assinatura).subscribe({
      next: (s) => {
        this.aGravar = false;
        this.calculo = null;
        const n = c.alteracoes;
        this.mensagem = `Cálculo gravado: ${n === 1 ? '1 alteração' : n + ' alterações'}.`;
        this.toastr.success(this.mensagem);
        this.semanaMudou.emit(s);
      },
      error: (err) => this.falhou(err, 'Não foi possível gravar o cálculo.')
    });
  }

  /** "Cancelar": fecha sem pedidos (CA13). */
  fecharCalculo(): void { this.calculo = null; }

  /** 409: a mensagem do servidor fica à vista e a semana volta a ser carregada; o cálculo visto deixa de valer. */
  private falhou(err: any, omissao: string): void {
    console.error('BalneariosSemana | erro', err);
    this.aGravar = false;
    this.erro = mensagemErroGravar(err, omissao);
    if (err?.status === 409) {
      this.aEditar = null;
      this.calculo = null;
      this.recarregar.emit();
    }
  }

  trackChave = (_: number, x: { chave: string }) => x.chave;
}
