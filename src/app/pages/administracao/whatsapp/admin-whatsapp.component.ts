import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { WhatsappService } from '../../../services/whatsapp.service';
import { LoginServiceService } from '../../../services/login-service.service';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { WahaService } from '../../../services/waha.service';
import { mensagemErroGravar, mensagemErroLista } from '../convite-link';
import { CanalWaha } from '../waha/wahaData';
import {
  CONTACTO_TEXTO, ESTADO_ENVIO_TEXTO, EstadoEnvio, WhatsappConfig, WhatsappEnvio
} from './whatsappData';

const SEM_PERMISSAO = 'Só o super-utilizador pode configurar o WhatsApp.';

// Envio por WhatsApp (Meta) quando um micro ciclo é publicado: estado, teste e registo. A lista de destinatários está
// no separador WhatsApp (WAHA) (AdminWhatsappDestinatariosComponent).
// Só o super-utilizador vê o separador; o backend recusa os outros (403).
@Component({
  selector: 'app-admin-whatsapp',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-whatsapp.component.html',
  styleUrls: ['../admin-seccao.css', './admin-whatsapp.component.css']
})
export class AdminWhatsappComponent implements OnInit {
  readonly contactoTexto = CONTACTO_TEXTO;

  config: WhatsappConfig | null = null;
  erroConfig = '';
  aMudar = false;
  /** Canal da publicação configurado na WAHA (T1); null enquanto não se sabe ou se o pedido falhar. */
  canalPublicacao: CanalWaha | null = null;

  numeroTeste = '';
  aEnviar = false;
  resultadoTeste: { ok: boolean; texto: string } | null = null;

  envios: WhatsappEnvio[] = [];
  aCarregarEnvios = true;
  erroEnvios = '';

  constructor(private whatsappService: WhatsappService, private wahaService: WahaService,
    private loginService: LoginServiceService, private confirmacao: ConfirmacaoService, private toastr: ToastrService) { }

  ngOnInit(): void {
    this.carregarConfig();
    this.carregarEnvios();
    // erro ignorado: o aviso só aparece quando a publicação não sai pela Meta
    this.wahaService.getNotificacoes().subscribe({
      next: (n) => { this.canalPublicacao = n?.tipos?.find(t => t.tipo === 'MICRO_CICLO_PUBLICADO')?.canal ?? null; },
      error: () => { this.canalPublicacao = null; }
    });
  }

  /** Os destinatários configuram-se no separador WhatsApp (WAHA). */
  abrirWaha(): void { this.loginService.getEstadoAdministracao().seccao = 'waha'; }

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
