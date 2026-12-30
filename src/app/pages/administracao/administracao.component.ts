import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoginServiceService, EstadoAdministracao } from '../../services/login-service.service';
import { FuncionalidadeService, MICRO_CICLO } from '../../services/funcionalidade.service';
import { AdminUtilizadoresComponent } from './utilizadores/admin-utilizadores.component';
import { AdminAtletasComponent } from './atletas/admin-atletas.component';
import { AdminStaffComponent } from './staff/admin-staff.component';
import { AdminEpocaComponent } from './epoca/admin-epoca.component';
import { AdminFuncionalidadesComponent } from './funcionalidades/admin-funcionalidades.component';
import { AdminBalneariosComponent } from './balnearios/admin-balnearios.component';
import { AdminImportarComponent } from './importar/admin-importar.component';
import { AdminPerfisComponent } from './perfis/admin-perfis.component';
import { AdminWhatsappComponent } from './whatsapp/admin-whatsapp.component';
import { AdminWahaComponent } from './waha/admin-waha.component';

// Contentor da Administração: cada separador é um componente independente, carregado só quando aberto.
// No futuro cada secção pode ser ligada/desligada por tenant com um *ngIf aqui.
@Component({
  selector: 'app-administracao',
  standalone: true,
  imports: [CommonModule, AdminUtilizadoresComponent, AdminAtletasComponent, AdminStaffComponent, AdminEpocaComponent, AdminFuncionalidadesComponent,
    AdminBalneariosComponent, AdminImportarComponent, AdminPerfisComponent, AdminWhatsappComponent, AdminWahaComponent],
  templateUrl: './administracao.component.html',
  styleUrls: ['./administracao.component.css']
})
export class AdministracaoComponent implements OnInit {
  private readonly base: { id: EstadoAdministracao['seccao']; texto: string }[] = [
    { id: 'utilizadores', texto: 'Utilizadores' },
    { id: 'atletas', texto: 'Atletas' },
    { id: 'staff', texto: 'Staff' },
    { id: 'epoca', texto: 'Época e equipas' },
    { id: 'funcionalidades', texto: 'Funcionalidades' },
    { id: 'perfis', texto: 'Perfis e permissões' },
    { id: 'importar', texto: 'Importar' },
    { id: 'whatsapp', texto: 'WhatsApp (Meta)' },
    { id: 'waha', texto: 'WhatsApp (WAHA)' }
  ];
  private readonly comBalnearios = [...this.base, { id: 'balnearios' as const, texto: 'Balneários' }];

  constructor(private loginService: LoginServiceService, private funcionalidadeService: FuncionalidadeService) { }

  ngOnInit(): void {
    this.funcionalidadeService.garantir().subscribe();
  }

  // P1: o separador "Balneários" só existe com MICRO_CICLO ligado
  get seccoes(): { id: EstadoAdministracao['seccao']; texto: string }[] {
    const lista = this.funcionalidadeService.ativa(MICRO_CICLO) ? this.comBalnearios : this.base;
    // "Importar" e os dois "WhatsApp" só para super-utilizadores (o backend também recusa)
    return this.loginService.isSuperUtilizador() ? lista : lista.filter(s => s.id !== 'importar' && s.id !== 'whatsapp' && s.id !== 'waha');
  }

  get seccao(): EstadoAdministracao['seccao'] {
    const s = this.loginService.getEstadoAdministracao().seccao;
    return this.seccoes.some(x => x.id === s) ? s : 'utilizadores';
  }

  abrir(seccao: EstadoAdministracao['seccao']): void {
    this.loginService.getEstadoAdministracao().seccao = seccao;
  }
}
