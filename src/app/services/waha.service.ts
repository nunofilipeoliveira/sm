import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  AcaoWaha, PedidoWahaTipo, WahaConfig, WahaEnvio, WahaEstado, WahaNotificacoes, WahaSessao, WahaTeste, WahaTipo
} from '../pages/administracao/waha/wahaData';

/**
 * WhatsApp pela WAHA: um método por endpoint de WahaWS. Todos PUT, com o tenant na rota.
 * Só o super-utilizador (403 nos outros casos): o frontend só esconde, o backend decide.
 * Sem console.log de pedidos nem respostas: levam números, QR e códigos de emparelhamento.
 */
@Injectable({
  providedIn: 'root'
})
export class WahaService {

  private readonly url = environment.apiUrl + '/sm/';
  private readonly headers = { 'Content-Type': 'application/json' };

  constructor(private http: HttpClient) { }

  private get t(): string { return String(environment.tenant_id); }

  /** Estado do servidor WAHA e sessões ativas do clube. */
  getEstado(): Observable<WahaEstado> {
    return this.http.put<WahaEstado>(this.url + `getWahaEstado/${this.t}`, {}, { headers: this.headers });
  }

  /** Cria e inicia a sessão. 400 se o número for inválido ou já tiver sessão. */
  addSessao(numero: string): Observable<WahaSessao> {
    return this.http.put<WahaSessao>(this.url + `addWahaSessao/${this.t}`, { numero }, { headers: this.headers });
  }

  /** Estado real e, em SCAN_QR_CODE, o QR. */
  getEmparelhamento(idSessao: number): Observable<WahaSessao> {
    return this.http.put<WahaSessao>(this.url + `getWahaEmparelhamento/${this.t}/${idSessao}`, {}, { headers: this.headers });
  }

  /** Código de emparelhamento pelo número. 409 se a WAHA não suportar. */
  pedirCodigo(idSessao: number): Observable<WahaSessao> {
    return this.http.put<WahaSessao>(this.url + `pedirWahaCodigo/${this.t}/${idSessao}`, {}, { headers: this.headers });
  }

  acao(idSessao: number, acao: AcaoWaha): Observable<WahaSessao> {
    return this.http.put<WahaSessao>(this.url + `acaoWahaSessao/${this.t}/${idSessao}/${acao}`, {}, { headers: this.headers });
  }

  enviarTeste(idSessao: number, numero: string, texto: string): Observable<WahaTeste> {
    return this.http.put<WahaTeste>(this.url + `enviarWahaTeste/${this.t}`, { idSessao, numero, texto }, { headers: this.headers });
  }

  /** Últimos 50 testes do clube, mais recentes primeiro. */
  getTestes(): Observable<WahaTeste[]> {
    return this.http.put<WahaTeste[]>(this.url + `getWahaTestes/${this.t}`, {}, { headers: this.headers });
  }

  // ===== Notificações (T1–T5) =====
  /** Configuração por tipo, silêncio e reenvio, e avisos (sem destinatários, staff sem número). */
  getNotificacoes(): Observable<WahaNotificacoes> {
    return this.http.put<WahaNotificacoes>(this.url + `getWahaNotificacoes/${this.t}`, {}, { headers: this.headers });
  }

  setTipo(pedido: PedidoWahaTipo): Observable<WahaTipo> {
    return this.http.put<WahaTipo>(this.url + `setWahaTipo/${this.t}`, pedido, { headers: this.headers });
  }

  setConfig(config: WahaConfig): Observable<WahaConfig> {
    return this.http.put<WahaConfig>(this.url + `setWahaConfig/${this.t}`, config, { headers: this.headers });
  }

  /** Últimos 200 envios; tipo = um dos 12 ou TODOS. */
  getEnvios(tipo: string): Observable<WahaEnvio[]> {
    return this.http.put<WahaEnvio[]>(this.url + `getWahaEnvios/${this.t}/${encodeURIComponent(tipo)}`, {}, { headers: this.headers });
  }

  /** Reenvia uma linha ({ idEnvio }) ou as não enviadas de um evento ({ idEvento }). */
  reenviar(pedido: { idEnvio: number } | { idEvento: number }): Observable<{ reenviados: number }> {
    return this.http.put<{ reenviados: number }>(this.url + `reenviarWahaEnvios/${this.t}`, pedido, { headers: this.headers });
  }
}
