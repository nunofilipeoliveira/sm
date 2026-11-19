import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FuncionalidadeAdminData, FuncionalidadeService } from '../../../services/funcionalidade.service';
import { LoginServiceService } from '../../../services/login-service.service';
import { ToastrService } from 'ngx-toastr';
import { ConfirmacaoService } from '../../../services/confirmacao.service';
import { mensagemErroGravar, mensagemErroLista } from '../convite-link';

// Funcionalidades do clube: uma linha por funcionalidade do catálogo, com interruptor (R57–R64).
// Só o ADMIN altera; o backend recusa os outros e outros tenants (403).
@Component({
  selector: 'app-admin-funcionalidades',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './admin-funcionalidades.component.html',
  styleUrls: ['../admin-seccao.css', './admin-funcionalidades.component.css']
})
export class AdminFuncionalidadesComponent implements OnInit {
  lista: FuncionalidadeAdminData[] = [];
  loading = true;
  erroLista = '';
  aGravar: string | null = null;
  readonly isAdmin: boolean;

  constructor(private funcionalidadeService: FuncionalidadeService, loginService: LoginServiceService,
    private confirmacao: ConfirmacaoService, private toastr: ToastrService) {
    this.isAdmin = (loginService.getLoginData()?.perfil || '').toUpperCase() === 'ADMIN';
  }

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.loading = true;
    this.erroLista = '';
    this.funcionalidadeService.getFuncionalidadesAdmin().subscribe({
      next: (data) => {
        this.lista = data ?? [];
        this.loading = false;
      },
      error: (err) => {
        console.error('Erro ao carregar funcionalidades:', err);
        this.erroLista = mensagemErroLista(err, 'Só o administrador do clube pode ver as funcionalidades.',
          'Não foi possível carregar as funcionalidades.');
        this.loading = false;
      }
    });
  }

  async mudar(f: FuncionalidadeAdminData, evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const ativo = input.checked;
    // v5 (R155): modal do tema em vez da confirmação nativa do browser; resultados em toast
    const ok = this.isAdmin && await this.confirmacao.confirmar(ativo
      ? { titulo: `Ligar ${f.nome}?`, texto: `Os treinadores e atletas passam a ver ${f.nome}.`, botaoConfirmar: `Ligar ${f.nome}` }
      : {
        titulo: `Desligar ${f.nome}?`,
        texto: 'Os dados ficam guardados e voltam a aparecer se ligar de novo.',
        detalhes: f.impactoDesligar ? [f.impactoDesligar] : [],
        botaoConfirmar: `Desligar ${f.nome}`, perigo: true
      });
    if (!ok) {
      input.checked = f.ativo; // repõe o interruptor
      return;
    }
    this.aGravar = f.codigo;
    this.funcionalidadeService.setFuncionalidade(f.codigo, ativo).subscribe({
      next: (item) => {
        this.aGravar = null;
        const estado = item?.ativo ?? ativo;
        this.funcionalidadeService.atualiza(f.codigo, estado);
        this.toastr.success(`${f.nome} ${estado ? 'ligado' : 'desligado'}.`);
        this.carregar();
      },
      error: (err) => {
        console.error('Erro ao gravar funcionalidade:', err);
        this.aGravar = null;
        input.checked = f.ativo;
        this.toastr.error(err?.status === 403
          ? 'Só o administrador do clube pode ligar ou desligar funcionalidades.'
          : mensagemErroGravar(err, `Não foi possível ${ativo ? 'ligar' : 'desligar'} ${f.nome}.`));
      }
    });
  }

  // "Ligado por X em dd/mm/aaaa"; sem registo no clube vale o valor por omissão
  alteracao(f: FuncionalidadeAdminData): string {
    const d = f.dataAlteracao != null ? new Date(f.dataAlteracao) : null;
    if (!d || isNaN(d.getTime())) { return 'Valor por omissão'; }
    const quem = f.alteradoPor ? ` por ${f.alteradoPor}` : '';
    return `${f.ativo ? 'Ligado' : 'Desligado'}${quem} em ${d.toLocaleDateString('pt-PT')}`;
  }
}
