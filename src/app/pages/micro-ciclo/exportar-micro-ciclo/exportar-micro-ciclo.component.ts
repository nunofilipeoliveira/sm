import { Component, ElementRef, Input, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbDropdown, NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { ToastrService } from 'ngx-toastr';
import { MicroCicloPdfService, OpcoesPdf } from '../../../services/micro-ciclo-pdf.service';
import { emTelemovel } from '../../../services/desenhador';

export type FormatoExportar = 'pdf' | 'png';
export interface AmbitoExportar { id: string; texto: string; }

/**
 * O botão "Exportar" do micro-ciclo, igual para todos os perfis e no mesmo sítio (o fim da barra da semana, à direita).
 * Não gera nada: quem o usa dá as opções (o seu modelo, modeloPdf ou modeloPdfAtleta) e o MicroCicloPdfService desenha
 * e decide entre partilhar (telemóvel) e descarregar (computador).
 */
@Component({
  selector: 'app-exportar-micro-ciclo',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbDropdownModule],
  templateUrl: './exportar-micro-ciclo.component.html',
  styleUrls: ['./exportar-micro-ciclo.component.scss']
})
export class ExportarMicroCicloComponent {
  /** As opções do que se exporta, já com o modelo do perfil. */
  @Input({ required: true }) opcoes!: (formato: FormatoExportar, ambito: string | null, incluirBalnearios: boolean) => OpcoesPdf;
  /** Só o atleta ("A minha semana" / "Semana do clube"); vazio = sem escolha de âmbito. */
  @Input() ambitos: AmbitoExportar[] = [];
  /** Balneários (P20): null = sem a opção; senão o valor inicial da caixa "Incluir balneários". */
  @Input() incluirBalnearios: boolean | null = null;
  /** Âmbitos em que a opção "Incluir balneários" não se aplica (a "Semana do clube" do atleta, P15). */
  @Input() ambitosSemBalnearios: string[] = [];
  incluir = false;
  @ViewChild('botao') botao?: ElementRef<HTMLButtonElement>;

  formato: FormatoExportar = 'pdf';
  ambito: string | null = null;
  aGerar = false;
  erro = '';
  telemovel = emTelemovel();

  constructor(private pdfService: MicroCicloPdfService, private toastr: ToastrService) { }

  get rotulo(): string { return this.telemovel ? 'Partilhar' : 'Descarregar'; }

  aoAbrir(aberto: boolean): void {
    if (!aberto) { return; }
    this.telemovel = emTelemovel(); // um tablet pode ter ganho um rato entretanto
    this.erro = '';
    if (this.ambito === null || !this.ambitos.some(a => a.id === this.ambito)) { this.ambito = this.ambitos[0]?.id ?? null; }
    this.incluir = this.incluirBalnearios === true;
  }

  get mostraBalnearios(): boolean {
    return this.incluirBalnearios !== null && !(this.ambito !== null && this.ambitosSemBalnearios.includes(this.ambito));
  }

  async exportar(dd: NgbDropdown): Promise<void> {
    if (this.aGerar) { return; }
    const formato = this.formato;
    this.aGerar = true;
    this.erro = '';
    try {
      const r = await this.pdfService.exportar(this.opcoes(formato, this.ambito, this.mostraBalnearios && this.incluir));
      dd.close();
      this.botao?.nativeElement.focus();
      if (r?.porDia) { this.toastr.info(`A semana é grande: foi exportada uma imagem por dia (${r.ficheiros}).`); }
    } catch (e) {
      console.error('ExportarMicroCiclo | exportar | erro', e);
      this.erro = formato === 'png' ? 'Não foi possível gerar a imagem.' : 'Não foi possível gerar o PDF.';
    } finally {
      this.aGerar = false;
    }
  }
}
