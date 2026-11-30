import { ToastrService } from 'ngx-toastr';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { LoginServiceService } from '../../../services/login-service.service';
import { EquipaService } from '../../../services/equipa.service';
import { ReenviarConviteComponent } from '../reenviar-convite/reenviar-convite.component';
import { copiarTexto, linkAtivacao, mensagemErro, normalizar } from '../convite-link';

// Uma linha de getAcessoStaffs (AcessoAtletaData com idStaff, perfil e temContaAtleta)
interface AcessoStaff {
  idStaff: number;
  estado: string;   // SEM_CONTA, PENDENTE, ATIVA, DESATIVADA, AGUARDA_PASSWORD
  idUtilizador: number | null;
  user: string | null;
  email: string | null;
  code: string | null;
  perfil: string | null;
  temContaAtleta: boolean | null;
}

interface LinhaStaff extends AcessoStaff {
  nome: string;
  pesquisa: string;
}

const PAGINA = 25;
const ESTADOS: { valor: string; texto: string; classe: string }[] = [
  { valor: 'SEM_CONTA', texto: 'Sem conta', classe: 'badge-soft-secondary' },
  { valor: 'PENDENTE', texto: 'Convite pendente', classe: 'badge-soft-info' },
  { valor: 'ATIVA', texto: 'Ativa', classe: 'badge-soft-success' },
  { valor: 'DESATIVADA', texto: 'Desativada', classe: 'badge-soft-danger' },
  { valor: 'AGUARDA_PASSWORD', texto: 'Aguarda password', classe: 'badge-soft-warning' }
];
const PERFIS: { [perfil: string]: string } = { TREINADOR: 'Treinador', STAFF: 'Staff', ADMIN: 'Administrador' };

// Administração > Staff: estado do acesso de cada elemento do staff ativo. O convite faz-se na ficha do staff
// (o perfil depende da função); aqui ficam o link, o reenvio e o cancelamento dos pendentes (espelho de admin-atletas).
@Component({
  selector: 'app-admin-staff',
  standalone: true,
  imports: [CommonModule, FormsModule, ReenviarConviteComponent],
  templateUrl: './admin-staff.component.html',
  styleUrls: ['../admin-seccao.css']
})
export class AdminStaffComponent implements OnInit {
  readonly estados = ESTADOS;

  linhas: LinhaStaff[] = [];
  filtradas: LinhaStaff[] = [];
  paginaLinhas: LinhaStaff[] = [];
  contEstado: { [estado: string]: number } = {};
  totalBase = 0;

  pesquisa = '';
  estado = '';
  pagina = 1;

  loading = true;
  erroCarregar = '';
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get sucesso(): string { return ''; }
  set sucesso(m: string) { if (m) { this.toastr.success(m); } }
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get erro(): string { return ''; }
  set erro(m: string) { if (m) { this.toastr.error(m); } }
  copiado: number | null = null;
  conviteReenvio: { user: string; email: string; nome: string } | null = null;

  constructor(private toastr: ToastrService, private loginService: LoginServiceService, private equipaService: EquipaService, private router: Router) { }

  ngOnInit(): void {
    const e = this.loginService.getEstadoAdministracao().staff;
    this.pesquisa = e.pesquisa;
    this.estado = e.estado;
    this.pagina = e.pagina;
    this.carregar();
  }

  carregar(): void {
    this.loading = true;
    this.erroCarregar = '';
    forkJoin([this.equipaService.getAllStaff(), this.loginService.getAcessoStaffs()]).subscribe({
      next: ([staff, acessos]) => {
        this.loading = false;
        if (!Array.isArray(staff) || !Array.isArray(acessos)) {
          this.erroCarregar = 'Não foi possível carregar o acesso do staff.';
          return;
        }
        // getAllStaff devolve ElementoSeleccao: o id do staff vem em id_Jogador e o nome em nome_Jogador
        const nomes = new Map<number, string>(staff.map((s: any) => [Number(s.id_Jogador), s.nome_Jogador ?? '']));
        this.linhas = (acessos as AcessoStaff[])
          .map(a => {
            const nome = nomes.get(a.idStaff) ?? '';
            return { ...a, nome, pesquisa: normalizar(nome) };
          })
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { sensitivity: 'base' }));
        this.aplicar(false);
      },
      error: (err) => {
        console.error('Erro ao carregar acesso do staff:', err);
        this.loading = false;
        this.erroCarregar = mensagemErro(err, 'Não foi possível carregar o acesso do staff.');
      }
    });
  }

  aplicar(voltarAoInicio = true): void {
    if (voltarAoInicio) { this.pagina = 1; }
    const termo = normalizar(this.pesquisa.trim());
    const base = termo ? this.linhas.filter(l => l.pesquisa.includes(termo)) : this.linhas;
    this.totalBase = base.length;
    this.contEstado = {};
    for (const l of base) { this.contEstado[l.estado] = (this.contEstado[l.estado] ?? 0) + 1; }
    this.filtradas = this.estado ? base.filter(l => l.estado === this.estado) : base;
    if (this.pagina > this.totalPaginas) { this.pagina = this.totalPaginas; }
    this.paginaLinhas = this.filtradas.slice((this.pagina - 1) * PAGINA, this.pagina * PAGINA);

    this.loginService.getEstadoAdministracao().staff = { pesquisa: this.pesquisa, estado: this.estado, pagina: this.pagina };
  }

  filtrarEstado(estado: string): void {
    this.estado = estado;
    this.aplicar();
  }

  irPagina(p: number): void {
    this.pagina = p;
    this.aplicar(false);
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.filtradas.length / PAGINA));
  }

  get primeiraLinha(): number {
    return this.filtradas.length === 0 ? 0 : (this.pagina - 1) * PAGINA + 1;
  }

  get ultimaLinha(): number {
    return Math.min(this.pagina * PAGINA, this.filtradas.length);
  }

  textoEstado(estado: string): string {
    return ESTADOS.find(e => e.valor === estado)?.texto ?? estado;
  }

  classeEstado(estado: string): string {
    return ESTADOS.find(e => e.valor === estado)?.classe ?? 'badge-soft-secondary';
  }

  textoPerfil(perfil: string | null): string {
    return perfil ? (PERFIS[perfil.toUpperCase()] ?? perfil) : '';
  }

  // ===== Navegação =====
  // O convite faz-se na ficha do staff (o perfil depende da função na equipa)
  convidar(linha: LinhaStaff): void {
    this.router.navigate(['/fichaStaff', linha.idStaff]);
  }

  gerir(linha: LinhaStaff): void {
    this.router.navigate(['/gestao-utilizador/' + linha.idUtilizador]);
  }

  // ===== Convites pendentes =====
  copiarLink(linha: LinhaStaff): void {
    if (!linha.code) { return; }
    const link = linkAtivacao(linha.code);
    copiarTexto(link).then(ok => {
      if (ok) {
        this.copiado = linha.idStaff;
        setTimeout(() => { if (this.copiado === linha.idStaff) { this.copiado = null; } }, 3000);
      } else {
        // alternativa quando a cópia não é possível: mostrar o link para copiar à mão
        window.prompt('Não foi possível copiar automaticamente. Copie o link de ativação:', link);
      }
    });
  }

  abrirReenvio(linha: LinhaStaff): void {
    this.conviteReenvio = { user: linha.user ?? '', email: linha.email ?? '', nome: linha.nome };
  }

  reenvioConcluido(mensagem: string): void {
    this.conviteReenvio = null;
    this.limparMensagens();
    this.sucesso = mensagem;
    this.carregar();
  }

  cancelarConvite(linha: LinhaStaff): void {
    if (!linha.user) { return; }
    if (!confirm(`Cancelar o convite de ${linha.user} (${linha.nome})?\n\nO link de ativação deixa de funcionar.`)) { return; }
    this.limparMensagens();
    this.loginService.cancelarConvite(linha.user).subscribe({
      next: () => {
        this.sucesso = `Convite de ${linha.user} cancelado.`;
        this.carregar();
      },
      error: (err) => {
        this.erro = mensagemErro(err, `Não foi possível cancelar o convite de ${linha.user}.`);
        this.carregar();
      }
    });
  }

  limparMensagens(): void {
    this.sucesso = '';
    this.erro = '';
  }
}
