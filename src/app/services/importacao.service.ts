import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { PedidoImportacao, ResultadoImportacao } from '../pages/administracao/importar/importacaoData';

/**
 * Importação de jogadores/staff por CSV: um método por endpoint de ImportacaoWS. Todos PUT, com o tenant na rota.
 * Só ADMIN (403 nos outros casos): o frontend só esconde, o backend decide.
 * Sem console.log de pedidos nem respostas: levam dados pessoais (R4).
 */
@Injectable({
  providedIn: 'root'
})
export class ImportacaoService {

  private readonly url = environment.apiUrl + '/sm/';
  private readonly headers = { 'Content-Type': 'application/json' };

  constructor(private http: HttpClient) { }

  private get t(): string { return String(environment.tenant_id); }

  /** Pré-visualização: valida e identifica cada linha, não grava nada. */
  validar(p: PedidoImportacao): Observable<ResultadoImportacao> {
    return this.http.put<ResultadoImportacao>(this.url + `validarImportacao/${this.t}`, p, { headers: this.headers });
  }

  /** Grava as linhas CRIAR/ATUALIZAR (cada linha na sua transação; repete validação e identificação). */
  gravar(p: PedidoImportacao): Observable<ResultadoImportacao> {
    return this.http.put<ResultadoImportacao>(this.url + `gravarImportacao/${this.t}`, p, { headers: this.headers });
  }
}
