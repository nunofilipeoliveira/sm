import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  PedidoTelemovel, TipoDestinatario, WhatsappConfig, WhatsappDestinatario, WhatsappEnvio, WhatsappFicha
} from '../pages/administracao/whatsapp/whatsappData';

/**
 * Notificações por WhatsApp: um método por endpoint de WhatsappWS. Todos PUT, com o tenant na rota.
 * Só o super-utilizador (403 nos outros casos): o frontend só esconde, o backend decide.
 * Sem console.log de pedidos nem respostas: levam nomes e números.
 */
@Injectable({
  providedIn: 'root'
})
export class WhatsappService {

  private readonly url = environment.apiUrl + '/sm/';
  private readonly headers = { 'Content-Type': 'application/json' };

  constructor(private http: HttpClient) { }

  private get t(): string { return String(environment.tenant_id); }

  getConfig(): Observable<WhatsappConfig> {
    return this.http.put<WhatsappConfig>(this.url + `getWhatsappConfig/${this.t}`, {}, { headers: this.headers });
  }

  setAtivo(ativo: boolean): Observable<WhatsappConfig> {
    return this.http.put<WhatsappConfig>(this.url + `setWhatsappAtivo/${this.t}`, { ativo }, { headers: this.headers });
  }

  getDestinatarios(): Observable<WhatsappDestinatario[]> {
    return this.http.put<WhatsappDestinatario[]>(this.url + `getWhatsappDestinatarios/${this.t}`, {}, { headers: this.headers });
  }

  /** Devolve a lista toda. 409 se já estiver na lista. */
  /** Contactos só para JOGADOR e EQUIPA (sem eles o servidor grava só Atleta). */
  addDestinatario(tipo: TipoDestinatario, idReferencia: number,
    contactos?: { contactoAtleta: boolean; contactoPai: boolean; contactoMae: boolean }): Observable<WhatsappDestinatario[]> {
    return this.http.put<WhatsappDestinatario[]>(this.url + `addWhatsappDestinatario/${this.t}`, { tipo, idReferencia, ...(contactos ?? {}) },
      { headers: this.headers });
  }

  /** Devolve a lista toda (idempotente). */
  removeDestinatario(id: number): Observable<WhatsappDestinatario[]> {
    return this.http.put<WhatsappDestinatario[]>(this.url + `removeWhatsappDestinatario/${this.t}/${id}`, {}, { headers: this.headers });
  }

  /** Devolve o registo da tentativa (o estado diz se a Meta aceitou). 400 se o número for inválido. */
  enviarTeste(numero: string): Observable<WhatsappEnvio> {
    return this.http.put<WhatsappEnvio>(this.url + `enviarWhatsappTeste/${this.t}`, { numero }, { headers: this.headers });
  }

  /** Últimos 200 envios do clube, mais recentes primeiro. */
  getEnvios(): Observable<WhatsappEnvio[]> {
    return this.http.put<WhatsappEnvio[]>(this.url + `getWhatsappEnvios/${this.t}`, {}, { headers: this.headers });
  }

  /** Opções Atleta/Pai/Mãe de uma entrada JOGADOR/EQUIPA (pelo menos uma). Devolve a lista toda. */
  setContactos(idDestinatario: number, contactoAtleta: boolean, contactoPai: boolean, contactoMae: boolean): Observable<WhatsappDestinatario[]> {
    return this.http.put<WhatsappDestinatario[]>(this.url + `setWhatsappContactos/${this.t}/${idDestinatario}`,
      { contactoAtleta, contactoPai, contactoMae }, { headers: this.headers });
  }

  /** Membros ativos de uma entrada EQUIPA (jogadores e depois staff), com os números completos. */
  getMembrosEquipa(idDestinatario: number): Observable<WhatsappFicha[]> {
    return this.http.put<WhatsappFicha[]>(this.url + `getWhatsappMembrosEquipa/${this.t}/${idDestinatario}`, {}, { headers: this.headers });
  }

  /** Escolha própria Atleta/Pai/Mãe de um atleta numa entrada EQUIPA (pelo menos uma). Devolve os membros da equipa. */
  setContactosMembro(idDestinatario: number, idJogador: number, contactoAtleta: boolean, contactoPai: boolean,
    contactoMae: boolean): Observable<WhatsappFicha[]> {
    return this.http.put<WhatsappFicha[]>(this.url + `setWhatsappContactosMembro/${this.t}/${idDestinatario}/${idJogador}`,
      { contactoAtleta, contactoPai, contactoMae }, { headers: this.headers });
  }

  /** Apaga a escolha própria do atleta: volta a seguir a equipa (idempotente). Devolve os membros da equipa. */
  seguirEquipa(idDestinatario: number, idJogador: number): Observable<WhatsappFicha[]> {
    return this.http.put<WhatsappFicha[]>(this.url + `removeWhatsappContactosMembro/${this.t}/${idDestinatario}/${idJogador}`, {},
      { headers: this.headers });
  }

  /** Grava os números enviados (ausente = não mexe, '' = apaga). Devolve a ficha relida. */
  setTelemovel(pedido: PedidoTelemovel): Observable<WhatsappFicha> {
    return this.http.put<WhatsappFicha>(this.url + `setWhatsappTelemovel/${this.t}`, pedido, { headers: this.headers });
  }
}
