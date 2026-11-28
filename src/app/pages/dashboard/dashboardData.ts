/** Dashboard de treinos: interfaces do contrato §4 do desenho (dashboard-treinos). */

export type PeriodoDashboard = 'SEMANAS4' | 'MESES3' | 'EPOCA';

/** Um ponto da tendência (semana ou mês). assiduidade null = sem registos. */
export interface PontoTendencia {
  inicio: number;          // yyyymmdd
  fim: number;             // yyyymmdd
  sessoes: number;
  assiduidade: number | null;
}

/** Uma das 10 sessões mais recentes do período. */
export interface SessaoResumo {
  id: number;
  data: number;            // yyyymmdd
  hora: string;
  presentes: number;
  registos: number;
  assiduidade: number | null;
}

/** Atleta em alerta (já ordenado pelo servidor). Sem motivos. */
export interface AlertaAtleta {
  idJogador: number;
  nome: string;
  faltasSeguidas: number;
  faltasSemAviso: number;
  assiduidade: number | null;
  registosPeriodo: number;
  lesaoDesde: number | null;
  indisponivelAte: number | null;
  categoria: string | null;
}

/** Resposta de PUT /sm/dashboard/resumoTreinos/{tenantId}/{idEquipa}/{periodo} (E1). */
export interface DashboardTreinosData {
  periodo: PeriodoDashboard;
  hoje: number;
  dataInicio: number;
  dataFim: number;
  granularidade: 'SEMANA' | 'MES';
  sessoes: number;
  presentes: number;
  avisou: number;
  naoAvisou: number;
  lesao: number;
  assiduidade: number | null;
  variacaoAssiduidade: number | null;
  mediaAtletas: number | null;
  faltasSemAviso: number | null;
  semanas: number;
  semanasSemTreino: number;
  treinosPorSemana: number | null;
  variacaoTreinosPorSemana: number | null;
  tendencia: PontoTendencia[];
  ultimasSessoes: SessaoResumo[];
  alertas: AlertaAtleta[];
}

/** Item de PUT /sm/getProximosTreinos/{tenantId}/{idEquipa} (E2). */
export interface ProximoTreino {
  id: number;
  data: number;            // yyyymmdd
  horaInicio: string;
  horaFim: string;
  tipo: string;
  tipoDescricao: string | null;
  local: string | null;
  estado: 'APROVADO' | 'PENDENTE';
}
