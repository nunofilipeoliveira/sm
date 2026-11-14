import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LoginServiceService } from '../../../services/login-service.service';
import { mensagemErro } from '../convite-link';

// Modal partilhado pelas secções Utilizadores e Atletas para reenviar o email de um convite pendente
@Component({
  selector: 'app-reenviar-convite',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './reenviar-convite.component.html'
})
export class ReenviarConviteComponent implements OnInit {
  @Input() convite!: { user: string; email: string; nome: string };
  @Output() fechar = new EventEmitter<void>();
  @Output() concluido = new EventEmitter<string>();

  email = '';
  aEnviar = false;
  erro = '';

  constructor(private loginService: LoginServiceService) { }

  ngOnInit(): void {
    this.email = this.convite?.email ?? '';
  }

  enviar(): void {
    if (this.aEnviar || !this.email.trim()) { return; }
    this.aEnviar = true;
    this.erro = '';
    this.loginService.reenviarConvite(this.convite.user, this.email.trim(), this.convite.nome ?? '').subscribe({
      next: (resposta) => {
        this.aEnviar = false;
        this.concluido.emit(typeof resposta === 'string' && resposta ? resposta : `Email de ativação enviado para ${this.email.trim()}.`);
      },
      error: (err) => {
        this.aEnviar = false;
        this.erro = mensagemErro(err, 'Não foi possível reenviar o email de ativação.');
      }
    });
  }
}
