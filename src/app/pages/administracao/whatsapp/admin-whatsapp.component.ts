import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { WhatsappService } from '../../../services/whatsapp.service';
import { EquipaService } from '../../../services/equipa.service';
import { LoginServiceService } from '../../../services/login-service.service';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { mensagemErroGravar, mensagemErroLista, normalizar } from '../convite-link';
import {
  CONTACTO_TEXTO, CampoTelemovel, ESTADO_ENVIO_TEXTO, ESTADO_NUMERO_TEXTO, EstadoEnvio, EstadoNumero, TIPO_DESTINATARIO_TEXTO,
  TipoDestinatario, WhatsappConfig, WhatsappDestinatario, WhatsappEnvio, WhatsappFicha, paraGravarTelemovel
} from './whatsappData';

interface Candidato { id: number; nome: string; detalhe: string; pesquisa: string; }

type OpcaoContacto = 'contactoAtleta' | 'contactoPai' | 'contactoMae';

/** Opções Atleta/Pai/Mãe: de uma entrada (atleta ou equipa) ou de um membro jogador de uma equipa. */
type Opcoes = Partial<Record<OpcaoContacto, boolean | null>>;

/** Membros de uma equipa aberta (só em memória). */
interface Membros { lista: WhatsappFicha[]; aCarregar: boolean; erro: string; }

/** Número em edição (um de cada vez). origem distingue a mesma ficha em linhas diferentes. */
interface Edicao { origem: string; tipo: 'JOGADOR' | 'STAFF'; id: number; nome: string; campo: CampoTelemovel; valor: string; aGravar: boolean; erro: string; }

const SEM_PERMISSAO = 'Só o super-utilizador pode configurar o WhatsApp.';
const CAMPOS_JOGADOR: CampoTelemovel[] = ['telemovel', 'paiTelemovel', 'maeTelemovel'];
const CAMPOS_STAFF: CampoTelemovel[] = ['telemovel'];

// Envio por WhatsApp quando um micro ciclo é publicado: estado, destinatários, teste e registo.
// Só o super-utilizador vê o separador; o backend recusa os outros (403).
@Component({
  selector: 'app-admin-whatsapp',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-whatsapp.component.html',
  styleUrls: ['../admin-seccao.css', './admin-whatsapp.component.css']
})
export class AdminWhatsappComponent implements OnInit {
  readonly tipos: TipoDestinatario[] = ['JOGADOR', 'STAFF', 'EQUIPA'];
  readonly tipoTexto = TIPO_DESTINATARIO_TEXTO;
  readonly contactoTexto = CONTACTO_TEXTO;
  readonly opcoes: { campo: OpcaoContacto; texto: string }[] = [
    { campo: 'contactoAtleta', texto: 'Atleta' }, { campo: 'contactoPai', texto: 'Pai' }, { campo: 'contactoMae', texto: 'Mãe' }
  ];

  config: WhatsappConfig | null = null;
  erroConfig = '';
  aMudar = false;

  destinatarios: WhatsappDestinatario[] = [];
  aCarregarDest = true;
  erroDest = '';
  mensagemDest = '';
  aGravarDest = false;
  /** Opções Atleta/Pai/Mãe a gravar: chave 'd<id>' (entrada) ou 'm<id da equipa>-<id do jogador>' (membro). */
  readonly aGravarContactos = new Set<string>();
  /** Erro da última gravação das opções, pela mesma chave (mostrado na própria linha). */
  readonly erroContactos = new Map<string, string>();
  /** Equipas abertas (id da entrada) e os seus membros. */
  readonly membros = new Map<number, Membros>();
  edicao: Edicao | null = null;

  tipo: TipoDestinatario = 'JOGADOR';
  pesquisa = '';
  private candidatos: Partial<Record<TipoDestinatario, Candidato[]>> = {};
  aCarregarCand = false;
  erroCand = '';

  numeroTeste = '';
  aEnviar = false;
  resultadoTeste: { ok: boolean; texto: string } | null = null;

  envios: WhatsappEnvio[] = [];
  aCarregarEnvios = true;
  erroEnvios = '';

  constructor(private whatsappService: WhatsappService, private equipaService: EquipaService,
    private loginService: LoginServiceService, private confirmacao: ConfirmacaoService, private toastr: ToastrService) { }

  ngOnInit(): void {
    this.carregarConfig();
    this.carregarDestinatarios();
    this.carregarEnvios();
    this.carregarCandidatos();
  }

  // ===== Estado =====
  carregarConfig(): void {
    this.erroConfig = '';
    this.whatsappService.getConfig().subscribe({
      next: (c) => { this.config = c; },
      error: (err) => { this.erroConfig = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível carregar o estado do WhatsApp.'); }
    });
  }

  async mudarAtivo(evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const ativo = input.checked;
    if (!this.config) { return; }
    const ok = await this.confirmacao.confirmar(ativo
      ? {
        titulo: 'Ligar o envio por WhatsApp?',
        texto: 'Cada micro ciclo publicado passa a ser enviado por WhatsApp às pessoas da lista.',
        detalhes: this.config.servidorConfigurado ? [] : ['As credenciais do servidor estão em falta: os envios ficam registados como "Não configurado".'],
        botaoConfirmar: 'Ligar WhatsApp'
      }
      : {
        titulo: 'Desligar o envio por WhatsApp?',
        texto: 'As publicações deixam de enviar mensagens. A lista de destinatários fica guardada.',
        botaoConfirmar: 'Desligar WhatsApp', perigo: true
      });
    if (!ok) {
      input.checked = this.config.ativo; // repõe o interruptor
      return;
    }
    this.aMudar = true;
    this.whatsappService.setAtivo(ativo).subscribe({
      next: (c) => {
        this.aMudar = false;
        this.config = c;
        this.toastr.success(`WhatsApp ${c.ativo ? 'ligado' : 'desligado'}.`);
      },
      error: (err) => {
        this.aMudar = false;
        input.checked = this.config?.ativo ?? false;
        this.toastr.error(err?.status === 403 ? SEM_PERMISSAO
          : mensagemErroGravar(err, `Não foi possível ${ativo ? 'ligar' : 'desligar'} o WhatsApp.`));
      }
    });
  }

  get alteracao(): string {
    const c = this.config;
    if (!c?.dataAlteracao) { return 'Nunca foi ligado neste clube.'; }
    const quem = c.alteradoPor ? ` por ${c.alteradoPor}` : '';
    return `${c.ativo ? 'Ligado' : 'Desligado'}${quem} em ${this.dataTexto(c.dataAlteracao)}`;
  }

  // "yyyy-MM-dd HH:mm" -> "dd/mm/yyyy HH:mm"
  dataTexto(s: string | null): string {
    return (s ?? '').replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1');
  }

  // ===== Destinatários =====
  carregarDestinatarios(): void {
    this.aCarregarDest = true;
    this.erroDest = '';
    this.whatsappService.getDestinatarios().subscribe({
      next: (l) => { this.destinatarios = l ?? []; this.aCarregarDest = false; },
      error: (err) => {
        this.aCarregarDest = false;
        this.erroDest = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível carregar os destinatários.');
      }
    });
  }

  mudarTipo(): void {
    this.pesquisa = '';
    this.carregarCandidatos();
  }

  carregarCandidatos(): void {
    const tipo = this.tipo;
    this.erroCand = '';
    this.aCarregarCand = !this.candidatos[tipo];
    if (!this.aCarregarCand) { return; }
    const pedido: Observable<any> = tipo === 'JOGADOR' ? this.loginService.getAtletasAdmin()
      : tipo === 'STAFF' ? this.equipaService.getAllStaff() : this.equipaService.getEquipasPorEpoca();
    pedido.subscribe({
      next: (lista: any) => {
        const itens: any[] = Array.isArray(lista) ? lista : [];
        // getAtletasAdmin: FichaAtletaAdmin (só fichas ativas e não unificadas; o backend recusa as inativas);
        // getAllStaff: ElementoSeleccao (id em id_Jogador, nome em nome_Jogador); getEquipasPorEpoca: { id, escalao }
        const cands = tipo === 'JOGADOR'
          ? itens.filter(a => a.estadoFicha === '1' && !a.idUnificadoEm)
            .map(a => this.candidato(Number(a.idJogador), a.nome ?? '', a.nomeCompleto && a.nomeCompleto !== a.nome ? a.nomeCompleto : ''))
          : tipo === 'STAFF'
            ? itens.map(s => this.candidato(Number(s.id_Jogador), s.nome_Jogador ?? '', ''))
            : itens.map(e => this.candidato(Number(e.id), e.escalao ?? '', ''));
        this.candidatos[tipo] = cands.sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
        if (this.tipo === tipo) { this.aCarregarCand = false; }
      },
      error: (err: any) => {
        if (this.tipo !== tipo) { return; }
        this.aCarregarCand = false;
        this.erroCand = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível carregar a lista. Tente de novo.');
      }
    });
  }

  private candidato(id: number, nome: string, detalhe: string): Candidato {
    return { id, nome, detalhe, pesquisa: normalizar(`${nome} ${detalhe}`) };
  }

  /** Até 8 do tipo escolhido que contêm todas as palavras pesquisadas; fora os que já estão na lista. */
  get sugestoes(): Candidato[] {
    const lista = this.candidatos[this.tipo];
    if (!lista) { return []; }
    const termos = normalizar(this.pesquisa).split(/\s+/).filter(t => t);
    const usados = new Set(this.destinatarios.filter(d => d.tipo === this.tipo).map(d => d.idReferencia));
    return lista.filter(c => !usados.has(c.id) && termos.every(t => c.pesquisa.includes(t))).slice(0, 8);
  }

  adicionar(c: Candidato): void {
    this.aGravarDest = true;
    this.mensagemDest = '';
    this.whatsappService.addDestinatario(this.tipo, c.id).subscribe({
      next: (l) => {
        this.aGravarDest = false;
        this.destinatarios = l ?? [];
        this.mensagemDest = `${c.nome} adicionado.`;
      },
      error: (err) => {
        this.aGravarDest = false;
        this.toastr.error(err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, `Não foi possível adicionar ${c.nome}.`));
      }
    });
  }

  async remover(d: WhatsappDestinatario): Promise<void> {
    const ok = await this.confirmacao.confirmar({
      titulo: `Remover ${d.nome || 'este destinatário'}?`,
      texto: d.tipo === 'EQUIPA'
        ? 'Os membros da equipa deixam de receber mensagens (exceto os que estão na lista por si).'
        : 'Deixa de receber mensagens quando um micro ciclo é publicado.',
      botaoConfirmar: 'Remover', perigo: true
    });
    if (!ok) { return; }
    this.aGravarDest = true;
    this.mensagemDest = '';
    this.whatsappService.removeDestinatario(d.id).subscribe({
      next: (l) => {
        this.aGravarDest = false;
        this.destinatarios = l ?? [];
        this.membros.delete(d.id);
        this.limparEstado(this.origem(d, true) + '-');
        if (this.edicao?.origem === this.origem(d)) { this.edicao = null; }
        this.mensagemDest = `${d.nome || 'Destinatário'} removido.`;
      },
      error: (err) => {
        this.aGravarDest = false;
        this.toastr.error(err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível remover o destinatário.'));
      }
    });
  }

  trackDest(_i: number, d: WhatsappDestinatario): number { return d.id; }
  trackFicha(_i: number, f: WhatsappFicha): string { return f.tipo + f.id; }

  // ===== Opções Atleta/Pai/Mãe (gravam logo) =====
  /** A última opção marcada não se pode desmarcar (pelo menos uma). */
  ultimaMarcada(o: Opcoes, campo: OpcaoContacto): boolean {
    return !!o[campo] && this.marcadas(o) === 1;
  }

  marcadas(o: Opcoes): number {
    return [o.contactoAtleta, o.contactoPai, o.contactoMae].filter(v => v).length;
  }

  avisoId(chave: string, campo: CampoTelemovel): string { return `aw-aviso-${chave}-${campo}`; }

  /** Caixa de um contacto: liga o aviso de número vazio/inválido e a regra "pelo menos um". */
  descritoPor(o: Opcoes, chave: string, f: WhatsappFicha, campo: CampoTelemovel): string | null {
    const op = this.opcaoDe(campo);
    const ids = [
      o[op] && this.estado(f, campo) !== 'VALIDO' ? this.avisoId(chave, campo) : '',
      this.ultimaMarcada(o, op) ? `aw-min-${chave}` : ''
    ].filter(i => i);
    return ids.length ? ids.join(' ') : null;
  }

  /** Opções com a caixa mudada; null se ficasse nenhuma marcada. */
  private novasOpcoes(o: Opcoes, campo: OpcaoContacto, marcado: boolean): Required<Record<OpcaoContacto, boolean>> | null {
    const novo = { contactoAtleta: !!o.contactoAtleta, contactoPai: !!o.contactoPai, contactoMae: !!o.contactoMae, [campo]: marcado };
    return novo.contactoAtleta || novo.contactoPai || novo.contactoMae ? novo : null;
  }

  mudarContacto(d: WhatsappDestinatario, campo: OpcaoContacto, evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const novo = this.novasOpcoes(d, campo, input.checked);
    if (!novo) { input.checked = true; return; }
    const chave = this.origem(d);
    this.aGravarContactos.add(chave);
    this.erroContactos.delete(chave);
    this.mensagemDest = '';
    this.whatsappService.setContactos(d.id, novo.contactoAtleta, novo.contactoPai, novo.contactoMae).subscribe({
      next: (l) => {
        this.aGravarContactos.delete(chave);
        this.destinatarios = l ?? [];
        this.mensagemDest = `Contactos de ${d.nome || 'destinatário'} gravados.`;
        // os membros que seguem a equipa passam a ter as opções novas (vêm do servidor)
        if (d.tipo === 'EQUIPA' && this.membros.has(d.id)) { this.carregarMembros(d.id); }
      },
      error: (err) => {
        this.aGravarContactos.delete(chave);
        input.checked = !!d[campo]; // repõe a caixa
        this.erroContactos.set(chave, err?.status === 403 ? SEM_PERMISSAO
          : mensagemErroGravar(err, 'Não foi possível gravar a escolha. Tente de novo.'));
        this.carregarDestinatarios();
      }
    });
  }

  // ===== Escolha própria de um atleta numa equipa (substitui a da equipa só para ele) =====
  chaveMembro(d: WhatsappDestinatario, f: WhatsappFicha): string { return `${this.origem(d, true)}-${f.id}`; }

  /** Membro jogador com opções vindas do servidor (o staff recebe sempre no seu número). */
  comEscolha(f: WhatsappFicha): boolean { return f.tipo === 'JOGADOR' && f.escolhaPropria != null; }

  /** Também é entrada direta: recebe a soma das duas escolhas. */
  tambemDireto(f: WhatsappFicha): boolean {
    return f.tipo === 'JOGADOR' && this.destinatarios.some(x => x.tipo === 'JOGADOR' && x.idReferencia === f.id && !x.removido);
  }

  /** A primeira mudança de quem segue a equipa cria a escolha própria a partir das opções efetivas. */
  mudarContactoMembro(d: WhatsappDestinatario, f: WhatsappFicha, campo: OpcaoContacto, evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const novo = this.novasOpcoes(f, campo, input.checked);
    if (!novo) { input.checked = true; return; }
    this.gravarMembro(d, f, this.whatsappService.setContactosMembro(d.id, f.id, novo.contactoAtleta, novo.contactoPai, novo.contactoMae),
      `Escolha de ${f.nome || 'atleta'} gravada.`, () => { input.checked = !!f[campo]; });
  }

  seguirEquipa(d: WhatsappDestinatario, f: WhatsappFicha): void {
    this.gravarMembro(d, f, this.whatsappService.seguirEquipa(d.id, f.id), `${f.nome || 'O atleta'} passa a seguir a equipa.`);
  }

  private gravarMembro(d: WhatsappDestinatario, f: WhatsappFicha, pedido: Observable<WhatsappFicha[]>, sucesso: string, repor?: () => void): void {
    const chave = this.chaveMembro(d, f);
    this.aGravarContactos.add(chave);
    this.erroContactos.delete(chave);
    this.mensagemDest = '';
    pedido.subscribe({
      next: (l) => {
        this.aGravarContactos.delete(chave);
        const m = this.membros.get(d.id);
        if (m) { m.lista = l ?? []; }
        this.mensagemDest = sucesso;
        this.carregarDestinatarios(); // o resumo da equipa (contactos sem número) muda
      },
      error: (err) => {
        this.aGravarContactos.delete(chave);
        repor?.();
        this.erroContactos.set(chave, err?.status === 403 ? SEM_PERMISSAO
          : mensagemErroGravar(err, 'Não foi possível gravar a escolha. Tente de novo.'));
        if (this.membros.has(d.id)) { this.carregarMembros(d.id); }
      }
    });
  }

  private limparEstado(prefixo: string): void {
    [...this.aGravarContactos].filter(k => k.startsWith(prefixo)).forEach(k => this.aGravarContactos.delete(k));
    [...this.erroContactos.keys()].filter(k => k.startsWith(prefixo)).forEach(k => this.erroContactos.delete(k));
  }

  // ===== Membros das equipas (pedidos só ao abrir) =====
  aberta(d: WhatsappDestinatario): boolean { return this.membros.has(d.id); }

  alternarMembros(d: WhatsappDestinatario): void {
    if (this.membros.delete(d.id)) {
      this.limparEstado(this.origem(d, true) + '-');
      if (this.edicao?.origem === this.origem(d, true)) { this.edicao = null; }
      return;
    }
    this.carregarMembros(d.id);
  }

  carregarMembros(id: number): void {
    const atual = this.membros.get(id);
    const m: Membros = { lista: atual?.lista ?? [], aCarregar: true, erro: '' };
    this.membros.set(id, m);
    this.whatsappService.getMembrosEquipa(id).subscribe({
      next: (l) => { m.lista = l ?? []; m.aCarregar = false; },
      error: (err) => {
        m.aCarregar = false;
        m.erro = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível carregar os membros.');
      }
    });
  }

  // ===== Números =====
  /** Chave da linha onde a ficha aparece: a entrada direta ou a lista de membros de uma equipa. */
  origem(d: WhatsappDestinatario, membros = false): string { return (membros ? 'm' : 'd') + d.id; }

  /** Número da ficha -> opção de envio do destinatário (Atleta/Pai/Mãe). */
  opcaoDe(campo: CampoTelemovel): OpcaoContacto {
    return campo === 'telemovel' ? 'contactoAtleta' : campo === 'paiTelemovel' ? 'contactoPai' : 'contactoMae';
  }

  /** O contacto recebe, segundo as opções da entrada (atleta ou equipa)? O staff recebe sempre no seu número. */
  recebe(escolha: Opcoes, f: WhatsappFicha, campo: CampoTelemovel): boolean {
    return f.tipo === 'STAFF' || !!escolha[this.opcaoDe(campo)];
  }

  campos(f: WhatsappFicha): CampoTelemovel[] {
    return f.tipo === 'STAFF' ? CAMPOS_STAFF : CAMPOS_JOGADOR;
  }

  numeroDe(f: WhatsappFicha, campo: CampoTelemovel): string | null { return f[campo]; }

  estado(f: WhatsappFicha, campo: CampoTelemovel): EstadoNumero {
    const e = campo === 'telemovel' ? f.estadoTelemovel : campo === 'paiTelemovel' ? f.estadoPaiTelemovel : f.estadoMaeTelemovel;
    return e ?? 'VAZIO';
  }

  estadoNumeroTexto(e: EstadoNumero): string { return ESTADO_NUMERO_TEXTO[e]; }

  estadoNumeroClasse(e: EstadoNumero): string {
    return e === 'VALIDO' ? 'badge-soft-success' : e === 'INVALIDO' ? 'badge-soft-danger' : 'badge-soft-secondary';
  }

  /** "Atleta", "Pai (Rui)", "Mãe", "Telemóvel" (staff). */
  rotulo(f: WhatsappFicha, campo: CampoTelemovel): string {
    if (campo === 'telemovel') { return f.tipo === 'STAFF' ? 'Telemóvel' : 'Atleta'; }
    const nome = (campo === 'paiTelemovel' ? f.paiNome : f.maeNome)?.trim();
    const quem = campo === 'paiTelemovel' ? 'Pai' : 'Mãe';
    return nome ? `${quem} (${nome})` : quem;
  }

  /** Para leitores de ecrã: "telemóvel do pai de J1". */
  descricao(f: WhatsappFicha, campo: CampoTelemovel): string {
    const de = campo === 'paiTelemovel' ? 'do pai de ' : campo === 'maeTelemovel' ? 'da mãe de ' : 'de ';
    return `telemóvel ${de}${f.nome || 'sem nome'}`;
  }

  idBotao(origem: string, f: WhatsappFicha, campo: CampoTelemovel): string { return `aw-ed-${origem}-${f.tipo}${f.id}-${campo}`; }

  emEdicao(origem: string, f: WhatsappFicha, campo: CampoTelemovel): boolean {
    const e = this.edicao;
    return !!e && e.origem === origem && e.tipo === f.tipo && e.id === f.id && e.campo === campo;
  }

  editar(origem: string, f: WhatsappFicha, campo: CampoTelemovel): void {
    if (this.edicao?.aGravar) { return; }
    this.edicao = { origem, tipo: f.tipo, id: f.id, nome: f.nome, campo, valor: f[campo] ?? '', aGravar: false, erro: '' };
    setTimeout(() => document.getElementById('aw-ed-input')?.focus());
  }

  get edicaoInvalida(): boolean { return !!this.edicao && paraGravarTelemovel(this.edicao.valor) === null; }

  cancelarEdicao(): void {
    const e = this.edicao;
    if (!e || e.aGravar) { return; }
    this.edicao = null;
    this.focarBotao(e);
  }

  gravarNumero(): void {
    const e = this.edicao;
    if (!e || e.aGravar) { return; }
    const valor = paraGravarTelemovel(e.valor);
    if (valor === null) { return; }
    e.aGravar = true;
    e.erro = '';
    this.whatsappService.setTelemovel({ tipo: e.tipo, id: e.id, [e.campo]: valor }).subscribe({
      next: () => {
        this.edicao = null;
        this.toastr.success('Número gravado.');
        this.mensagemDest = 'Número gravado.';
        this.recarregarTudo();
        this.focarBotao(e);
      },
      error: (err) => {
        e.aGravar = false;
        const msg = err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível gravar o número.');
        if (err?.status === 400 && /inativa/i.test(err?.error?.message ?? '')) {
          // a ficha deixou de estar ativa: fecha a edição e mostra-a só de leitura
          this.edicao = null;
          this.toastr.error(msg);
          this.recarregarTudo();
          return;
        }
        e.erro = msg;
      }
    });
  }

  /** O mesmo número pode aparecer em várias linhas (staff ligado, entrada direta e equipa): recarrega tudo. */
  private recarregarTudo(): void {
    this.carregarDestinatarios();
    this.membros.forEach((_m, id) => this.carregarMembros(id));
  }

  private focarBotao(e: Edicao): void {
    setTimeout(() => document.getElementById(`aw-ed-${e.origem}-${e.tipo}${e.id}-${e.campo}`)?.focus());
  }

  // ===== Teste =====
  get numeroLimpo(): string { return this.numeroTeste.replace(/\s+/g, ''); }
  get numeroValido(): boolean { return /^9\d{8}$/.test(this.numeroLimpo); }

  enviarTeste(): void {
    if (!this.numeroValido || this.aEnviar) { return; }
    this.aEnviar = true;
    this.resultadoTeste = null;
    this.whatsappService.enviarTeste(this.numeroLimpo).subscribe({
      next: (e) => {
        this.aEnviar = false;
        const ok = e?.estado === 'ENVIADO';
        const estado = e?.estado ? this.estadoTexto(e.estado) : 'Sem resposta';
        this.resultadoTeste = ok
          ? { ok, texto: `Mensagem aceite pelo WhatsApp para ${e.numeroMascarado ?? 'o número indicado'}. Confirme no telemóvel.` }
          : { ok, texto: `Não enviada: ${estado}.${e?.erro ? ' ' + e.erro : ''}` };
        this.carregarEnvios();
      },
      error: (err) => {
        this.aEnviar = false;
        this.resultadoTeste = {
          ok: false, texto: err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível enviar a mensagem de teste.')
        };
      }
    });
  }

  // ===== Registo =====
  carregarEnvios(): void {
    this.aCarregarEnvios = true;
    this.erroEnvios = '';
    this.whatsappService.getEnvios().subscribe({
      next: (l) => { this.envios = l ?? []; this.aCarregarEnvios = false; },
      error: (err) => {
        this.aCarregarEnvios = false;
        this.erroEnvios = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível carregar os envios.');
      }
    });
  }

  estadoTexto(e: EstadoEnvio): string { return ESTADO_ENVIO_TEXTO[e] ?? e; }

  estadoClasse(e: EstadoEnvio): string {
    return e === 'ENVIADO' ? 'badge-soft-success' : e === 'FALHOU' ? 'badge-soft-danger'
      : e === 'NAO_CONFIGURADO' ? 'badge-soft-warning' : 'badge-soft-secondary';
  }
}
