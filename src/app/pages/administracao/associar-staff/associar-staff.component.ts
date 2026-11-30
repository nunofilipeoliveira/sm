import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LoginServiceService } from '../../../services/login-service.service';
import { mensagemErro, normalizar } from '../convite-link';

// Linha da escolha: uma conta (a partir da ficha) ou uma ficha de staff (a partir da conta)
interface Opcao {
  id: number;
  nome: string;
  detalhe: string;
  email: string;
  sugerida: boolean;
  bloqueada: string; // motivo para não se poder escolher ('' = pode)
}

const PERFIS: { [p: string]: string } = {
  ADMIN: 'Administrador', TREINADOR: 'Treinador', UTILIZADOR: 'Utilizador', STAFF: 'Staff', ATLETA: 'Atleta'
};

export function textoPerfilConta(perfil: string | null | undefined): string {
  const p = (perfil ?? '').toUpperCase();
  return PERFIS[p] ?? perfil ?? '';
}

/**
 * Associar uma conta existente a uma ficha de staff (só ADMIN). Com idStaff escolhe-se a conta;
 * com idUtilizador escolhe-se a ficha. Mostra o que vai mudar (pré-visualização do servidor) antes de gravar.
 */
@Component({
  selector: 'app-associar-staff',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './associar-staff.component.html',
  styleUrls: ['./associar-staff.component.css']
})
export class AssociarStaffComponent implements OnInit {
  @Input() idStaff: number | null = null;
  @Input() idUtilizador: number | null = null;
  /** nome e email da ficha ou da conta de partida, para as sugestões */
  @Input() nome = '';
  @Input() email = '';
  /** perfil da conta de partida (só com idUtilizador): ADMIN pode escolher fichas sem equipa (Q6) */
  @Input() perfilConta = '';
  @Output() concluido = new EventEmitter<string>();
  @Output() fechar = new EventEmitter<void>();

  readonly textoPerfil = textoPerfilConta;
  opcoes: Opcao[] = [];
  pesquisa = '';
  carregando = true;
  erro = '';
  preview: any = null;
  aGravar = false;

  constructor(private loginService: LoginServiceService) { }

  get escolheConta(): boolean { return this.idStaff != null; }

  ngOnInit(): void {
    const pedido = this.escolheConta ? this.loginService.getAllUser() : this.loginService.getFichasStaffAssociaveis();
    pedido.subscribe({
      next: (data: any[]) => {
        this.opcoes = (data ?? []).map(d => this.escolheConta ? this.daConta(d) : this.daFicha(d))
          .filter((o): o is Opcao => o !== null)
          .sort((a, b) => Number(b.sugerida) - Number(a.sugerida) || a.nome.localeCompare(b.nome));
        this.carregando = false;
      },
      error: (err) => {
        this.erro = mensagemErro(err, 'Não foi possível carregar a lista.');
        this.carregando = false;
      }
    });
  }

  private sugerida(nome: string, email: string): boolean {
    const mail = (s: string) => normalizar(s).replace(/\s/g, '');
    return (!!email && mail(email) === mail(this.email)) || (!!nome && normalizar(nome).trim() === normalizar(this.nome).trim());
  }

  private daConta(c: any): Opcao | null {
    if (c.id == null || c.idStaff != null || c.idJogador != null || (c.perfil ?? '').toUpperCase() === 'ATLETA') { return null; }
    const estado = c.estado === '1' ? 'Ativo' : c.estado === '2' ? 'Aguarda password' : 'Inativo';
    return {
      id: c.id, nome: c.nome ?? '', email: c.email ?? '',
      detalhe: `${c.user} · ${textoPerfilConta(c.perfil)} · ${estado}`,
      sugerida: this.sugerida(c.nome, c.email), bloqueada: ''
    };
  }

  private daFicha(f: any): Opcao {
    const admin = this.perfilConta.toUpperCase() === 'ADMIN';
    const fica = f.perfilDepois ? `Fica como ${textoPerfilConta(f.perfilDepois)}` : 'Sem equipa na época atual';
    return {
      id: f.idStaff, nome: f.nomeStaff ?? '', email: f.emailStaff ?? '',
      detalhe: [f.funcoes, admin ? 'Continua Administrador' : fica].filter(Boolean).join(' · '),
      sugerida: this.sugerida(f.nomeStaff, f.emailStaff),
      bloqueada: !f.perfilDepois && !admin ? 'Sem equipa na época atual' : ''
    };
  }

  get filtradas(): Opcao[] {
    const termo = normalizar(this.pesquisa).trim();
    if (!termo) { return this.opcoes; }
    return this.opcoes.filter(o => normalizar(`${o.nome} ${o.detalhe} ${o.email}`).includes(termo));
  }

  private ids(o: Opcao): [number, number] {
    return this.escolheConta ? [this.idStaff!, o.id] : [o.id, this.idUtilizador!];
  }

  escolher(o: Opcao): void {
    this.erro = '';
    const [idStaff, idUtilizador] = this.ids(o);
    this.loginService.previewAssociarContaStaff(idStaff, idUtilizador).subscribe({
      next: (p) => {
        if (!p) { this.erro = 'Não foi possível validar a associação.'; return; }
        this.preview = p;
      },
      error: (err) => this.erro = mensagemErro(err, 'Não é possível associar.')
    });
  }

  get equipasMudam(): boolean {
    return JSON.stringify(this.preview?.equipasAntes ?? []) !== JSON.stringify(this.preview?.equipasDepois ?? []);
  }

  confirmar(): void {
    this.erro = '';
    this.aGravar = true;
    this.loginService.associarContaStaff(this.preview.idStaff, this.preview.idUtilizador).subscribe({
      next: (r) => {
        this.aGravar = false;
        if (!r) { this.erro = 'Não foi possível associar.'; return; }
        this.concluido.emit(`Conta associada à ficha de ${r.nomeStaff}. Perfil: ${textoPerfilConta(r.perfilDepois)}.`);
      },
      error: (err) => {
        this.aGravar = false;
        this.erro = mensagemErro(err, 'Não foi possível associar.');
      }
    });
  }
}

// Texto do confirm() de desassociar (ficha e conta)
export function desassociarTexto(user: string | null | undefined): string {
  return `Desassociar a conta ${user ?? ''} da ficha de staff?\n\nA conta deixa de seguir o plantel. Staff passa a Utilizador; `
    + 'Treinador e Administrador mantêm o perfil; as equipas ficam como estão.';
}
