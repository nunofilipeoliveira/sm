import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  AcaoAusencia, AcaoEstadoTreino, CategoriaAusencia, FisicoData, GrupoEventoData, IndisponibilidadeData, JogoSemanaData, PedidoIndisponibilidadeData, PresencaTreinoData, ResultadoAprovacaoLoteData,
  PedidoPublicar, PorConfirmarAtletaData, ResultadoConfirmarTodosData, ResultadoCopiaData, SemanaAtletasData, SemanaClubeAtletaData, SemanaMicroCicloData, TreinoAtletaData,
  TreinoData, TreinoDetalheData, TreinosEquipaDiaData
} from '../pages/micro-ciclo/microCicloData';
import { ProximoTreino } from '../pages/dashboard/dashboardData';

/**
 * Micro Ciclo: um método por endpoint de MicroCicloWS (§4.2 do desenho). Todos PUT, com o tenant na rota.
 * O backend recusa tudo (403) com a funcionalidade desligada; o frontend só chama com ela ligada.
 */
@Injectable({
  providedIn: 'root'
})
export class MicroCicloService {

  private readonly url = environment.apiUrl + '/sm/';
  private readonly headers = { 'Content-Type': 'application/json' };

  constructor(private http: HttpClient) { }

  private put<T>(rota: string, corpo: any = {}): Observable<T> {
    return this.http.put<T>(this.url + rota, corpo, { headers: this.headers });
  }

  private get t(): string { return String(environment.tenant_id); }

  /** Semana do dia indicado (yyyymmdd; o backend calcula a segunda-feira). */
  getMicroCiclo(data: number): Observable<SemanaMicroCicloData> {
    return this.put(`getMicroCiclo/${this.t}/${data}`);
  }

  createMicroCiclo(dataInicio: number, copiarDe: number | null): Observable<SemanaMicroCicloData> {
    return this.put(`createMicroCiclo/${this.t}`, { dataInicio, copiarDe });
  }

  /** v9 (Z1): Rascunho → Em aprovação (os treinos passam a Pendente e os treinadores são avisados). */
  submeterMicroCiclo(idMicroCiclo: number): Observable<SemanaMicroCicloData> {
    return this.put(`submeterMicroCiclo/${this.t}/${idMicroCiclo}`);
  }

  /** v9 (Z1, Z2): Em aprovação → Publicado. Com `pedido`, aprova os pendentes e publica numa só transação. */
  publicarMicroCiclo(idMicroCiclo: number, pedido?: PedidoPublicar): Observable<SemanaMicroCicloData> {
    return this.put(`publicarMicroCiclo/${this.t}/${idMicroCiclo}`, pedido ?? {});
  }

  cancelarMicroCiclo(idMicroCiclo: number, motivo: string): Observable<SemanaMicroCicloData> {
    return this.put(`cancelarMicroCiclo/${this.t}/${idMicroCiclo}`, { motivo });
  }

  eliminarMicroCiclo(idMicroCiclo: number): Observable<boolean> {
    return this.put(`eliminarMicroCiclo/${this.t}/${idMicroCiclo}`);
  }

  /** id = 0 cria; senão altera (com versao). */
  gravarTreino(treino: Partial<TreinoData>): Observable<TreinoData> {
    return this.put(`gravarTreino/${this.t}`, treino);
  }

  eliminarTreino(idTreino: number): Observable<boolean> {
    return this.put(`eliminarTreino/${this.t}/${idTreino}`);
  }

  getTreino(idTreino: number): Observable<TreinoDetalheData> {
    return this.put(`getTreino/${this.t}/${idTreino}`);
  }

  mudarEstadoTreino(idTreino: number, acao: AcaoEstadoTreino, versao: number, motivo: string | null = null): Observable<TreinoData> {
    return this.put(`mudarEstadoTreino/${this.t}/${idTreino}`, { acao, motivo, versao });
  }

  /** v7 (X3): `fisicos` só vai quando definido (sem o campo, o servidor não mexe nos participantes). */
  ajustarConvocatoria(idTreino: number, adicionar: number[], retirar: number[], repor: boolean,
    fisicos?: { idFisico: number; excluidos: number[] }[]): Observable<TreinoDetalheData> {
    return this.put(`ajustarConvocatoria/${this.t}/${idTreino}`, fisicos ? { adicionar, retirar, repor, fisicos } : { adicionar, retirar, repor });
  }

  /** treinador-ve-rascunho (T1): lista completa dos físicos do treino (id 0 = novo; ausente = removido); o principal não muda. */
  gravarFisicosTreino(idTreino: number, versao: number, fisicos: FisicoData[]): Observable<TreinoDetalheData> {
    return this.put(`gravarFisicosTreino/${this.t}/${idTreino}`, { versao, fisicos });
  }

  /** v7 (X8): "Os meus atletas"; equipas vazio = as do utilizador. */
  getMeusAtletas(data: number, equipas: number[]): Observable<SemanaAtletasData> {
    return this.put(`getMeusAtletas/${this.t}/${data}`, { equipas });
  }

  getTreinosEquipaDia(idEquipa: number, data: number): Observable<TreinosEquipaDiaData> {
    return this.put(`getTreinosEquipaDia/${this.t}/${idEquipa}/${data}`);
  }

  getPresencaTreino(idTreino: number): Observable<PresencaTreinoData> {
    return this.put(`getPresencaTreino/${this.t}/${idTreino}`);
  }

  marcarPresencaTreino(idTreino: number, presenca: PresencaData): Observable<{ idPresenca: number }> {
    return this.put(`marcarPresencaTreino/${this.t}/${idTreino}`, presenca);
  }

  ligarPresencaTreino(idTreino: number, idPresenca: number): Observable<{ idPresenca: number }> {
    return this.put(`ligarPresencaTreino/${this.t}/${idTreino}/${idPresenca}`);
  }

  /** v4: reativa um micro ciclo cancelado (volta a Publicado; os treinos cancelados com ele voltam a Pendente). */
  reativarMicroCiclo(idMicroCiclo: number): Observable<SemanaMicroCicloData> {
    return this.put(`reativarMicroCiclo/${this.t}/${idMicroCiclo}`);
  }

  /** v4: copia um treino para várias datas numa só transação; devolve o resultado por data. */
  copiarTreino(idTreino: number, datas: number[], manterAjustes: boolean): Observable<ResultadoCopiaData> {
    return this.put(`copiarTreino/${this.t}/${idTreino}`, { datas, manterAjustes });
  }

  /** v4, só ATLETA: jogos da semana de `data` em que está convocado. */
  getJogosAtleta(idJogador: number, data: number): Observable<JogoSemanaData[]> {
    return this.put(`getJogosAtleta/${this.t}/${idJogador}/${data}`);
  }

  /** v5 (R118–R121): aprova em lote os itens que o utilizador viu na confirmação; resultado por treino. */
  aprovarLote(idMicroCiclo: number, ambito: string, itens: { id: number; versao: number }[]): Observable<ResultadoAprovacaoLoteData> {
    return this.put(`aprovarLote/${this.t}/${idMicroCiclo}`, { ambito, itens });
  }

  /** v5 (Q69), só ADMIN: cria (idGrupo 0) ou altera um grupo de eventos. */
  gravarGrupoEvento(grupo: GrupoEventoData): Observable<GrupoEventoData> {
    return this.put(`gravarGrupoEvento/${this.t}`, grupo);
  }

  /** v5 (R137–R141), só ATLETA: calendário do clube em leitura (contrato fechado). */
  getMicroCicloAtleta(idJogador: number, data: number): Observable<SemanaClubeAtletaData> {
    return this.put(`getMicroCicloAtleta/${this.t}/${idJogador}/${data}`);
  }

  /** v5 (R144): pendentes das equipas do utilizador (semana atual e seguinte), para o lembrete. */
  getPendentesMeus(): Observable<{ total: number; ids: number[]; semana: number; prontos?: number[] }> {
    return this.put(`getPendentesMeus/${this.t}`);
  }

  /** Só ADMIN: cor da equipa (escalao_epoca) para a época; null volta à cor automática. */
  setCorEquipa(idEquipa: number, cor: string | null): Observable<{ idEquipa: number; cor: string | null }> {
    return this.put(`setCorEquipa/${this.t}`, { idEquipa, cor });
  }

  /** Só ATLETA: treinos da semana de `data` (atual ou seguinte). */
  getTreinosAtleta(idJogador: number, data: number): Observable<TreinoAtletaData[]> {
    return this.put(`getTreinosAtleta/${this.t}/${idJogador}/${data}`);
  }

  indicarAusencia(idTreino: number, acao: AcaoAusencia, versao: number,
    categoria: CategoriaAusencia | null = null, motivo: string | null = null): Observable<TreinoAtletaData> {
    return this.put(`indicarAusencia/${this.t}/${idTreino}`, { acao, categoria, motivo, versao });
  }

  // --- v8: confirmação "Vou" (só o ATLETA; Y8) ---------------------------------------------------------
  /** "Vou" (com a sessão que o atleta viu) ou "Anular a confirmação". 409 = mudou entretanto, fora do prazo ou não aprovado. */
  responderTreino(idTreino: number, acao: 'VOU' | 'ANULAR', sessao: string | null): Observable<TreinoAtletaData> {
    return this.put(`responderTreino/${this.t}/${idTreino}`, { acao, sessao });
  }

  confirmarTodos(idJogador: number, itens: { id: number; sessao: string }[]): Observable<ResultadoConfirmarTodosData> {
    return this.put(`confirmarTodos/${this.t}/${idJogador}`, { itens });
  }

  getPorConfirmarAtleta(idJogador: number): Observable<PorConfirmarAtletaData> {
    return this.put(`getPorConfirmarAtleta/${this.t}/${idJogador}`);
  }

  // --- Indisponibilidades (só o ATLETA; desenho §5.1) -------------------------------------------------------
  /** As ativas e as terminadas ou canceladas dos últimos 30 dias. */
  getIndisponibilidades(idJogador: number): Observable<IndisponibilidadeData[]> {
    return this.put(`getIndisponibilidades/${this.t}/${idJogador}`);
  }

  /** id 0 cria; senão edita. Com `simular`, o servidor corre tudo e anula (Z11): só devolve as contagens. */
  gravarIndisponibilidade(idJogador: number, pedido: PedidoIndisponibilidadeData): Observable<IndisponibilidadeData> {
    return this.put(`gravarIndisponibilidade/${this.t}/${idJogador}`, pedido);
  }

  cancelarIndisponibilidade(idJogador: number, id: number, simular: boolean): Observable<IndisponibilidadeData> {
    return this.put(`cancelarIndisponibilidade/${this.t}/${idJogador}/${id}`, { simular });
  }

  /** Dashboard (E2): treinos aprovados e por aprovar da equipa, de hoje a hoje + 7 dias. */
  getProximosTreinos(idEquipa: number): Observable<ProximoTreino[]> {
    return this.put(`getProximosTreinos/${this.t}/${idEquipa}`);
  }
}
