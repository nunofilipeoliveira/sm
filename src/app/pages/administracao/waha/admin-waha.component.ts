import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, catchError, firstValueFrom, merge, of, switchMap, takeUntil, timer } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { WahaService } from '../../../services/waha.service';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { mensagemErroGravar, mensagemErroLista } from '../convite-link';
import { AdminWhatsappDestinatariosComponent } from '../whatsapp-destinatarios/admin-whatsapp-destinatarios.component';
import { WahaNotificacoesComponent } from './waha-notificacoes.component';
import {
  AcaoWaha, ESTADO_TESTE_TEXTO, EstadoTeste, SERVIDOR_TEXTO, WahaEstado, WahaSessao, WahaTeste, estadoSessaoTexto
} from './wahaData';

type Metodo = 'QR' | 'CODIGO';

/**
 * Passo de emparelhamento (um de cada vez). qr e codigo só em memória: limpos ao parar.
 * fase: A_CONSULTAR (consulta a cada 4 s), TEMPO (3 min sem ligar), PAROU (FAILED/STOPPED/NAO_EXISTE), ERRO (pedido falhou).
 */
interface Emparelhamento {
  sessao: WahaSessao;
  metodo: Metodo;
  estado: string | null;
  fase: 'A_CONSULTAR' | 'TEMPO' | 'PAROU' | 'ERRO';
  mensagem: string;
  aviso: string;
  qr: string | null;
  codigo: string | null;
  codigoPedido: boolean;
  aPedirCodigo: boolean;
}

const SEM_PERMISSAO = 'Só o super-utilizador pode configurar a WAHA.';
const CONSULTA_QR_MS = 4000;
const MAX_QR_MS = 180000;
const CONSULTA_TESTE_MS = 3000;
const MAX_TESTE_MS = 120000;
const MAX_TEXTO = 1000;
const FINAIS_TESTE: EstadoTeste[] = ['LIDO', 'FALHOU', 'SEM_WHATSAPP'];

/** Telemóvel português: tira espaços/separadores e o indicativo; devolve os 9 dígitos ou null. */
function numeroLocal(valor: string): string | null {
  const d = (valor ?? '').replace(/[\s\-.()]/g, '').replace(/^(\+351|00351|351)(?=9\d{8}$)/, '');
  return /^9\d{8}$/.test(d) ? d : null;
}

// Ligação ao WhatsApp pela WAHA (WhatsApp Web): servidor, sessões, emparelhamento, tipos de mensagem, destinatários,
// testes e registo.
// Só o super-utilizador vê o separador; o backend recusa os outros (403).
@Component({
  selector: 'app-admin-waha',
  standalone: true,
  imports: [CommonModule, FormsModule, WahaNotificacoesComponent, AdminWhatsappDestinatariosComponent],
  templateUrl: './admin-waha.component.html',
  styleUrls: ['../admin-seccao.css', './admin-waha.component.css']
})
export class AdminWahaComponent implements OnInit, OnDestroy {
  @ViewChild(WahaNotificacoesComponent) private notificacoes?: WahaNotificacoesComponent;

  readonly maxTexto = MAX_TEXTO;
  readonly servidorTexto = SERVIDOR_TEXTO;
  readonly estadoSessaoTexto = estadoSessaoTexto;

  estado: WahaEstado | null = null;
  aCarregarEstado = false;
  erroEstado = '';
  /** Sessões com uma ação em curso. */
  readonly aAgir = new Set<number>();

  numeroNova = '';
  metodoNova: Metodo = 'QR';
  aAdicionar = false;
  erroNova = '';

  par: Emparelhamento | null = null;
  private readonly pararPar$ = new Subject<void>();

  idSessaoTeste: number | null = null;
  numeroTeste = '';
  textoTeste = '';
  aEnviar = false;
  erroTeste = '';
  ultimoTeste: WahaTeste | null = null;
  private readonly pararTeste$ = new Subject<void>();

  testes: WahaTeste[] = [];
  aCarregarTestes = true;
  erroTestes = '';

  constructor(private wahaService: WahaService, private confirmacao: ConfirmacaoService, private toastr: ToastrService) { }

  ngOnInit(): void {
    this.carregarEstado();
    this.carregarTestes();
  }

  ngOnDestroy(): void {
    this.pararPar$.next();
    this.pararTeste$.next();
    this.par = null;
  }

  // ===== Servidor e sessões =====
  carregarEstado(): void {
    this.aCarregarEstado = true;
    this.erroEstado = '';
    this.wahaService.getEstado().subscribe({
      next: (e) => {
        this.aCarregarEstado = false;
        this.estado = e;
        const ligadas = this.sessoesLigadas;
        if (!ligadas.some(s => s.id === this.idSessaoTeste)) {
          this.idSessaoTeste = ligadas.length === 1 ? ligadas[0].id : null;
        }
      },
      error: (err) => {
        this.aCarregarEstado = false;
        this.erroEstado = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível carregar o estado da WAHA.');
      }
    });
  }

  /** Sem configuração no servidor, todas as ações ficam desativadas. */
  get desativado(): boolean { return !this.estado || this.estado.servidor === 'NAO_CONFIGURADA'; }

  get sessoes(): WahaSessao[] { return this.estado?.sessoes ?? []; }

  get sessoesLigadas(): WahaSessao[] { return this.sessoes.filter(s => s.estado === 'WORKING'); }

  get versaoTexto(): string {
    const e = this.estado;
    return `Versão ${e?.versao || '—'}, motor ${e?.motor || '—'}, tier ${e?.tier || '—'}`;
  }

  servidorClasse(): string {
    const s = this.estado?.servidor;
    return s === 'LIGADA' ? 'badge-soft-success' : s === 'NAO_CONFIGURADA' ? 'badge-soft-warning' : 'badge-soft-danger';
  }

  estadoSessaoClasse(e: string | null): string {
    return e === 'WORKING' ? 'badge-soft-success' : e === 'SCAN_QR_CODE' || e === 'STARTING' ? 'badge-soft-info'
      : e === 'FAILED' || e === 'NAO_EXISTE' ? 'badge-soft-danger' : 'badge-soft-secondary';
  }

  /** "912345678" -> "912 345 678". */
  formataNumero(n: string | null): string { return (n ?? '').replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3'); }

  /** "912345678" -> "9******78" (aviso R10). */
  mascara(n: string | null): string { return n && n.length >= 3 ? `${n[0]}******${n.slice(-2)}` : '—'; }

  // "yyyy-MM-dd HH:mm" -> "dd/mm/yyyy HH:mm"
  dataTexto(s: string | null): string {
    return (s ?? '').replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1');
  }

  /** "último estado conhecido: Ligada às 18:02 de 30/12/2026" (a WAHA não respondeu). */
  ultimoConhecido(s: WahaSessao): string {
    if (!s.ultimoEstado) { return 'Estado desconhecido: o servidor WAHA não respondeu.'; }
    const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(s.dataEstado ?? '');
    return `Último estado conhecido: ${estadoSessaoTexto(s.ultimoEstado)}${m ? ` às ${m[4]} de ${m[3]}/${m[2]}/${m[1]}` : ''}.`;
  }

  pode(s: WahaSessao, acao: AcaoWaha | 'EMPARELHAR'): boolean {
    const e = s.estado;
    switch (acao) {
      case 'PARAR': return e === 'WORKING' || e === 'STARTING' || e === 'SCAN_QR_CODE';
      case 'INICIAR': return e === 'STOPPED' || e === 'FAILED';
      case 'REINICIAR': return e === 'WORKING' || e === 'FAILED' || e === 'SCAN_QR_CODE';
      case 'EMPARELHAR': return e === 'SCAN_QR_CODE';
      case 'RECRIAR': return e === 'NAO_EXISTE';
      default: return true; // REMOVER
    }
  }

  async executar(s: WahaSessao, acao: AcaoWaha): Promise<void> {
    if (acao === 'REMOVER') {
      // tipos de mensagem em WAHA com origem nesta sessão (R7); se T1 falhar, confirma sem o número
      const n = await firstValueFrom(this.wahaService.getNotificacoes().pipe(catchError(() => of(null))))
        .then(d => d?.tipos?.filter(t => t.canal === 'WAHA' && t.idSessao === s.id).length ?? 0);
      const ok = await this.confirmacao.confirmar({
        titulo: `Remover a sessão de ${this.formataNumero(s.numero)}?`,
        texto: 'O telemóvel deixa de estar ligado e será preciso emparelhar de novo.',
        detalhes: n > 0 ? [n === 1 ? 'Esta sessão é a origem de 1 tipo de mensagem, que deixa de ser enviado.'
          : `Esta sessão é a origem de ${n} tipos de mensagem, que deixam de ser enviados.`] : [],
        botaoConfirmar: 'Remover', perigo: true
      });
      if (!ok) { return; }
    }
    if (this.par?.sessao.id === s.id && (acao === 'PARAR' || acao === 'REMOVER')) { this.fecharPar(false); }
    this.aAgir.add(s.id);
    this.wahaService.acao(s.id, acao).subscribe({
      next: (r) => {
        this.aAgir.delete(s.id);
        const feito: Record<AcaoWaha, string> = {
          PARAR: 'Sessão parada.', INICIAR: 'Sessão iniciada.', REINICIAR: 'Sessão reiniciada.',
          RECRIAR: 'Sessão recriada.', REMOVER: 'Sessão removida.'
        };
        this.toastr.success(feito[acao]);
        if (acao === 'REMOVER') { this.notificacoes?.carregar(); } // os tipos dessa sessão passam a "Sem sessão"
        // sem ligação ao telemóvel, volta ao passo de emparelhamento
        if (acao === 'RECRIAR' || (acao !== 'REMOVER' && acao !== 'PARAR' && (r?.estado === 'STARTING' || r?.estado === 'SCAN_QR_CODE'))) {
          this.abrirPar(r ?? s, 'QR');
        }
        this.carregarEstado();
      },
      error: (err) => {
        this.aAgir.delete(s.id);
        this.toastr.error(err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível concluir a ação na sessão.'));
        this.carregarEstado();
      }
    });
  }

  // ===== Adicionar =====
  get numeroNovaValido(): boolean { return numeroLocal(this.numeroNova) !== null; }

  adicionar(): void {
    const numero = numeroLocal(this.numeroNova);
    if (!numero || this.aAdicionar || this.desativado) { return; }
    this.aAdicionar = true;
    this.erroNova = '';
    this.wahaService.addSessao(numero).subscribe({
      next: (s) => {
        this.aAdicionar = false;
        this.numeroNova = '';
        this.toastr.success('Sessão criada.');
        this.abrirPar(s, this.metodoNova);
        this.carregarEstado();
      },
      error: (err) => {
        this.aAdicionar = false;
        this.erroNova = err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível criar a sessão.');
      }
    });
  }

  // ===== Emparelhamento =====
  abrirPar(s: WahaSessao, metodo: Metodo): void {
    this.pararPar$.next();
    this.par = {
      sessao: s, metodo, estado: s.estado, fase: 'A_CONSULTAR', mensagem: '', aviso: '',
      qr: null, codigo: null, codigoPedido: false, aPedirCodigo: false
    };
    this.consultarPar();
    setTimeout(() => document.getElementById('aw-par-titulo')?.focus());
  }

  private consultarPar(): void {
    const p = this.par;
    if (!p) { return; }
    this.pararPar$.next();
    p.fase = 'A_CONSULTAR';
    p.mensagem = '';
    timer(0, CONSULTA_QR_MS).pipe(
      switchMap(() => this.wahaService.getEmparelhamento(p.sessao.id)),
      takeUntil(merge(this.pararPar$, timer(MAX_QR_MS)))
    ).subscribe({
      next: (s) => this.recebePar(p, s),
      error: (err) => {
        if (this.par !== p) { return; }
        this.limparPar(p);
        p.fase = 'ERRO';
        p.mensagem = err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível consultar a sessão.');
      },
      complete: () => {
        // terminou sem mudar de fase: foi o tempo máximo
        if (this.par === p && p.fase === 'A_CONSULTAR') {
          this.limparPar(p);
          p.fase = 'TEMPO';
          p.mensagem = 'Tempo esgotado. O telemóvel não foi ligado a tempo.';
        }
      }
    });
  }

  private recebePar(p: Emparelhamento, s: WahaSessao): void {
    if (this.par !== p) { return; }
    p.sessao = s;
    p.estado = s.estado;
    if (s.estado === 'SCAN_QR_CODE') {
      p.qr = s.qr ?? p.qr;
      if (p.metodo === 'CODIGO' && !p.codigoPedido) { this.pedirCodigo(); }
      return;
    }
    if (s.estado === 'WORKING') {
      this.fecharPar(false);
      this.toastr.success('Ligada');
      this.carregarEstado();
      return;
    }
    if (s.estado === 'FAILED' || s.estado === 'STOPPED' || s.estado === 'NAO_EXISTE') {
      p.fase = 'PAROU';
      p.mensagem = `A sessão ficou no estado "${estadoSessaoTexto(s.estado)}".`;
      this.limparPar(p);
      this.pararPar$.next();
    }
    // STARTING e outros: continua à espera
  }

  pedirCodigo(): void {
    const p = this.par;
    if (!p || p.aPedirCodigo) { return; }
    p.metodo = 'CODIGO';
    p.codigoPedido = true;
    p.aPedirCodigo = true;
    p.aviso = '';
    this.wahaService.pedirCodigo(p.sessao.id).subscribe({
      next: (s) => {
        p.aPedirCodigo = false;
        if (this.par === p && p.fase === 'A_CONSULTAR') { p.codigo = s?.codigo ?? null; }
      },
      error: (err) => {
        p.aPedirCodigo = false;
        if (this.par !== p) { return; }
        // sem código, o QR continua a servir (D21)
        p.metodo = 'QR';
        p.codigo = null;
        p.aviso = err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível pedir o código: use o QR code.');
      }
    });
  }

  usarCodigo(): void {
    const p = this.par;
    if (!p) { return; }
    p.metodo = 'CODIGO';
    p.codigoPedido = false;
    if (p.estado === 'SCAN_QR_CODE') { this.pedirCodigo(); } // senão, pede-o quando a sessão ficar à espera
  }

  usarQr(): void {
    if (this.par) { this.par.metodo = 'QR'; this.par.codigo = null; this.par.aviso = ''; }
  }

  /** Tempo esgotado ou sessão parada: reinicia (ou recria) a sessão e volta a consultar. Erro de rede: só volta a consultar. */
  tentarDeNovo(): void {
    const p = this.par;
    if (!p) { return; }
    p.codigoPedido = false;
    p.aviso = '';
    if (p.fase === 'ERRO') { this.consultarPar(); return; }
    const acao: AcaoWaha = p.estado === 'NAO_EXISTE' ? 'RECRIAR' : p.estado === 'STOPPED' ? 'INICIAR' : 'REINICIAR';
    this.aAgir.add(p.sessao.id);
    p.mensagem = 'A reiniciar a sessão…';
    this.wahaService.acao(p.sessao.id, acao).subscribe({
      next: () => {
        this.aAgir.delete(p.sessao.id);
        if (this.par === p) { this.consultarPar(); }
      },
      error: (err) => {
        this.aAgir.delete(p.sessao.id);
        if (this.par === p) {
          p.mensagem = err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível reiniciar a sessão.');
        }
      }
    });
  }

  fecharPar(recarregar = true): void {
    this.pararPar$.next();
    this.par = null;
    if (recarregar) { this.carregarEstado(); }
  }

  private limparPar(p: Emparelhamento): void {
    p.qr = null;
    p.codigo = null;
  }

  // ===== Mensagem de teste =====
  get numeroTesteValido(): boolean { return numeroLocal(this.numeroTeste) !== null; }

  /** Caracteres como o servidor os conta (code points: um emoji conta 1). */
  get tamanhoTexto(): number { return [...this.textoTeste].length; }

  get textoValido(): boolean { return this.textoTeste.trim() !== '' && this.tamanhoTexto <= MAX_TEXTO; }

  get podeEnviar(): boolean {
    return !this.desativado && !this.aEnviar && this.idSessaoTeste !== null && this.numeroTesteValido && this.textoValido;
  }

  enviarTeste(): void {
    const numero = numeroLocal(this.numeroTeste);
    if (!this.podeEnviar || !numero || this.idSessaoTeste === null) { return; }
    this.pararTeste$.next();
    this.aEnviar = true;
    this.erroTeste = '';
    this.ultimoTeste = null;
    this.wahaService.enviarTeste(this.idSessaoTeste, numero, this.textoTeste).subscribe({
      next: (t) => {
        this.aEnviar = false;
        this.ultimoTeste = t;
        this.carregarTestes();
        if (t && !FINAIS_TESTE.includes(t.estado) && this.estado?.confirmacaoRececao) { this.consultarTeste(t.id); }
      },
      error: (err) => {
        this.aEnviar = false;
        this.erroTeste = err?.status === 403 ? SEM_PERMISSAO : mensagemErroGravar(err, 'Não foi possível enviar a mensagem de teste.');
        if (err?.status === 409) { this.carregarEstado(); } // ex.: a sessão deixou de estar ligada
      }
    });
  }

  /** Consulta o registo até o teste chegar a um estado final ou ao tempo máximo. */
  private consultarTeste(id: number): void {
    timer(CONSULTA_TESTE_MS, CONSULTA_TESTE_MS).pipe(
      switchMap(() => this.wahaService.getTestes()),
      takeUntil(merge(this.pararTeste$, timer(MAX_TESTE_MS)))
    ).subscribe({
      next: (l) => {
        this.aplicaTestes(l);
        if (this.ultimoTeste?.id === id && FINAIS_TESTE.includes(this.ultimoTeste.estado)) { this.pararTeste$.next(); }
      },
      error: (err) => { this.erroTestes = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível atualizar os testes.'); }
    });
  }

  estadoTesteTexto(e: EstadoTeste): string { return ESTADO_TESTE_TEXTO[e] ?? e; }

  estadoTesteClasse(e: EstadoTeste): string {
    return e === 'ENTREGUE' || e === 'LIDO' ? 'badge-soft-success' : e === 'ENVIADO' ? 'badge-soft-info'
      : e === 'FALHOU' ? 'badge-soft-danger' : e === 'SEM_WHATSAPP' ? 'badge-soft-warning' : 'badge-soft-secondary';
  }

  /** Hora "HH:mm" de uma data "yyyy-MM-dd HH:mm". */
  hora(s: string | null): string { return (s ?? '').slice(11, 16); }

  // ===== Registo =====
  carregarTestes(): void {
    this.aCarregarTestes = true;
    this.erroTestes = '';
    this.wahaService.getTestes().subscribe({
      next: (l) => { this.aCarregarTestes = false; this.aplicaTestes(l); },
      error: (err) => {
        this.aCarregarTestes = false;
        this.erroTestes = mensagemErroLista(err, SEM_PERMISSAO, 'Não foi possível carregar os testes.');
      }
    });
  }

  private aplicaTestes(l: WahaTeste[] | null): void {
    this.testes = l ?? [];
    this.erroTestes = '';
    const id = this.ultimoTeste?.id;
    const novo = id != null ? this.testes.find(t => t.id === id) : undefined;
    if (novo) { this.ultimoTeste = novo; }
  }

  trackSessao(_i: number, s: WahaSessao): number { return s.id; }
  trackTeste(_i: number, t: WahaTeste): number { return t.id; }
}
