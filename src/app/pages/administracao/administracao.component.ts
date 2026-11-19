import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoginServiceService, EstadoAdministracao } from '../../services/login-service.service';
import { AdminUtilizadoresComponent } from './utilizadores/admin-utilizadores.component';
import { AdminAtletasComponent } from './atletas/admin-atletas.component';
import { AdminEpocaComponent } from './epoca/admin-epoca.component';
import { AdminFuncionalidadesComponent } from './funcionalidades/admin-funcionalidades.component';

// Contentor da Administração: cada separador é um componente independente, carregado só quando aberto.
// No futuro cada secção pode ser ligada/desligada por tenant com um *ngIf aqui.
@Component({
  selector: 'app-administracao',
  standalone: true,
  imports: [CommonModule, AdminUtilizadoresComponent, AdminAtletasComponent, AdminEpocaComponent, AdminFuncionalidadesComponent],
  templateUrl: './administracao.component.html',
  styleUrls: ['./administracao.component.css']
})
export class AdministracaoComponent {
  readonly seccoes: { id: EstadoAdministracao['seccao']; texto: string }[] = [
    { id: 'utilizadores', texto: 'Utilizadores' },
    { id: 'atletas', texto: 'Atletas' },
    { id: 'epoca', texto: 'Época e equipas' },
    { id: 'funcionalidades', texto: 'Funcionalidades' }
  ];

  constructor(private loginService: LoginServiceService) { }

  get seccao(): EstadoAdministracao['seccao'] {
    return this.loginService.getEstadoAdministracao().seccao;
  }

  abrir(seccao: EstadoAdministracao['seccao']): void {
    this.loginService.getEstadoAdministracao().seccao = seccao;
  }
}
