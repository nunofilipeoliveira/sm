import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { ToastrService } from 'ngx-toastr';
import { PasskeyService } from '../../services/passkey.service';

/** Oferta "Ativar entrada com impressão digital neste aparelho", aberta pelo PasskeyService.oferecer depois do login. */
@Component({
  selector: 'app-oferta-passkey',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './oferta-passkey.component.html',
  styleUrls: ['./oferta-passkey.component.css']
})
export class OfertaPasskeyComponent {
  @Input() idUtilizador = 0;
  aAtivar = false;
  erro = '';

  constructor(public modal: NgbActiveModal, private passkeyService: PasskeyService, private toastr: ToastrService) { }

  ativar(): void {
    this.aAtivar = true;
    this.erro = '';
    this.passkeyService.ativar().subscribe({
      next: () => {
        this.aAtivar = false;
        this.toastr.success('Entrada com impressão digital ativada neste aparelho.');
        this.modal.close(true);
      },
      error: err => {
        this.aAtivar = false;
        this.erro = this.passkeyService.mensagemErroAtivar(err);
      }
    });
  }

  naoPerguntar(): void {
    this.passkeyService.naoPerguntar(this.idUtilizador);
    this.modal.dismiss();
  }
}
