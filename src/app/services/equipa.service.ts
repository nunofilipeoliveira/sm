import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { empty, Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { PermissaoService, VER_FICHAS } from './permissao.service';
import { EquipaData } from '../pages/equipa/equipaData';


@Injectable({
  providedIn: 'root'
})
export class EquipaService {


  URL = environment.apiUrl + "/sm/getEquipa/"
  URLGetEquipaLight = environment.apiUrl + "/sm/getEquipaLight/"
  URLGetJogador = environment.apiUrl + "/sm/getJogador/"
  URLGetStaff = environment.apiUrl + "/sm/getStaff/"
  URLGravarJogador = environment.apiUrl + "/sm/updateJogador/"
  URLGravarStaff = environment.apiUrl + "/sm/updateStaff/"
  URLJogadoresDisponiveis = environment.apiUrl + "/sm/getJogadoreDisponiveis/"
  URLgetFaltas = environment.apiUrl + "/sm/getFaltas/"
  URLgetCountPresencas = environment.apiUrl + "/sm/getCountPresencas/"
  URLremoveJogadorEquipa = environment.apiUrl + "/sm/equipa/removeJogadorEquipa/"
  URLremoveStaffEquipa = environment.apiUrl + "/sm/equipa/removeStaffEquipa/"
  URLAddJogadorEquipa = environment.apiUrl + "/sm/equipa/addJogadorEquipa/"
  URLAddStaffEquipa = environment.apiUrl + "/sm/equipa/addStaffEquipa/"
  URLGetAllJogadores = environment.apiUrl + "/sm/getAllJogadores/"
  URLGetAllStaff = environment.apiUrl + "/sm/getAllStaff/"
  URLGetAllStaffDisponivel = environment.apiUrl + "/sm/getAllStaffDisponivel/"
  URLAddStaff = environment.apiUrl + "/sm/addStaff/"
  URLAddJogador = environment.apiUrl + "/sm/addJogador/"
  URLGetEpocaAtual = environment.apiUrl + "/sm/getEpocaAtual/";
  URLGetEquipasPorEpoca = environment.apiUrl + "/sm/getAllEquipasEpocaAtual/";
  URLGetAllEpocas = environment.apiUrl + "/sm/getAllEpocas/";
  URLSetEpocaAtual = environment.apiUrl + "/sm/setEpocaAtual/";
  URLGetAllEscaloes = environment.apiUrl + "/sm/getEscaloes";
  URLcreateEscalaoEpoca = environment.apiUrl + "/sm/createEscalaoEpoca/";
  URLdeleteEscalaoEpoca = environment.apiUrl + "/sm/deleteEscalaoEpoca/";
  URLGetEscalaoByEquipa = environment.apiUrl + "/sm/getEscalaoByEquipa/";
  URLGetHistoricoByJogador = environment.apiUrl + "/sm/getHistoricobyJogador/";

  parmJson: string = ""
  errows: boolean = false;
  equipa!: EquipaData;
  body_json: string = "";

  constructor(private http: HttpClient, private permissaoService: PermissaoService) {
  }


  getEquipabyID(id: string | null) {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URL + id;
    console.log('EquipaService | utl:', this, urltmp);
    return this.http.put<any>(urltmp, { headers });
  }

  getEquipabyIDLight(id: string | null) {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetEquipaLight + id;
    console.log('EquipaService | utl:', this, urltmp);
    return this.http.put<any>(urltmp, { headers });
  }



  getJogadoresDisponiveis(id: number, allJogadores : String ) {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLJogadoresDisponiveis + id + '/' + allJogadores + '/' + environment.tenant_id;
    console.log('EquipaService | utl:', this, urltmp);
    return this.http.put<any>(urltmp, { headers });
  }


  getFaltasByJogador(id: number) {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLgetFaltas + id;
    console.log('EquipaService | utl:', this, urltmp);
    return this.http.put<any>(urltmp, { headers });
  }

  getCountPresencasByJogador(id: number) {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLgetCountPresencas + id;
    console.log('EquipaService | utl:', this, urltmp);
    return this.http.put<any>(urltmp, { headers });
  }


  updateJogador(idUtilizador: number | null, parmJogadorData: jogadorData) {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGravarJogador + idUtilizador;
    console.log('EquipaService | utl:', this, urltmp);

    this.body_json = '{'
      + '"id" :' + parmJogadorData.id + ','
      + '"nome" :\"' + parmJogadorData.nome + '\",'
      + '"nome_completo" :\"' + parmJogadorData.nome_completo + '\",'
      + '"data_nascimento" :' + parmJogadorData.data_nascimento + ','
      + '"email" :\"' + parmJogadorData.email + '\",'
      + '"telemovel" :\"' + parmJogadorData.telemovel + '\",'
      + '"pai_nome" :\"' + parmJogadorData.pai_nome + '\",'
      + '"pai_email" :\"' + parmJogadorData.pai_email + '\",'
      + '"pai_telemovel" :\"' + parmJogadorData.pai_telemovel + '\",'
      + '"mae_nome" :\"' + parmJogadorData.mae_nome + '\",'
      + '"mae_email" :\"' + parmJogadorData.mae_email + '\",'
      + '"mae_telemovel" :\"' + parmJogadorData.mae_telemovel + '\",'
      + '"morada" :\"' + parmJogadorData.morada + '\",'
      + '"cidade" :\"' + parmJogadorData.cidade + '\",'
      + '"codigo_postal" :\"' + parmJogadorData.codigo_postal + '\",'
      + '"observacoes" :\"' + parmJogadorData.observacoes + '\",'
      + '"numero" :\"' + parmJogadorData.numero + '\",'
      + '"licenca" :' + parmJogadorData.licenca + ','
      + '"nif" :' + parmJogadorData.nif + ','
      + '"cc" :\"' + parmJogadorData.cc + '\"'
      // guarda-redes só quando é conhecido: sem o campo o servidor mantém o valor gravado
      + (typeof parmJogadorData.guarda_redes === 'boolean' ? ',"guarda_redes" :' + parmJogadorData.guarda_redes : '')
      + '}'



    return this.http.put<any>(urltmp, this.body_json, { headers });
  }


  updateStaff(idUtilizador: number | null, parmStaffData: staffData) {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGravarStaff + idUtilizador;
    console.log('EquipaService | utl:', this, urltmp);

    this.body_json = '{'
      + '"id" :' + parmStaffData.id + ','
      + '"nome" :\"' + parmStaffData.nome + '\",'
      + '"nome_completo" :\"' + parmStaffData.nome_completo + '\",'
      + '"data_nascimento" :' + parmStaffData.data_nascimento + ','
      + '"email" :\"' + parmStaffData.email + '\",'
      + '"telemovel" :\"' + parmStaffData.telemovel + '\",'
      + '"morada" :\"' + parmStaffData.morada + '\",'
      + '"licenca" :\"' + (parmStaffData.licenca ?? '') + '\",'
      + '"codigo_postal" :\"' + parmStaffData.codigo_postal + '\"}'


    return this.http.put<any>(urltmp, this.body_json, { headers });
  }


  setEquipa(parmEquipa: EquipaData | null) {
    this.equipa = parmEquipa as EquipaData;
    console.log("equipaService - setEquipa", this.equipa);
  }

  getEquipa(): EquipaData {

     return this.equipa;
   }

   ensureEquipaLoaded(): Observable<any> {
     // Check if equipa is already loaded
     if (this.equipa && this.equipa.id > 0 && this.equipa.jogadores && this.equipa.jogadores.length > 0) {
       // Return an observable that immediately emits the current equipa
       return new Observable(subscriber => {
         subscriber.next(this.equipa);
         subscriber.complete();
       });
     } else {
       // Load equipa from localStorage or API
       const equipaId = localStorage.getItem("idequipa_escalao");
       if (equipaId) {
         // Sem "Ver fichas" o perfil não recebe as fichas completas (getEquipa é-lhe negado): usa a versão light.
         return this.permissaoService.garantir().pipe(
           switchMap(() => this.permissaoService.tem(VER_FICHAS) ? this.getEquipabyID(equipaId) : this.getEquipabyIDLight(equipaId)));
       } else {
         // Return an observable that emits null if no equipa ID is found
         return new Observable(subscriber => {
           subscriber.next(null);
           subscriber.complete();
         });
       }
     }
   }

  clear() {
    console.log("equipaService - Clear");
    this.equipa.id = 0;
    this.equipa.escalao = "";
    localStorage.removeItem("idequipa_escalao");
    this.setEquipa(empty() as unknown as EquipaData );
    return;
  }


  getJogadorbyId(parmJogadorid: number): jogadorData {

    const equipa = this.getEquipa() as EquipaData;
    for (let i = 0; i < equipa.jogadores.length; i++) {
      if (equipa.jogadores[i].id == parmJogadorid)
        return equipa.jogadores[i];
    }
    return equipa.jogadores[0];
  }

  loadJogadorbyId(parmJogadorid: number) {

    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetJogador + parmJogadorid;
    console.log('EquipaService | utl:', this, urltmp);
    return this.http.put<any>(urltmp, { headers });

  }

  loadStaffbyId(parmStaffId: number) {

    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetStaff + parmStaffId;
    console.log('EquipaService | utl:', this, urltmp);
    return this.http.put<any>(urltmp, { headers });

  }


 removeJogadorEquipa(jogador: jogadorData, equipaID:number): Observable<any> {
  const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLremoveJogadorEquipa + equipaID;
    console.log('EquipaService | utl:', urltmp);

    this.body_json = JSON.stringify(jogador);

    return this.http.put<any>(urltmp, this.body_json, { headers });
}


  addJogadorEquipa(jogador: jogadorData, equipaID:number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLAddJogadorEquipa + equipaID;
    console.log('EquipaService | utl:', urltmp);

    this.body_json = JSON.stringify(jogador);

    return this.http.put<any>(urltmp, this.body_json, { headers });


  }


    addStaffEquipa(staff: staffData, equipaID:number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLAddStaffEquipa + equipaID;
    console.log('EquipaService | utl:', urltmp);

    this.body_json = JSON.stringify(staff);

    return this.http.put<any>(urltmp, this.body_json, { headers });


  }


   removeStaffEquipa(staff: staffData, equipaID:number): Observable<any> {
  const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLremoveStaffEquipa + equipaID;
    console.log('EquipaService | utl:', urltmp);

    this.body_json = JSON.stringify(staff);

    return this.http.put<any>(urltmp, this.body_json, { headers });
}


   // Jogadores ativos do tenant: [{ id_Jogador, nome_Jogador, escalao }]
   getAllJogadores(): Observable<any> {
  const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetAllJogadores + environment.tenant_id;
    console.log('EquipaService | utl:', urltmp);
    this.body_json = "{}";
    return this.http.put<any>(urltmp, this.body_json, { headers });
}

   getAllStaff(): Observable<any> {
  const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetAllStaff + environment.tenant_id;
    console.log('EquipaService | utl:', urltmp);
    this.body_json = "{}"; // Assuming no additional parameters are needed
    return this.http.put<any>(urltmp, this.body_json, { headers });
}

   getAllStaffDisponivel(parm: number): Observable<any> {
  const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetAllStaffDisponivel + environment.tenant_id+ '/' + parm;
    console.log('EquipaService | utl:', urltmp);
    this.body_json = "{}"; // Assuming no additional parameters are needed
    return this.http.put<any>(urltmp, this.body_json, { headers });
}

   addStaff(staff: staffData, idUtilizador: number): Observable<any> {
  const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLAddStaff + environment.tenant_id + '/' + idUtilizador;
    console.log('EquipaService | utl:', urltmp);

    this.body_json = JSON.stringify(staff);

    return this.http.put<any>(urltmp, this.body_json, { headers });
}

addJogador(jogador: jogadorData, idUtilizador: number): Observable<any> {
  const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLAddJogador + environment.tenant_id + '/' + idUtilizador;
    console.log('EquipaService | utl:', urltmp);

    this.body_json = JSON.stringify(jogador);
    return this.http.put<any>(urltmp, this.body_json, { headers });
  }

  getEpocaAtual(): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetEpocaAtual + environment.tenant_id;
    return this.http.put<any>(urltmp, this.body_json, { headers });
  }

    getAllEpocas(): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetAllEpocas + environment.tenant_id;
    return this.http.put<any>(urltmp, this.body_json, { headers });
  }


  setEpocaAtual(epocaId: number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLSetEpocaAtual + epocaId + '/'  + environment.tenant_id;
    console.log('EquipaService | setEpocaAtual | url:', urltmp);
    // O corpo da requisição pode variar dependendo do seu backend.
    // Pode ser um PUT com um corpo vazio, ou um POST com o ID no corpo.
    return this.http.put<any>(urltmp, {}, { headers });
  }

  getEquipasPorEpoca(): Observable<any> {
      const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetEquipasPorEpoca + environment.tenant_id;
    return this.http.put<any>(urltmp, this.body_json, { headers });
  }

  /** Grava a ordem das equipas da época atual (ids pela nova ordem); usada na lista e no login. */
  ordenarEquipas(ids: number[]): Observable<boolean> {
    return this.http.put<boolean>(environment.apiUrl + '/sm/ordenarEquipas/' + environment.tenant_id, ids);
  }

  getAllEscaloes(): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetAllEscaloes
    return this.http.put<any>(urltmp, this.body_json, { headers });
  }

    createEscalaoEpoca(epocadata: escalao_epoca): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLcreateEscalaoEpoca  + environment.tenant_id;
    this.body_json = JSON.stringify(epocadata);
    console.log('EquipaService | createEscalaoEpoca | url:', urltmp);
    // O corpo da requisição pode variar dependendo do seu backend.
    // Pode ser um PUT com um corpo vazio, ou um POST com o ID no corpo.
    return this.http.put<any>(urltmp, this.body_json, { headers });
  }

    deleteEscalaoEpoca(epocadata: escalao_epoca): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLdeleteEscalaoEpoca  + environment.tenant_id;
    this.body_json = JSON.stringify(epocadata);
    console.log('EquipaService | createEscalaoEpoca | url:', urltmp);
    // O corpo da requisição pode variar dependendo do seu backend.
    // Pode ser um PUT com um corpo vazio, ou um POST com o ID no corpo.
    return this.http.put<any>(urltmp, this.body_json, { headers });
  }

  getEscalaoByEquipa(idEquipa: number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetEscalaoByEquipa  + idEquipa;
    console.log('EquipaService | getEscalaoByEquipa | url:', urltmp);
    return this.http.put<any>(urltmp, this.body_json, { headers });
  }

  getHistoricoByJogador(idJogador: number): Observable<any> {
    const headers = { 'Content-Type': 'application/json' };
    const urltmp = this.URLGetHistoricoByJogador + idJogador + '/' + environment.tenant_id;
    console.log('EquipaService | getHistoricoByJogador | url:', urltmp);
    return this.http.put<any>(urltmp, { headers });
  }

}
