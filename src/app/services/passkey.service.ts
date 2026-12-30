import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, from, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap, tap } from 'rxjs/operators';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../environments/environment';
import { LoginServiceService } from './login-service.service';
import { PasskeyData } from '../pages/meus-aparelhos/passkeyData';
import { OfertaPasskeyComponent } from '../pages/passkey-oferta/oferta-passkey.component';

/** Resposta de entradaPasskeyDesafio / registoPasskeyDesafio: opcoes é o JSON da Yubico (campos binários em base64url). */
interface Desafio {
  idDesafio: string;
  opcoes: { publicKey: any };
}

/**
 * Entrada com impressão digital (passkeys, WebAuthn). Endpoints em PasskeyWS.
 *
 * Usa a API nativa do browser (navigator.credentials). Só mostra ou esconde no ecrã: quem decide é o backend.
 * Indicações locais (não secretas, fora do clear() do logout): o id interno da passkey deste aparelho e
 * a escolha "Não voltar a perguntar neste aparelho", por tenant e conta.
 */
@Injectable({
  providedIn: 'root'
})
export class PasskeyService {

  private readonly url = environment.apiUrl + '/sm/';
  private readonly headers = { 'Content-Type': 'application/json' };
  private disponivel$?: Observable<boolean>;

  constructor(private http: HttpClient, private modal: NgbModal, private loginws: LoginServiceService) { }

  private put<T>(rota: string, corpo: any = {}): Observable<T> {
    return this.http.put<T>(this.url + rota, corpo, { headers: this.headers });
  }

  /**
   * Telemóvel ou tablet (Android, iPhone, iPad). Decisão do dono: a entrada com impressão digital só se oferece aí;
   * nos computadores o Windows Hello / Touch ID pediria PIN e as contas ficariam presas a PCs partilhados.
   * Só esconde no ecrã. iPadOS apresenta-se como Mac, daí o maxTouchPoints.
   */
  ehTelemovel(): boolean {
    const uaData = (navigator as any).userAgentData;
    if (uaData?.mobile === true) { return true; } // false nos tablets Android: segue para o User-Agent
    const ua = navigator.userAgent;
    const movel = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return movel && window.matchMedia('(pointer: coarse)').matches;
  }

  /** Telemóvel, browser e aparelho com autenticador de plataforma, e o servidor configurado. Nunca dá erro (erro = false). */
  disponivel(): Observable<boolean> {
    if (!this.disponivel$) {
      const pkc: any = (window as any).PublicKeyCredential;
      const suportado = this.ehTelemovel() && !!pkc && window.isSecureContext && !!navigator.credentials
        && typeof pkc.isUserVerifyingPlatformAuthenticatorAvailable === 'function';
      this.disponivel$ = !suportado ? of(false) : from(pkc.isUserVerifyingPlatformAuthenticatorAvailable() as Promise<boolean>).pipe(
        switchMap(ok => !ok ? of(false) : this.put<{ disponivel: boolean }>('entradaPasskeyDisponivel/' + environment.tenant_id).pipe(
          map(r => r?.disponivel === true))),
        catchError(() => of(false)),
        shareReplay(1)
      );
    }
    return this.disponivel$;
  }

  /** Entrada sem utilizador (passkey detetável). Devolve o mesmo loginData de /sm/login, ou null se recusada.
   *  Os erros do browser (ex.: NotAllowedError ao cancelar) e os HTTP vão para quem chama. */
  entrar(): Observable<loginData | null> {
    return this.put<Desafio>('entradaPasskeyDesafio/' + environment.tenant_id).pipe(
      switchMap(d => {
        const pk = d.opcoes.publicKey;
        const publicKey: PublicKeyCredentialRequestOptions = {
          ...pk,
          challenge: b64urlParaBuffer(pk.challenge),
          allowCredentials: pk.allowCredentials?.map((c: any) => ({ ...c, id: b64urlParaBuffer(c.id) }))
        };
        return from(navigator.credentials.get({ publicKey })).pipe(map(c => ({ d, c: c as PublicKeyCredential | null })));
      }),
      switchMap(({ d, c }) => {
        if (!c) { return of(null); }
        const r = c.response as AuthenticatorAssertionResponse;
        return this.put<loginData | null>('entradaPasskeyVerificar/' + environment.tenant_id, {
          idDesafio: d.idDesafio,
          credencial: {
            id: c.id, rawId: bufferParaB64url(c.rawId), type: c.type,
            response: {
              clientDataJSON: bufferParaB64url(r.clientDataJSON),
              authenticatorData: bufferParaB64url(r.authenticatorData),
              signature: bufferParaB64url(r.signature),
              userHandle: r.userHandle ? bufferParaB64url(r.userHandle) : null
            },
            clientExtensionResults: {}
          }
        });
      })
    );
  }

  /** Ativa a entrada com impressão digital neste aparelho, para a conta da sessão. Grava a indicação local. */
  ativar(): Observable<PasskeyData> {
    const idConta = this.idConta();
    return this.put<Desafio>('registoPasskeyDesafio/' + environment.tenant_id).pipe(
      switchMap(d => {
        const pk = d.opcoes.publicKey;
        const publicKey: PublicKeyCredentialCreationOptions = {
          ...pk,
          challenge: b64urlParaBuffer(pk.challenge),
          user: { ...pk.user, id: b64urlParaBuffer(pk.user.id) },
          excludeCredentials: (pk.excludeCredentials ?? []).map((c: any) => ({ ...c, id: b64urlParaBuffer(c.id) }))
        };
        return from(navigator.credentials.create({ publicKey })).pipe(map(c => ({ d, c: c as PublicKeyCredential | null })));
      }),
      switchMap(({ d, c }) => {
        if (!c) { throw new DOMException('', 'NotAllowedError'); }
        const r = c.response as AuthenticatorAttestationResponse;
        return this.put<PasskeyData>('registoPasskeyVerificar/' + environment.tenant_id, {
          idDesafio: d.idDesafio,
          credencial: {
            id: c.id, rawId: bufferParaB64url(c.rawId), type: c.type,
            response: {
              clientDataJSON: bufferParaB64url(r.clientDataJSON),
              attestationObject: bufferParaB64url(r.attestationObject),
              transports: typeof r.getTransports === 'function' ? r.getTransports() : undefined
            },
            clientExtensionResults: {}
          }
        });
      }),
      tap(p => { if (p?.id) { localStorage.setItem(this.chave(idConta), String(p.id)); } })
    );
  }

  /** Mensagem para uma falha de ativação (browser ou servidor). */
  mensagemErroAtivar(err: any): string {
    if (err?.name === 'InvalidStateError') { return 'Este aparelho já está ativado.'; }
    // Erros do próprio aparelho/browser (antes de chegar ao servidor)
    if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') {
      return 'A ativação foi cancelada ou o tempo terminou. Tente de novo. Se o pedido de impressão digital não apareceu, '
        + 'confirme que o telemóvel tem bloqueio de ecrã (PIN, padrão ou impressão digital) configurado.';
    }
    if (err?.name === 'ConstraintError') {
      return 'Este aparelho não tem bloqueio de ecrã nem impressão digital configurados. Configure-os nas definições do telemóvel e tente de novo.';
    }
    if (err?.name === 'NotSupportedError' || err?.name === 'TypeError') {
      return 'Este browser não permite ativar. Abra a aplicação no Chrome (Android) ou no Safari (iPhone), e não dentro de outra aplicação.';
    }
    if (err?.name === 'SecurityError') {
      return 'Este endereço não permite ativar. Abra a aplicação pelo endereço habitual do clube.';
    }
    if (err instanceof HttpErrorResponse && (err.status === 400 || err.status === 409) && err.error?.message) {
      return err.error.message;
    }
    return 'Não foi possível ativar. Pode continuar a entrar com a palavra-passe.';
  }

  getMinhas(): Observable<PasskeyData[]> {
    return this.put<PasskeyData[]>('getMinhasPasskeys/' + environment.tenant_id);
  }

  removerMinha(idPasskey: number): Observable<PasskeyData[]> {
    const idConta = this.idConta();
    return this.put<PasskeyData[]>(`removeMinhaPasskey/${environment.tenant_id}/${idPasskey}`).pipe(
      tap(() => { if (this.idLocal() === idPasskey) { localStorage.removeItem(this.chave(idConta)); } })
    );
  }

  // Gestão pelo ADMIN do clube (ver e remover; não cria)
  getDoUtilizador(idUser: number): Observable<PasskeyData[]> {
    return this.put<PasskeyData[]>(`getPasskeysUtilizador/${idUser}/${environment.tenant_id}`);
  }

  removerDoUtilizador(idUser: number, idPasskey: number): Observable<PasskeyData[]> {
    return this.put<PasskeyData[]>(`removePasskeyUtilizador/${idUser}/${idPasskey}/${environment.tenant_id}`);
  }

  removerTodasDoUtilizador(idUser: number): Observable<PasskeyData[]> {
    return this.put<PasskeyData[]>(`removeTodasPasskeysUtilizador/${idUser}/${environment.tenant_id}`);
  }

  /** Id interno da passkey deste aparelho para a conta da sessão (indicação local), ou null. */
  idLocal(): number | null {
    const v = localStorage.getItem(this.chave(this.idConta()));
    return v ? Number(v) : null;
  }

  naoPerguntar(idUtilizador: number): void {
    localStorage.setItem(this.chaveNaoPerguntar(idUtilizador), '1');
  }

  /** Depois do login com palavra-passe: oferece a ativação, se possível e se este aparelho ainda não respondeu. */
  oferecer(idUtilizador: number): void {
    if (!idUtilizador || localStorage.getItem(this.chave(idUtilizador)) || localStorage.getItem(this.chaveNaoPerguntar(idUtilizador))) {
      return;
    }
    this.disponivel().subscribe(ok => {
      if (!ok) { return; }
      const ref = this.modal.open(OfertaPasskeyComponent, { ariaLabelledBy: 'oferta-passkey-titulo', centered: true });
      ref.componentInstance.idUtilizador = idUtilizador;
    });
  }

  private idConta(): number {
    return this.loginws.getLoginData()?.id ?? 0;
  }

  private chave(idUtilizador: number): string {
    return `sm_passkey_${environment.tenant_id}_${idUtilizador}`;
  }

  private chaveNaoPerguntar(idUtilizador: number): string {
    return `sm_passkey_nao_perguntar_${environment.tenant_id}_${idUtilizador}`;
  }
}

function b64urlParaBuffer(s: string): ArrayBuffer {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
  return bytes.buffer;
}

function bufferParaB64url(b: ArrayBuffer): string {
  const bytes = new Uint8Array(b);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) { bin += String.fromCharCode(bytes[i]); }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
