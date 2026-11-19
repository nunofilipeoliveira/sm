import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { NotificacaoData } from '../pages/micro-ciclo/microCicloData';

/** Notificações na aplicação (NotificacaoWS, §4.3). Só staff com o Micro Ciclo ligado; sem WebSocket (R49). */
@Injectable({
  providedIn: 'root'
})
export class NotificacaoService {

  private readonly url = environment.apiUrl + '/sm/';
  private readonly headers = { 'Content-Type': 'application/json' };
  private naoLidasSubject = new BehaviorSubject<number>(0);

  /** Número de notificações por ler. */
  readonly naoLidas$ = this.naoLidasSubject.asObservable();

  constructor(private http: HttpClient) { }

  private put<T>(rota: string): Observable<T> {
    return this.http.put<T>(this.url + rota + environment.tenant_id, {}, { headers: this.headers });
  }

  /** Lê a contagem e atualiza naoLidas$. */
  atualizarContagem(): Observable<{ naoLidas: number }> {
    return this.put<{ naoLidas: number }>('getNotificacoesNaoLidas/').pipe(
      tap(r => this.naoLidasSubject.next(Number(r?.naoLidas) || 0))
    );
  }

  getNotificacoes(): Observable<NotificacaoData[]> {
    return this.put<NotificacaoData[]>('getNotificacoes/');
  }

  marcarNotificacaoLida(id: number): Observable<boolean> {
    return this.http.put<boolean>(`${this.url}marcarNotificacaoLida/${environment.tenant_id}/${id}`, {}, { headers: this.headers });
  }

  marcarNotificacoesLidas(): Observable<number> {
    return this.put<number>('marcarNotificacoesLidas/').pipe(tap(() => this.naoLidasSubject.next(0)));
  }

  /** Ajuste local depois de marcar uma como lida. */
  menosUma(): void { this.naoLidasSubject.next(Math.max(0, this.naoLidasSubject.value - 1)); }
}
