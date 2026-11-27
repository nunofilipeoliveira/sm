import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  BalnearioData, CalculoBalneariosData, ConfigBalneariosData, PedidoBalneariosData, SemanaMicroCicloData
} from '../pages/micro-ciclo/microCicloData';

/**
 * Balneários: um método por endpoint de BalnearioWS. Todos PUT, com o tenant na rota.
 * Todas exigem ADMIN e MICRO_CICLO (403 nos outros casos): o frontend só esconde, o backend decide.
 */
@Injectable({
  providedIn: 'root'
})
export class BalnearioService {

  private readonly url = environment.apiUrl + '/sm/';
  private readonly headers = { 'Content-Type': 'application/json' };

  constructor(private http: HttpClient) { }

  private put<T>(rota: string, corpo: any = {}): Observable<T> {
    return this.http.put<T>(this.url + rota, corpo, { headers: this.headers });
  }

  private get t(): string { return String(environment.tenant_id); }

  getConfig(): Observable<ConfigBalneariosData> {
    return this.put(`getConfigBalnearios/${this.t}`);
  }

  /** id 0 cria (no fim da ordem); senão altera nome, libertação e ativo. `uso` ausente = não mexe na regra de uso. */
  gravarBalneario(b: Pick<BalnearioData, 'id' | 'nome' | 'libertacao' | 'ativo' | 'uso' | 'usoEscaloes' | 'usoAdversarios'>)
    : Observable<ConfigBalneariosData> {
    return this.put(`gravarBalneario/${this.t}`, b);
  }

  apagarBalneario(idBalneario: number): Observable<ConfigBalneariosData> {
    return this.put(`apagarBalneario/${this.t}/${idBalneario}`);
  }

  /** Substitui tempos, ordem (null = não mexer), preferências e prioridade. Não toca em atribuições. */
  gravarRegras(c: ConfigBalneariosData): Observable<ConfigBalneariosData> {
    return this.put(`gravarRegrasBalnearios/${this.t}`, c);
  }

  /** Atribuição manual de um evento (compare-and-set com os `…Antes`); devolve a semana do evento. */
  gravarBalnearios(pedido: PedidoBalneariosData): Observable<SemanaMicroCicloData> {
    return this.put(`gravarBalnearios/${this.t}`, pedido);
  }

  /** Pré-visualização: não grava nada. */
  calcular(idMicroCiclo: number): Observable<CalculoBalneariosData> {
    return this.put(`calcularBalnearios/${this.t}/${idMicroCiclo}`);
  }

  /** Grava o cálculo visto (409 se a semana mudou desde então). */
  gravarCalculo(idMicroCiclo: number, assinatura: string): Observable<SemanaMicroCicloData> {
    return this.put(`gravarCalculoBalnearios/${this.t}/${idMicroCiclo}`, { assinatura });
  }
}
