import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LoginServiceService } from '../services/login-service.service';
import { ActivatedRoute } from '@angular/router';
import { environment } from '../../environments/environment';
import { ClubConfigService } from '../services/club-config.service';

type EstadoAtivacao = 'a-validar' | 'formulario' | 'link-invalido' | 'erro-servico' | 'sucesso';

@Component({
  selector: 'novo-user',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './novo-user.component.html',
  styleUrl: './novo-user.component.css'
})
export class NovoUserComponent implements OnInit {

  public password1: string = '';
  public password2: string = '';
  public mostrarPassword1: boolean = false;
  public mostrarPassword2: boolean = false;
  public submetido: boolean = false;
  public spinner: boolean = false;
  public erroAtivar: boolean = false;
  public estado: EstadoAtivacao = 'a-validar';
  public novouser: novouserData = {
    user: "",
    estado: "",
    code: "",
    idsescalao: "",
    nome: ""
  }
  public baseUrl: string = this.getBaseUrl() + "/" + environment.root;
  private parmCode: string = '';

  // Indicador de força: só uma recomendação, o backend aceita qualquer password não vazia
  public readonly nomesForca = ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Forte'];

  constructor(private loginService: LoginServiceService, private activatedRoute: ActivatedRoute,
    public clubConfigService: ClubConfigService) { }

  ngOnInit() {
    // O código não é registado na consola (dá acesso à conta)
    this.parmCode = this.activatedRoute.snapshot.queryParamMap.get('code') || '';
    this.validarCodigo();
  }

  validarCodigo() {
    if (!this.parmCode) {
      this.mudarEstado('link-invalido');
      return;
    }
    this.mudarEstado('a-validar');
    this.loginService.validateCode(this.parmCode).subscribe({
      next: data => {
        if (data != null) {
          this.novouser = data;
          this.mudarEstado('formulario');
        } else {
          this.mudarEstado('link-invalido');
        }
      },
      error: () => this.mudarEstado('erro-servico')
    });
  }

  // Método para obter o endereço base da aplicação (protocolo + host + porta)
  private getBaseUrl(): string {
    const url = new URL(window.location.href);
    return `${url.protocol}//${url.host}`;
  }

  get erroPassword1(): string {
    return this.submetido && this.password1.length == 0 ? 'Escreva uma password.' : '';
  }

  get erroPassword2(): string {
    if (!this.submetido) return '';
    if (this.password2.length == 0) return 'Repita a password para confirmar.';
    return this.password1 != this.password2 ? 'As passwords não coincidem. Escreva a mesma nos dois campos.' : '';
  }

  get forca(): number {
    const p = this.password1;
    if (!p) return 0;
    let pontos = 0;
    if (p.length >= 8) pontos++;
    if (p.length >= 12) pontos++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) pontos++;
    if (/\d/.test(p)) pontos++;
    if (/[^A-Za-z0-9]/.test(p)) pontos++;
    return p.length < 6 ? 1 : Math.max(1, Math.min(4, pontos));
  }

  valida() {
    this.submetido = true;
    this.erroAtivar = false;

    if (this.erroPassword1) {
      this.focar('ativ-password');
      return;
    }
    if (this.erroPassword2) {
      this.focar('ativ-password2');
      return;
    }

    this.spinner = true;
    this.loginService.createUser(this.novouser.code, this.password1).subscribe({
      next: data => {
        this.spinner = false;
        // O servidor responde true/false (false: código inválido ou já usado)
        if (data === true) {
          this.mudarEstado('sucesso');
        } else {
          this.mudarEstado('link-invalido');
        }
        this.password1 = '';
        this.password2 = '';
      },
      error: () => {
        this.spinner = false;
        this.erroAtivar = true;
      }
    });
  }

  private mudarEstado(estado: EstadoAtivacao) {
    this.estado = estado;
    if (estado != 'a-validar') {
      this.focar('ativ-titulo');
    }
  }

  // Espera que o *ngIf desenhe o elemento antes de lhe dar foco
  private focar(id: string) {
    setTimeout(() => document.getElementById(id)?.focus());
  }

}
