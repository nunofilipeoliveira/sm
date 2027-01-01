import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { WahaService } from '../../../services/waha.service';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { mensagemErroGravar, mensagemErroLista } from '../convite-link';
import {
  CANAL_TEXTO, CONTACTO_TEXTO, CanalWaha, ESTADO_ENVIO_TEXTO, ESTADO_TESTE_TEXTO, EstadoEnvioWaha, PedidoWahaTipo, WahaConfig,
  WahaEnvio, WahaEscalao, WahaNotificacoes, WahaSessao, WahaTeste, WahaTipo, estadoSessaoTexto
} from './wahaData';

/** Tipo em edição (um de cada vez). Só em memória; o texto do teste nunca fica guardado. */
interface EdicaoTipo {
  tipo: WahaTipo;
  canal: CanalWaha;
  modelo: string;
  idSessao: number | null;
  staffTreinadores: boolean;
  staffAdmins: boolean;
  /** Escalões escolhidos para os treinadores; vazio = todas as equipas. */
  escaloes: Set<number>;
  aGravar: boolean;
  erro: string;
  numeroTeste: string;
  aTestar: boolean;
  teste: { ok: boolean; texto: string } | null;
}

const SEM_PERMISSAO = 'Só o super-utilizador pode configurar a WAHA.';
const MAX_MODELO = 1000;
const PUBLICACAO = 'MICRO_CICLO_PUBLICADO';
/** Estados que podem ter saído pela falta de resposta do servidor: o reenvio pode duplicar. */
const PODE_TER_SAIDO: EstadoEnvioWaha[] = ['FALHOU'];

/** Telemóvel português: tira espaços/separadores e o indicativo; devolve os 9 dígitos ou null. */
function numeroLocal(valor: string): string | null {
  const d = (valor ?? '').replace(/[\s\-.()]/g, '').replace(/^(\+351|00351|351)(?=9\d{8}$)/, '');
  return /^9\d{8}$/.test(d) ? d : null;
}

// Notificações pela WAHA: tipos de mensagem (canal, modelo, sessão de origem, grupos de staff), horário de silêncio,
// reenvio manual e registo de envios. Só o super-utilizador; o backend decide (403) e valida tudo outra vez.
@Component({
  selector: 'app-waha-notificacoes',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './waha-notificacoes.component.html',
  styleUrls: ['../admin-seccao.css', './waha-notificacoes.component.css']
})
export class WahaNotificacoesComponent implements OnInit {
  /** Sessões ativas do clube (do estado da WAHA, carregado pelo separador). */
  @Input() sessoes: WahaSessao[] = [];

  readonly maxModelo = MAX_MODELO;
  canalNome(c: CanalWaha): string { return CANAL_TEXTO[c] ?? c; }
  readonly contactoTexto = CONTACTO_TEXTO;
  readonly estadoSessaoTexto = estadoSessaoTexto;

  dados: WahaNotificacoes | null = null;
  aCarregar = false;
  erro = '';
  edicao: EdicaoTipo | null = null;
  aPassarPublicacao = false;

  config: WahaConfig = { silencio: false, silencioInicio: '22:00', silencioFim: '08:00', reenvioManual: true };
  aGravarConfig = false;
  erroConfig = '';

  filtro = 'TODOS';
  envios: WahaEnvio[] = [];
  aCarregarEnvios = true;
  erroEnvios = '';
  /** Linhas ('l<id>') ou eventos ('e<id>') com um reenvio em curso. */
  readonly aReenviar = new Set<string>();

  constructor(private wahaService: WahaService, private confirmacao: ConfirmacaoService, private toastr: ToastrService) { }

  ngOnInit(): void {
    this.carregar();
    this.carregarEnvios();
  }

  // ===== Configuração (T1) =====
  /** Também chamado pelo separador depois de remover uma sessão. */
  carregar(): void {
    this.aCarregar = true;
    this.erro = '';
    this.wahaService.getNotificacoes().subscribe({
      next: (d) => {
        this.aCarregar = false;
        this.dados = d;
        this.config = this.copiaConfig(d?.config);
        // a edição aberta passa a apontar para o tipo atualizado
        const e = this.edicao;
        if (e) {
          const t = this.tipos.find(x => x.tipo === e.tipo.tipo);
          if (t) { e.tipo = t; } else { this.edicao = null; }
        }
      },
      error: (err) => {
        this.aCarregar = false;
        this.erro = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível carregar os tipos de mensagem.');
      }
    });
  }

  get tipos(): WahaTipo[] { return this.dados?.tipos ?? []; }
  get tiposAtletas(): WahaTipo[] { return this.tipos.filter(t => t.publico !== 'STAFF'); }
  get tiposStaff(): WahaTipo[] { return this.tipos.filter(t => t.publico === 'STAFF'); }
  get escaloes(): WahaEscalao[] { return this.dados?.escaloes ?? []; }
  get publicacao(): WahaTipo | undefined { return this.tipos.find(t => t.tipo === PUBLICACAO); }

  get sessoesLigadas(): WahaSessao[] { return this.sessoes.filter(s => s.estado === 'WORKING'); }

  rotuloTipo(codigo: string): string { return this.tipos.find(t => t.tipo === codigo)?.rotulo ?? codigo; }

  /** "912345678" -> "912 345 678". */
  formataNumero(n: string | null): string { return (n ?? '').replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3'); }

  // "yyyy-MM-dd HH:mm" -> "dd/mm/yyyy HH:mm"
  dataTexto(s: string | null | undefined): string { return (s ?? '').replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1'); }

  hora(s: string | null): string { return (s ?? '').slice(11, 16); }

  canalClasse(c: CanalWaha): string {
    return c === 'WAHA' ? 'badge-soft-success' : c === 'META' ? 'badge-soft-info' : 'badge-soft-secondary';
  }

  /** Aviso da sessão de origem de um tipo em WAHA; '' quando está tudo bem. */
  avisoSessao(t: WahaTipo): string {
    if (t.canal !== 'WAHA') { return ''; }
    if (t.idSessao == null || t.sessaoRemovida) { return 'Sem sessão: a sessão de origem foi removida. Escolha outra.'; }
    if (t.sessaoEstado && t.sessaoEstado !== 'WORKING') {
      return `A sessão de origem está "${estadoSessaoTexto(t.sessaoEstado)}": as mensagens não saem até a ligar.`;
    }
    return '';
  }

  /** "Treinadores e ADMIN", "Só treinadores"… (tipos de staff). */
  gruposTexto(t: { staffTreinadores?: boolean; staffAdmins?: boolean; escaloesTreinadores?: number[] | null }): string {
    const tr = t.staffTreinadores !== false, ad = t.staffAdmins !== false;
    const n = t.escaloesTreinadores?.length ?? 0;
    const eq = n ? ` (${n} ${n === 1 ? 'equipa' : 'equipas'})` : '';
    return tr && ad ? `Treinadores${eq} e ADMIN` : tr ? `Só treinadores${eq}` : ad ? 'Só ADMIN' : 'Ninguém';
  }

  // ===== Edição de um tipo (T2) =====
  idTipo(t: WahaTipo): string { return 'wn-' + t.tipo.toLowerCase(); }

  abrir(t: WahaTipo): void {
    if (this.edicao?.aGravar) { return; }
    if (this.edicao?.tipo.tipo === t.tipo) { this.fechar(); return; }
    const ligada = this.sessoes.some(s => s.id === t.idSessao) ? t.idSessao
      : this.sessoesLigadas.length === 1 ? this.sessoesLigadas[0].id : null;
    this.edicao = {
      tipo: t, canal: t.canal, modelo: t.modelo ?? t.modeloSugerido ?? '', idSessao: ligada,
      staffTreinadores: t.staffTreinadores !== false, staffAdmins: t.staffAdmins !== false,
      escaloes: new Set(t.escaloesTreinadores ?? []),
      aGravar: false, erro: '', numeroTeste: '', aTestar: false, teste: null
    };
    setTimeout(() => document.getElementById(this.idTipo(t) + '-titulo')?.focus());
  }

  fechar(): void {
    const e = this.edicao;
    if (!e || e.aGravar) { return; }
    this.edicao = null;
    setTimeout(() => document.getElementById(this.idTipo(e.tipo) + '-botao')?.focus());
  }

  alternaEscalao(e: EdicaoTipo, id: number): void {
    if (!e.escaloes.delete(id)) { e.escaloes.add(id); }
  }

  canais(t: WahaTipo): CanalWaha[] { return t.permiteMeta ? ['WAHA', 'META', 'NENHUM'] : ['WAHA', 'NENHUM']; }

  /** Caracteres como o servidor os conta (code points: um emoji conta 1). */
  tamanho(s: string): number { return [...(s ?? '')].length; }

  /** Primeira variável que o tipo não conhece, como o servidor a recusa ("Variável desconhecida: {xxx}."). */
  variavelDesconhecida(e: EdicaoTipo): string | null {
    const conhecidas = new Set(e.tipo.variaveis ?? []);
    for (const m of (e.modelo ?? '').matchAll(/\{([A-Za-z_]+)\}/g)) {
      if (!conhecidas.has(m[1])) { return m[0]; }
    }
    return null;
  }

  /** Erro que impede gravar, igual ao que o servidor devolveria; '' se pode gravar. */
  erroLocal(e: EdicaoTipo): string {
    if (this.tamanho(e.modelo) > MAX_MODELO) { return `O modelo tem mais de ${MAX_MODELO} caracteres.`; }
    const v = this.variavelDesconhecida(e);
    if (v) { return `Variável desconhecida: ${v}.`; }
    if (e.canal !== 'WAHA') { return ''; }
    if (!e.modelo.trim()) { return 'Escreva o modelo da mensagem.'; }
    if (e.idSessao == null) { return 'Escolha a sessão de origem.'; }
    if (e.tipo.publico === 'STAFF' && !e.staffTreinadores && !e.staffAdmins) { return 'Escolha pelo menos um grupo de destinatários.'; }
    return '';
  }

  sessaoEscolhida(e: EdicaoTipo): WahaSessao | undefined { return this.sessoes.find(s => s.id === e.idSessao); }

  /** Insere "{variavel}" onde está o cursor e volta a pôr o cursor a seguir. */
  inserir(area: HTMLTextAreaElement, e: EdicaoTipo, v: string): void {
    const marca = `{${v}}`;
    const ini = area.selectionStart ?? e.modelo.length;
    const fim = area.selectionEnd ?? ini;
    e.modelo = e.modelo.slice(0, ini) + marca + e.modelo.slice(fim);
    setTimeout(() => { area.focus(); area.setSelectionRange(ini + marca.length, ini + marca.length); });
  }

  usarSugerido(e: EdicaoTipo): void { e.modelo = e.tipo.modeloSugerido ?? ''; }

  /** Texto com os valores de exemplo; variáveis desconhecidas ficam como estão (o servidor recusa-as). */
  previsao(e: EdicaoTipo): string {
    const conhecidas = new Set(e.tipo.variaveis ?? []);
    const ex = e.tipo.exemplos ?? {};
    return (e.modelo ?? '').replace(/\{([A-Za-z_]+)\}/g, (m, v: string) => {
      if (!conhecidas.has(v)) { return m; }
      // clube e link sempre do clube em que se está (o teste leva o cartão com o logo deste clube)
      if (v === 'clube' && this.dados?.clube) { return this.dados.clube; }
      if (v === 'link' && this.dados?.link) { return this.dados.link; }
      return ex[v] ?? '';
    });
  }

  gravar(): void {
    const e = this.edicao;
    if (!e || e.aGravar || this.erroLocal(e)) { return; }
    const pedido: PedidoWahaTipo = { tipo: e.tipo.tipo, canal: e.canal, modelo: e.modelo.trim() ? e.modelo : null, idSessao: e.idSessao };
    if (e.tipo.publico === 'STAFF') {
      pedido.staffTreinadores = e.staffTreinadores;
      pedido.staffAdmins = e.staffAdmins;
      // sempre, mesmo com os treinadores desligados (a escolha mantém-se); sem a lista (backend antigo) não se envia
      if (this.dados?.escaloes) { pedido.escaloesTreinadores = [...e.escaloes]; }
    }
    e.aGravar = true;
    e.erro = '';
    this.wahaService.setTipo(pedido).subscribe({
      next: (t) => {
        e.aGravar = false;
        this.substitui(t);
        this.toastr.success(`"${e.tipo.rotulo}" gravado.`);
        this.edicao = null;
        setTimeout(() => document.getElementById(this.idTipo(e.tipo) + '-botao')?.focus());
      },
      error: (err) => {
        e.aGravar = false;
        e.erro = err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível gravar o tipo de mensagem.');
      }
    });
  }

  private substitui(t: WahaTipo | null): void {
    if (!t || !this.dados) { this.carregar(); return; }
    this.dados.tipos = this.dados.tipos.map(x => x.tipo === t.tipo ? t : x);
  }

  // ===== Testar o modelo (teste existente, W6: conta para o limite de 10 por hora) =====
  podeTestar(e: EdicaoTipo): boolean {
    const s = this.sessaoEscolhida(e);
    const texto = this.previsao(e);
    return !e.aTestar && s?.estado === 'WORKING' && numeroLocal(e.numeroTeste) !== null && texto.trim() !== ''
      && this.tamanho(texto) <= MAX_MODELO && !this.variavelDesconhecida(e);
  }

  testar(): void {
    const e = this.edicao;
    const numero = e ? numeroLocal(e.numeroTeste) : null;
    if (!e || !numero || e.idSessao == null || !this.podeTestar(e)) { return; }
    e.aTestar = true;
    e.teste = null;
    this.wahaService.enviarTeste(e.idSessao, numero, this.previsao(e)).subscribe({
      next: (t: WahaTeste) => {
        e.aTestar = false;
        const ok = t?.estado !== 'FALHOU' && t?.estado !== 'SEM_WHATSAPP';
        const estado = t?.estado ? ESTADO_TESTE_TEXTO[t.estado] ?? t.estado : 'Sem resposta';
        e.teste = { ok, texto: `Teste para ${t?.numeroMascarado ?? 'o número indicado'}: ${estado}.${t?.erro ? ' ' + t.erro : ''} Fica nos Últimos testes.` };
      },
      error: (err) => {
        e.aTestar = false;
        e.teste = { ok: false, texto: err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível enviar o teste.') };
      }
    });
  }

  numeroTesteInvalido(e: EdicaoTipo): boolean { return e.numeroTeste.trim() !== '' && numeroLocal(e.numeroTeste) === null; }

  // ===== Publicação pela WAHA num clique (R3) =====
  get sessaoPublicacao(): WahaSessao | undefined {
    const t = this.publicacao;
    return this.sessoesLigadas.find(s => s.id === t?.idSessao) ?? this.sessoesLigadas[0];
  }

  async passarPublicacao(): Promise<void> {
    const t = this.publicacao;
    const s = this.sessaoPublicacao;
    if (!t || !s || this.aPassarPublicacao) { return; }
    const modelo = t.modelo?.trim() ? t.modelo : t.modeloSugerido;
    const ok = await this.confirmacao.confirmar({
      titulo: 'Enviar a publicação pela WAHA?',
      texto: `Os micro ciclos publicados passam a ser enviados pela WAHA, a partir de ${this.formataNumero(s.numero)}, `
        + `com ${t.modelo?.trim() ? 'o modelo gravado' : 'o modelo sugerido'}. Deixam de sair pela Meta.`,
      detalhes: ['Pode mudar o modelo e a sessão em "Configurar".'],
      botaoConfirmar: 'Enviar pela WAHA'
    });
    if (!ok) { return; }
    this.aPassarPublicacao = true;
    this.wahaService.setTipo({ tipo: t.tipo, canal: 'WAHA', modelo, idSessao: s.id }).subscribe({
      next: (r) => {
        this.aPassarPublicacao = false;
        this.substitui(r);
        if (this.edicao?.tipo.tipo === t.tipo) { this.edicao = null; }
        this.toastr.success('A publicação passa a ser enviada pela WAHA.');
      },
      error: (err) => {
        this.aPassarPublicacao = false;
        this.toastr.error(err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível mudar o canal da publicação.'));
      }
    });
  }

  // ===== Silêncio e reenvio (T3) =====
  private copiaConfig(c: WahaConfig | null | undefined): WahaConfig {
    return {
      silencio: !!c?.silencio, silencioInicio: (c?.silencioInicio || '22:00').slice(0, 5), silencioFim: (c?.silencioFim || '08:00').slice(0, 5),
      reenvioManual: c ? c.reenvioManual !== false : true
    };
  }

  get configAlterada(): boolean {
    const o = this.copiaConfig(this.dados?.config);
    const c = this.config;
    return o.silencio !== c.silencio || o.silencioInicio !== c.silencioInicio || o.silencioFim !== c.silencioFim || o.reenvioManual !== c.reenvioManual;
  }

  get erroHoras(): string {
    const c = this.config;
    if (!/^\d{2}:\d{2}$/.test(c.silencioInicio ?? '') || !/^\d{2}:\d{2}$/.test(c.silencioFim ?? '')) { return 'Hora inválida: use HH:MM.'; }
    return c.silencioInicio === c.silencioFim ? 'O início e o fim do silêncio não podem ser iguais.' : '';
  }

  gravarConfig(): void {
    if (this.aGravarConfig || this.erroHoras || !this.configAlterada) { return; }
    const c = this.config;
    this.aGravarConfig = true;
    this.erroConfig = '';
    this.wahaService.setConfig({ silencio: c.silencio, silencioInicio: c.silencioInicio, silencioFim: c.silencioFim, reenvioManual: c.reenvioManual })
      .subscribe({
        next: (r) => {
          this.aGravarConfig = false;
          if (this.dados && r) { this.dados.config = r; }
          this.config = this.copiaConfig(r ?? c);
          this.toastr.success('Horário de silêncio e reenvio gravados.');
        },
        error: (err) => {
          this.aGravarConfig = false;
          this.erroConfig = err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível gravar o horário de silêncio e o reenvio.');
        }
      });
  }

  reporConfig(): void { this.config = this.copiaConfig(this.dados?.config); this.erroConfig = ''; }

  get alteracaoConfig(): string {
    const c = this.dados?.config;
    if (!c?.dataAlteracao) { return ''; }
    return `Alterado${c.alteradoPor ? ` por ${c.alteradoPor}` : ''} em ${this.dataTexto(c.dataAlteracao)}`;
  }

  // ===== Registo (T4) e reenvio (T5) =====
  carregarEnvios(): void {
    const filtro = this.filtro;
    this.aCarregarEnvios = true;
    this.erroEnvios = '';
    this.wahaService.getEnvios(filtro).subscribe({
      next: (l) => {
        if (this.filtro !== filtro) { return; }
        this.aCarregarEnvios = false;
        this.envios = l ?? [];
      },
      error: (err) => {
        if (this.filtro !== filtro) { return; }
        this.aCarregarEnvios = false;
        this.erroEnvios = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível carregar os envios.');
      }
    });
  }

  mudarFiltro(): void {
    this.envios = [];
    this.carregarEnvios();
  }

  get reenvioLigado(): boolean { return this.dados?.config?.reenvioManual !== false; }

  estadoEnvioTexto(e: EstadoEnvioWaha): string { return ESTADO_ENVIO_TEXTO[e] ?? e; }

  estadoEnvioClasse(e: EstadoEnvioWaha): string {
    switch (e) {
      case 'ENTREGUE': case 'LIDO': return 'badge-soft-success';
      case 'ENVIADO': case 'EM_ENVIO': case 'A_ENVIAR': case 'EM_FILA': case 'EM_ESPERA': return 'badge-soft-info';
      case 'FALHOU': case 'SESSAO_NAO_LIGADA': case 'SEM_SESSAO': case 'NAO_ENVIADA_REINICIO': return 'badge-soft-danger';
      case 'SEM_WHATSAPP': case 'SEM_NUMERO': case 'NUMERO_INVALIDO': return 'badge-soft-warning';
      default: return 'badge-soft-secondary';
    }
  }

  /** Linhas reenviáveis por evento (o botão "todas do evento" só aparece com mais de uma). */
  private get reenviaveisPorEvento(): Map<number, number> {
    const m = new Map<number, number>();
    this.envios.filter(e => e.reenviavel).forEach(e => m.set(e.idEvento, (m.get(e.idEvento) ?? 0) + 1));
    return m;
  }

  /** Mostra "Reenviar as n do evento" só na primeira linha reenviável de cada evento. */
  reenviarEventoN(e: WahaEnvio): number {
    if (!e.reenviavel) { return 0; }
    const primeira = this.envios.find(x => x.idEvento === e.idEvento && x.reenviavel);
    const n = this.reenviaveisPorEvento.get(e.idEvento) ?? 0;
    return primeira === e && n > 1 ? n : 0;
  }

  async reenviar(e: WahaEnvio, evento: boolean): Promise<void> {
    const chave = evento ? 'e' + e.idEvento : 'l' + e.id;
    if (this.aReenviar.has(chave)) { return; }
    const linhas = evento ? this.envios.filter(x => x.idEvento === e.idEvento && x.reenviavel) : [e];
    const duplica = linhas.some(x => PODE_TER_SAIDO.includes(x.estado));
    const ok = await this.confirmacao.confirmar({
      titulo: evento ? `Reenviar as ${linhas.length} mensagens não enviadas deste evento?` : 'Reenviar esta mensagem?',
      texto: 'Sai pela sessão de origem atual do tipo, com o mesmo texto.',
      detalhes: duplica ? ['Uma mensagem que falhou por falta de resposta do servidor pode já ter chegado: reenviar pode duplicá-la.'] : [],
      botaoConfirmar: evento ? 'Reenviar as mensagens' : 'Reenviar a mensagem'
    });
    if (!ok) { return; }
    this.aReenviar.add(chave);
    this.wahaService.reenviar(evento ? { idEvento: e.idEvento } : { idEnvio: e.id }).subscribe({
      next: (r) => {
        this.aReenviar.delete(chave);
        const n = r?.reenviados ?? 0;
        this.toastr.success(n === 0 ? 'Nenhuma mensagem para reenviar.' : n === 1 ? '1 mensagem reenviada.' : `${n} mensagens reenviadas.`);
        this.carregarEnvios();
      },
      error: (err) => {
        this.aReenviar.delete(chave);
        this.toastr.error(err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível reenviar.'));
        if (err?.status === 409) { this.carregar(); this.carregarEnvios(); }
      }
    });
  }

  trackTipo(_i: number, t: WahaTipo): string { return t.tipo; }
  trackEnvio(_i: number, e: WahaEnvio): number { return e.id; }
}
