import { ToastrService } from 'ngx-toastr';
import { Component, OnInit } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, from, of } from 'rxjs';
import { catchError, map, mergeMap, toArray } from 'rxjs/operators';
import { LoginServiceService } from '../../../services/login-service.service';
import { UtilizadorData } from '../../gestaoutilizador/UtilizadorData';
import { UtilizadorParaAtivarData } from '../../gestaoutilizador/UtilizadorParaAtivarData';
import { ReenviarConviteComponent } from '../reenviar-convite/reenviar-convite.component';
import { copiarTexto, linkAtivacao, mensagemErro, normalizar } from '../convite-link';

type EstadoLinha = 'ATIVO' | 'INATIVO' | 'AGUARDA_PASSWORD' | 'AGUARDA_ATIVACAO';

interface LinhaUtilizador {
  chave: string;              // user em minúsculas
  id: number | null;          // null = só convite pendente (sem conta)
  nome: string;
  user: string;
  email: string;
  perfil: string;             // em maiúsculas ('' se vier vazio)
  estado: EstadoLinha;
  code: string | null;        // código do convite pendente, se houver
  emailConvite: string;
  idJogador: number | null;
  ultimoAcesso: number | null;
  pesquisa: string;           // nome + user + email normalizados
}

const PAGINA = 25;
const ESTADOS: { valor: EstadoLinha; texto: string; classe: string }[] = [
  { valor: 'ATIVO', texto: 'Ativo', classe: 'badge-soft-success' },
  { valor: 'INATIVO', texto: 'Inativo', classe: 'badge-soft-danger' },
  { valor: 'AGUARDA_PASSWORD', texto: 'Aguarda password', classe: 'badge-soft-warning' },
  { valor: 'AGUARDA_ATIVACAO', texto: 'Aguarda ativação', classe: 'badge-soft-info' }
];
const PERFIS: { valor: string; texto: string }[] = [
  { valor: 'ADMIN', texto: 'Administrador' },
  { valor: 'TREINADOR', texto: 'Treinador' },
  { valor: 'UTILIZADOR', texto: 'Utilizador' },
  { valor: 'STAFF', texto: 'Staff' },
  { valor: 'ATLETA', texto: 'Atleta' }
];

@Component({
  selector: 'app-admin-utilizadores',
  standalone: true,
  imports: [CommonModule, FormsModule, ReenviarConviteComponent],
  providers: [DatePipe],
  templateUrl: './admin-utilizadores.component.html',
  styleUrls: ['../admin-seccao.css']
})
export class AdminUtilizadoresComponent implements OnInit {
  readonly estados = ESTADOS;
  readonly perfis = PERFIS;

  linhas: LinhaUtilizador[] = [];
  filtradas: LinhaUtilizador[] = [];
  paginaLinhas: LinhaUtilizador[] = [];
  contPerfil: { [perfil: string]: number } = {};
  contEstado: { [estado: string]: number } = {};
  totalPerfil = 0;
  totalEstado = 0;

  pesquisa = '';
  perfil = '';
  estado = '';
  ordem = 'nome';
  pagina = 1;

  loading = true;
  erroCarregar = '';
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get sucesso(): string { return ''; }
  set sucesso(m: string) { if (m) { this.toastr.success(m); } }
  // Notificação como em Administração › Perfis e permissões (toastr); não fica no ecrã
  get erro(): string { return ''; }
  set erro(m: string) { if (m) { this.toastr.error(m); } }
  copiado: string | null = null;
  emLote = false;
  selecionados = new Set<number>();
  conviteReenvio: { user: string; email: string; nome: string } | null = null;
  private idProprio = 0;

  constructor(private toastr: ToastrService, private loginService: LoginServiceService, private router: Router, private datePipe: DatePipe) { }

  ngOnInit(): void {
    const e = this.loginService.getEstadoAdministracao().utilizadores;
    this.pesquisa = e.pesquisa;
    this.perfil = e.perfil;
    this.estado = e.estado;
    this.ordem = e.ordem;
    this.pagina = e.pagina;
    this.idProprio = Number(this.loginService.getLoginData()?.id) || 0;
    this.carregar();
  }

  carregar(): void {
    this.loading = true;
    this.erroCarregar = '';
    forkJoin([this.loginService.getAllUser(), this.loginService.getAllUserWait()]).subscribe({
      next: ([contas, pendentes]) => {
        this.loading = false;
        if (!Array.isArray(contas) || !Array.isArray(pendentes)) {
          this.erroCarregar = 'Não foi possível carregar a lista de utilizadores.';
          return;
        }
        this.linhas = this.juntar(contas, pendentes);
        this.selecionados.clear();
        this.aplicar(false);
      },
      error: (err) => {
        console.error('Erro ao carregar lista de utilizadores:', err);
        this.loading = false;
        this.erroCarregar = mensagemErro(err, 'Não foi possível carregar a lista de utilizadores.');
      }
    });
  }

  // Uma linha por user: a conta fica com o code do pendente; pendentes repetidos (vários resetPWD) contam uma vez
  private juntar(contas: UtilizadorData[], pendentes: UtilizadorParaAtivarData[]): LinhaUtilizador[] {
    const porUser = new Map<string, LinhaUtilizador>();
    for (const c of contas) {
      const linha = this.novaLinha(c.user, c.nome, c.email, c.perfil);
      linha.id = c.id;
      linha.estado = c.estado === '1' ? 'ATIVO' : c.estado === '2' ? 'AGUARDA_PASSWORD' : 'INATIVO';
      linha.idJogador = c.idJogador ?? null;
      linha.ultimoAcesso = c.ultimoAcesso ?? null;
      porUser.set(linha.chave, linha);
    }
    for (const p of pendentes) {
      const chave = (p.user ?? '').toLowerCase();
      const existente = porUser.get(chave);
      if (existente) {
        if (!existente.code) { existente.code = p.code; existente.emailConvite = p.email ?? ''; }
        continue;
      }
      const linha = this.novaLinha(p.user, p.nome, p.email, p.perfil);
      linha.code = p.code;
      porUser.set(chave, linha);
    }
    return Array.from(porUser.values());
  }

  private novaLinha(user: string, nome: string, email: string, perfil: string): LinhaUtilizador {
    return {
      chave: (user ?? '').toLowerCase(), id: null, nome: nome ?? '', user: user ?? '', email: email ?? '',
      perfil: (perfil ?? '').toUpperCase(), estado: 'AGUARDA_ATIVACAO', code: null, emailConvite: email ?? '',
      idJogador: null, ultimoAcesso: null, pesquisa: normalizar(`${nome} ${user} ${email}`)
    };
  }

  // Recalcula filtros, contadores, ordenação e página; guarda o estado no serviço
  aplicar(voltarAoInicio = true): void {
    if (voltarAoInicio) { this.pagina = 1; }
    const termo = normalizar(this.pesquisa.trim());
    const base = termo ? this.linhas.filter(l => l.pesquisa.includes(termo)) : this.linhas;

    const porEstado = this.estado ? base.filter(l => l.estado === this.estado) : base;
    const porPerfil = this.perfil ? base.filter(l => l.perfil === this.perfil) : base;
    this.contPerfil = this.contar(porEstado, l => l.perfil);
    this.totalPerfil = porEstado.length;
    this.contEstado = this.contar(porPerfil, l => l.estado);
    this.totalEstado = porPerfil.length;

    this.filtradas = porPerfil.filter(l => !this.estado || l.estado === this.estado).sort((a, b) => this.comparar(a, b));
    const paginas = this.totalPaginas;
    if (this.pagina > paginas) { this.pagina = paginas; }
    this.paginaLinhas = this.filtradas.slice((this.pagina - 1) * PAGINA, this.pagina * PAGINA);

    const estado = this.loginService.getEstadoAdministracao();
    estado.utilizadores = { pesquisa: this.pesquisa, perfil: this.perfil, estado: this.estado, ordem: this.ordem, pagina: this.pagina };
  }

  private contar(lista: LinhaUtilizador[], chave: (l: LinhaUtilizador) => string): { [k: string]: number } {
    const r: { [k: string]: number } = {};
    for (const l of lista) { const k = chave(l); r[k] = (r[k] ?? 0) + 1; }
    return r;
  }

  private comparar(a: LinhaUtilizador, b: LinhaUtilizador): number {
    const porNome = this.compararTexto(a.nome, b.nome) || this.compararTexto(a.user, b.user);
    switch (this.ordem) {
      case 'user':
        return this.compararTexto(a.user, b.user);
      case 'estado':
        return (ESTADOS.findIndex(e => e.valor === a.estado) - ESTADOS.findIndex(e => e.valor === b.estado)) || porNome;
      case 'ultimoAcesso':
        // mais recente primeiro; sem acesso no fim
        if (a.ultimoAcesso === b.ultimoAcesso) { return porNome; }
        if (a.ultimoAcesso == null) { return 1; }
        if (b.ultimoAcesso == null) { return -1; }
        return b.ultimoAcesso - a.ultimoAcesso;
      default:
        return porNome;
    }
  }

  // nulos/vazios no fim
  private compararTexto(a: string, b: string): number {
    if (!a && !b) { return 0; }
    if (!a) { return 1; }
    if (!b) { return -1; }
    return a.localeCompare(b, 'pt', { sensitivity: 'base' });
  }

  ordenar(ordem: string): void {
    this.ordem = ordem;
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

  textoPerfil(perfil: string): string {
    if (!perfil) { return '—'; }
    return PERFIS.find(p => p.valor === perfil)?.texto ?? perfil;
  }

  // ===== Navegação =====
  novoUtilizador(): void {
    this.router.navigate(['/gestao-utilizador/0']);
  }

  gerir(linha: LinhaUtilizador): void {
    this.router.navigate(['/gestao-utilizador/' + linha.id]);
  }

  ficha(linha: LinhaUtilizador): void {
    this.router.navigate(['/fichaJogador', linha.idJogador]);
  }

  // ===== Convites =====
  copiarLink(linha: LinhaUtilizador): void {
    if (!linha.code) { return; }
    const link = linkAtivacao(linha.code);
    copiarTexto(link).then(ok => {
      if (ok) {
        this.copiado = linha.chave;
        setTimeout(() => { if (this.copiado === linha.chave) { this.copiado = null; } }, 3000);
      } else {
        // alternativa quando a cópia não é possível: mostrar o link para copiar à mão
        window.prompt('Não foi possível copiar automaticamente. Copie o link de ativação:', link);
      }
    });
  }

  abrirReenvio(linha: LinhaUtilizador): void {
    this.conviteReenvio = { user: linha.user, email: linha.emailConvite || linha.email, nome: linha.nome };
  }

  reenvioConcluido(mensagem: string): void {
    this.conviteReenvio = null;
    this.limparMensagens();
    this.sucesso = mensagem;
    this.carregar();
  }

  cancelarConvite(linha: LinhaUtilizador): void {
    if (!confirm(`Cancelar o convite de ${linha.user}?\n\nO link de ativação deixa de funcionar.`)) { return; }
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

  // ===== Lote =====
  podeSelecionar(linha: LinhaUtilizador): boolean {
    return linha.id !== null && linha.id !== this.idProprio && (linha.estado === 'ATIVO' || linha.estado === 'INATIVO');
  }

  alternarSelecao(linha: LinhaUtilizador): void {
    if (this.selecionados.has(linha.id!)) { this.selecionados.delete(linha.id!); } else { this.selecionados.add(linha.id!); }
  }

  get paginaSelecionavel(): LinhaUtilizador[] {
    return this.paginaLinhas.filter(l => this.podeSelecionar(l));
  }

  get paginaToda(): boolean {
    const s = this.paginaSelecionavel;
    return s.length > 0 && s.every(l => this.selecionados.has(l.id!));
  }

  alternarPagina(): void {
    const todas = this.paginaToda;
    for (const l of this.paginaSelecionavel) {
      if (todas) { this.selecionados.delete(l.id!); } else { this.selecionados.add(l.id!); }
    }
  }

  alterarEmLote(ativar: boolean): void {
    const alvo = this.linhas.filter(l => l.id !== null && this.selecionados.has(l.id) && l.estado === (ativar ? 'INATIVO' : 'ATIVO'));
    const acao = ativar ? 'Ativar' : 'Desativar';
    this.limparMensagens();
    if (alvo.length === 0) {
      this.erro = ativar ? 'Nenhuma das contas selecionadas está inativa.' : 'Nenhuma das contas selecionadas está ativa.';
      return;
    }
    if (!confirm(`${acao} ${alvo.length} conta(s)?`)) { return; }
    this.emLote = true;
    from(alvo).pipe(
      mergeMap(l => (ativar ? this.loginService.enableUser(l.id!) : this.loginService.disableUser(l.id!)).pipe(
        map(r => r !== false),
        catchError(() => of(false))
      ), 4),
      toArray()
    ).subscribe(resultados => {
      this.emLote = false;
      const ok = resultados.filter(r => r).length;
      const falhas = resultados.length - ok;
      if (falhas > 0) {
        this.erro = `${ok} conta(s) alterada(s), ${falhas} falharam.`;
      } else {
        this.sucesso = `${ok} conta(s) ${ativar ? 'ativada(s)' : 'desativada(s)'}.`;
      }
      this.carregar();
    });
  }

  // ===== Exportação =====
  exportarCsv(): void {
    const cab = ['Nome', 'User', 'Email', 'Perfil', 'Estado', 'Último acesso'];
    const linhas = this.filtradas.map(l => [
      l.nome, l.user, l.email, this.textoPerfil(l.perfil), this.textoEstado(l.estado),
      l.ultimoAcesso ? this.datePipe.transform(l.ultimoAcesso, 'dd/MM/yyyy HH:mm') ?? '' : ''
    ]);
    const csv = [cab, ...linhas].map(c => c.map(v => this.celulaCsv(v)).join(';')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'utilizadores.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Aspas para ; e quebras de linha; prefixo ' para evitar fórmulas ao abrir no Excel
  private celulaCsv(valor: string): string {
    let v = valor ?? '';
    if (/^[=+\-@\t\r]/.test(v)) { v = "'" + v; }
    return '"' + v.replace(/"/g, '""') + '"';
  }

  limparMensagens(): void {
    this.sucesso = '';
    this.erro = '';
  }
}
