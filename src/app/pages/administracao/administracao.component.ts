import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoginServiceService, EstadoAdministracao } from '../../services/login-service.service';
import { FuncionalidadeService, MICRO_CICLO } from '../../services/funcionalidade.service';
import { AdminUtilizadoresComponent } from './utilizadores/admin-utilizadores.component';
import { AdminAtletasComponent } from './atletas/admin-atletas.component';
import { AdminEpocaComponent } from './epoca/admin-epoca.component';
import { AdminFuncionalidadesComponent } from './funcionalidades/admin-funcionalidades.component';
import { AdminBalneariosComponent } from './balnearios/admin-balnearios.component';
import { AdminImportarComponent } from './importar/admin-importar.component';

// Contentor da Administração: cada separador é um componente independente, carregado só quando aberto.
// No futuro cada secção pode ser ligada/desligada por tenant com um *ngIf aqui.
@Component({
  selector: 'app-administracao',
  standalone: true,
  imports: [CommonModule, AdminUtilizadoresComponent, AdminAtletasComponent, AdminEpocaComponent, AdminFuncionalidadesComponent,
    AdminBalneariosComponent, AdminImportarComponent],
  templateUrl: './administracao.component.html',
  styleUrls: ['./administracao.component.css']
})
export class AdministracaoComponent implements OnInit {
  private readonly base: { id: EstadoAdministracao['seccao']; texto: string }[] = [
    { id: 'utilizadores', texto: 'Utilizadores' },
    { id: 'atletas', texto: 'Atletas' },
    { id: 'epoca', texto: 'Época e equipas' },
    { id: 'funcionalidades', texto: 'Funcionalidades' },
    { id: 'importar', texto: 'Importar' }
  ];
  private readonly comBalnearios = [...this.base, { id: 'balnearios' as const, texto: 'Balneários' }];

  constructor(private loginService: LoginServiceService, private funcionalidadeService: FuncionalidadeService) { }

  ngOnInit(): void {
    this.funcionalidadeService.garantir().subscribe();
  }

  // P1: o separador "Balneários" só existe com MICRO_CICLO ligado
  get seccoes(): { id: EstadoAdministracao['seccao']; texto: string }[] {
    return this.funcionalidadeService.ativa(MICRO_CICLO) ? this.comBalnearios : this.base;
  }

  get seccao(): EstadoAdministracao['seccao'] {
    const s = this.loginService.getEstadoAdministracao().seccao;
    return s === 'balnearios' && !this.funcionalidadeService.ativa(MICRO_CICLO) ? 'utilizadores' : s;
  }

  abrir(seccao: EstadoAdministracao['seccao']): void {
    this.loginService.getEstadoAdministracao().seccao = seccao;
  }
}
