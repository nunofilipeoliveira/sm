// Espelho dos DTOs do Micro Ciclo (sm-core data/, §5.2 do desenho). Datas yyyymmdd (number), horas 'HH:MM'.

export type EstadoMicroCiclo = 'RASCUNHO' | 'EM_APROVACAO' | 'PUBLICADO' | 'CANCELADO'; // v9: EM_APROVACAO
export type EstadoTreino = 'RASCUNHO' | 'PENDENTE' | 'APROVADO' | 'REJEITADO' | 'CANCELADO' | 'REALIZADO';
export type TipoTreino = 'ESCALAO' | 'FISICO' | 'OUTRO';
export type CategoriaAusencia = 'DOENCA' | 'LESAO' | 'ESCOLA' | 'FAMILIA' | 'OUTRO';

export interface MicroCicloData {
  id: number;
  dataInicio: number;
  estado: EstadoMicroCiclo;
  motivoCancelamento: string | null;
  /** v9: só staff; PUBLICADO ou EM_APROVACAO (null = cancelado a partir de PUBLICADO). */
  estadoAntesCancelamento?: string | null;
  idEpoca: number;
}

export interface TreinoData {
  id: number;
  idMicroCiclo: number;
  idEquipa: number;
  nomeEquipa: string;
  tipo: TipoTreino;
  tipoDescricao: string | null;
  subGrupo: string | null;
  data: number;
  horaInicio: string;
  horaFim: string | null;
  local: string | null;
  observacoes: string | null;
  estado: EstadoTreino;
  motivoEstado: string | null;
  versao: number;
  idPresenca: number | null;
  aprovadoPor: string | null;
  dataAprovacao: string | number | null;
  numConvocados: number;
  numAusencias: number;
  naoAprovadoATempo: boolean;
  podeAprovar: boolean;
  avisos: string[] | null;
  /** v3: qualidade com que o utilizador aprovaria agora (null se não pode aprovar; ausente no backend antigo). */
  qualidadeSeAprovar?: QualidadeDecisao | null;
  /** Cor guardada da equipa (escalao_epoca), "#RRGGBB" ou null = automática. */
  corEquipa?: string | null;
  // v5 (R122–R129): evento sem equipa (idEquipa 0) de um grupo do clube
  idGrupo?: number | null;
  nomeGrupo?: string | null;
  aprovarAoPublicar?: boolean;
  // v6 (R158–R187): físico complementar
  /** Preenchido num físico ligado; no pedido de um FISICO, > 0 cria ou liga a esse principal. */
  idTreinoPrincipal?: number | null;
  /** Resposta: [] ou a lista nos ESCALAO de equipa; null nos outros. Pedido: ausente = não mexer; lista = sincronizar. */
  fisicos?: FisicoData[] | null;
  /** Só resposta: o início mais cedo da sessão (R176). */
  inicioSessao?: string | null;
  /** Só pedido: ligar um avulso com ausências ativas (X11). */
  descartarAusencias?: boolean | null;
  /** v8 (Y9): "Vou"/"Não vou"/sem resposta; só nas sessões aprovadas e realizadas (null nos outros casos). */
  respostas?: ContagemRespostas | null;
  // Balneários: resposta ([] sem nenhum; null se o clube não tem balneários e nos físicos ligados)
  balnearios?: BalnearioAtribuidoData[] | null;
  /** v2: só para o ADMIN (null aos outros); já não vêm em `avisos`. */
  avisosBalnearios?: string[] | null;
  /** v2: ids dos balneários que este treino não pode usar (só ADMIN; null sem regras). */
  balneariosNaoPermitidos?: number[] | null;
  /** Só pedido (B3): ausente = não mexer; a lista que o utilizador viu vai em idsBalneariosAntes. */
  idsBalnearios?: number[];
  idsBalneariosAntes?: number[];
  /** treinador-ve-rascunho (R13): nomes de quem ajustou (só ADMIN e micro ciclo em Rascunho; ausente no backend antigo). */
  ajustadoPor?: string[] | null;
}

export type PosicaoFisico = 'ANTES' | 'DURANTE' | 'DEPOIS';

/** v6: físico ligado a um treino principal (FisicoData do backend). posicao só na resposta. */
export interface FisicoData {
  id: number;
  horaInicio: string;
  horaFim: string | null;
  local: string | null;
  subGrupo: string | null;
  posicao?: PosicaoFisico;
  // v7 (X5), staff (FisicoStaffData): ausentes no backend v6
  numParticipantes?: number;
  numAusencias?: number;
  /** Só no detalhe: ids dos convocados que não fazem este físico. */
  excluidos?: number[] | null;
  /** Só no detalhe: os participantes ainda se podem mudar (até ao início deste físico, X4). */
  podeAjustar?: boolean | null;
  // v7, atleta (FisicoAtletaData): participa neste físico
  meu?: boolean;
}

export interface ForaDoPlanoData {
  idPresenca: number;
  idEquipa: number;
  nomeEquipa: string;
  data: number;
  hora: string;
}

export interface SemanaMicroCicloData {
  dataInicio: number;
  microCiclo: MicroCicloData | null;
  treinos: TreinoData[];
  foraDoPlano: ForaDoPlanoData[];
  locais: string[];
  somenteLeitura: boolean;
  equipasSemTreinador: number[];
  /** Todas as equipas da época com a cor guardada, por nome (ausente no backend antigo). */
  coresEquipas?: CorEquipaData[];
  /** v4: jogos de todas as equipas na semana (ausente no backend antigo: usar ?? []). */
  jogos?: JogoSemanaData[];
  /** v4: previsão da reativação (só ADMIN, micro ciclo cancelado e reativável). */
  reativacao?: { voltam: number; ficam: number } | null;
  /** v9 (Z11): só em EM_APROVACAO; conta sessões. */
  progresso?: ProgressoData | null;
  /** v5: catálogo de grupos de eventos do clube. */
  grupos?: GrupoEventoData[];
  avisos: string[] | null;
  /** v6 (X12): sempre presente no backend v6 (vazia para quem não é ADMIN); ausente no backend antigo. */
  fisicosLigaveis?: { idFisico: number; idPrincipal: number }[];
  /** Balneários: catálogo do clube, só ao ADMIN e só com micro ciclo (null aos outros; ausente no backend antigo). */
  balnearios?: BalnearioData[] | null;
}

// v4: jogo da semana (JogoSemanaData do backend). data em yyyymmdd; horas HH:MM, podem faltar.
export interface JogoSemanaData {
  id: number;
  idEquipa: number;
  nomeEquipa: string;
  tipoEquipa: string | null;
  data: number;
  hora: string | null;
  horaConcentracao: string | null;
  casaFora: 'CASA' | 'FORA' | null;
  idAdversario: number | null;
  nomeAdversario: string | null;
  competicao: string | null;
  estado: string | null;
  golosEquipa: number | null;
  golosAdversario: number | null;
  // v5 (atleta): o jogo é do seu escalão; está convocado; pode abrir a página do jogo
  meu?: boolean;
  convocado?: boolean | null;
  podeAbrir?: boolean;
  /** Pode vir no backend (cor da equipa); senão vem de coresEquipas. */
  corEquipa?: string | null;
  // Balneários: só jogos em casa com micro ciclo visível (null nos outros). No atleta, só `balnearios` (id e nome).
  balnearios?: BalnearioAtribuidoData[] | null;
  balneariosAdversario?: BalnearioAtribuidoData[] | null;
  /** v2: só para o ADMIN (null aos outros). */
  avisosBalnearios?: string[] | null;
  balneariosNaoPermitidos?: number[] | null;
  balneariosNaoPermitidosAdversario?: number[] | null;
}

export interface ResultadoCopiaData {
  criados: TreinoData[];
  falhas: { data: number; motivo: string }[];
}

// v5: grupo de eventos (Veteranos, Escola Francesa…), por clube
export interface GrupoEventoData { idGrupo: number; nome: string; cor: string | null; ativo: boolean; }

export interface ResultadoAprovacaoLoteData {
  aprovados: number[];
  falhas: { id: number; motivo: string }[];
  semana?: SemanaMicroCicloData;
}

/** v5 (R138, W6): leitura do clube pelo atleta. Contrato fechado: só estes campos. */
export interface ItemClubeAtleta {
  id: number; idEquipa: number; nomeEquipa: string | null; idGrupo: number; nomeGrupo: string | null;
  tipo: TipoTreino; tipoDescricao: string | null; subGrupo: string | null; data: number;
  horaInicio: string; horaFim: string | null; local: string | null; meu: boolean; observacoes: string | null;
  fisicos?: FisicoData[] | null;
}
export interface SemanaClubeAtletaData {
  dataInicio: number;
  /** v9 (R250): false = ainda não publicado (itens vazios, jogos como sempre). Ausente no backend v8. */
  publicado?: boolean;
  itens: ItemClubeAtleta[];
  jogos: JogoSemanaData[];
  cores: CorEquipaData[];
  grupos: { idGrupo: number; nome: string; cor: string | null }[];
}

export interface CorEquipaData { idEquipa: number; nome: string; cor: string | null; }

export interface TreinoConvocadoData {
  idJogador: number;
  nome: string;
  equipaOrigem: string | null;
  convocado: boolean;
  origem: 'OMISSAO' | 'ACRESCENTADO' | null;
  novoNaEquipa: boolean;
  avisou: boolean;
  // v8: a resposta do convocado (ausente no backend v7)
  resposta?: 'VOU' | 'NAO_VOU' | null;
  caducada?: boolean;
  dataResposta?: string | number | null;
  semConta?: boolean;
  gr?: boolean | null; // guarda-redes na ficha
}

export interface TreinoAusenciaData {
  idJogador: number;
  nome: string;
  categoria: CategoriaAusencia;
  motivo: string | null;
  dataIndicacao: string | number | null;
  estado: string;
  pendenteConfirmacao: boolean;
  /** Indisponibilidades (§5.2): preenchidos quando a ausência vem de uma indisponibilidade (null nas manuais). */
  idIndisponibilidade?: number | null;
  indisponivelDe?: number | null;
  indisponivelAte?: number | null;
  gr?: boolean | null; // guarda-redes na ficha
}

// --- Indisponibilidades (desenho §5.1) ---------------------------------------------------------------------
export type SituacaoIndisponibilidade = 'AGENDADA' | 'EM_CURSO' | 'TERMINADA' | 'CANCELADA';

export interface IndisponibilidadeData {
  id: number;
  dataInicio: number;   // yyyymmdd
  dataFim: number;      // yyyymmdd, inclusiva
  categoria: CategoriaAusencia;
  motivo: string | null;
  estado: 'ATIVA' | 'CANCELADA';
  situacao: SituacaoIndisponibilidade;
  treinos: number;
  jogos: number;
  /** Datas (yyyymmdd) dos jogos abrangidos em que o atleta já está convocado (R26). */
  convocadoEm: number[];
  podeEditar: boolean;
  podeMudarInicio: boolean;
  podeCancelar: boolean;
  /** Só nas respostas de escrita. */
  semTreinador?: boolean | null;
  simulacao?: boolean | null;
}

export interface PedidoIndisponibilidadeData {
  id: number;           // 0 = criar
  dataInicio: number;
  dataFim: number;
  categoria: CategoriaAusencia;
  motivo: string | null;
  simular: boolean;
}

export interface TreinoDetalheData {
  treino: TreinoData;
  convocatoria: TreinoConvocadoData[];
  ausencias: TreinoAusenciaData[];
  historico: string[];
  podeAprovar: boolean;
  podeAjustar: boolean;
  podeMarcarPresenca: boolean;
  podeEditar: boolean;
  // v3: última decisão (aprovação ou rejeição); ausentes no backend antigo
  decisao?: 'APROVADO' | 'REJEITADO' | null;
  decididoPor?: string | null;
  dataDecisao?: number | string | null;
  qualidadeDecisao?: QualidadeDecisao | null;
  /** treinador-ve-rascunho (T13): o treinador pode gravar os físicos (ausente no backend antigo). */
  podeAlterarFisicos?: boolean;
}

export interface AusenciaAtletaData {
  categoria: CategoriaAusencia;
  motivo: string | null;
  dataIndicacao: string | number | null;
  pendenteConfirmacao: boolean;
  /** Indisponibilidades (§5.2): a ausência vem de uma indisponibilidade de indisponivelDe a indisponivelAte (yyyymmdd). */
  idIndisponibilidade?: number | null;
  indisponivelDe?: number | null;
  indisponivelAte?: number | null;
}

export interface TreinoAtletaData {
  id: number;
  tipo: TipoTreino;
  tipoDescricao: string | null;
  nomeEquipa: string;
  subGrupo: string | null;
  data: number;
  horaInicio: string;
  horaFim: string | null;
  local: string | null;
  observacoes: string | null;
  estado: 'APROVADO' | 'REALIZADO' | 'CANCELADO';
  versao: number;
  sobreposto: boolean;
  prazoTerminado: boolean;
  ausencia: AusenciaAtletaData | null;
  corEquipa?: string | null;
  /** v5 (Q79): a convocatória mudou desde a última vez. */
  convocatoriaAlterada?: boolean;
  // v8 (R218–R230): a resposta do próprio atleta (ausentes no backend v7)
  resposta?: 'VOU' | 'NAO_VOU' | null;
  caducada?: boolean;
  dataConfirmacao?: string | number | null;
  /** O que o atleta viu; vai no pedido "Vou" (Y6). */
  sessao?: string | null;
  podeResponder?: boolean;
  /** v9 (Z4): já foi visto e está a ser revisto: sem horas ("--:--"), sem local nem ações. */
  emRevisao?: boolean;
  /** v6: físicos ligados a este treino (a sessão). */
  fisicos?: FisicoData[] | null;
  /** Balneários (nomes); null em "em revisão", cancelado ou sem nenhum. */
  balnearios?: string[] | null;
}

export interface TreinosEquipaDiaData {
  dia: TreinoData[];
  porMarcar: TreinoData[];
  /** Indisponibilidades (Z15): jogadores da equipa indisponíveis nesse dia, com o motivo já mascarado (ausente no backend antigo). */
  indisponiveis?: { idJogador: number; motivo: string }[];
}

export interface PresencaTreinoData {
  presenca: PresencaData;
  idPresencaManual: number | null;
  /** Indisponibilidades (Z16): jogadores pré-preenchidos a partir de uma indisponibilidade (ausente no backend antigo). */
  indisponiveis?: number[];
  /** v7 (R199): participantes de cada físico (só informação; ausente no backend v6). */
  fisicos?: PresencaFisicoData[];
}

export interface NotificacaoData {
  id: number;
  tipo: string;
  texto: string;
  idTreino: number | null;
  semanaTreino: number | null;
  motivo: string | null;
  dataCriacao: string | number;
  lida: boolean;
}

export type AcaoEstadoTreino = 'APROVAR' | 'REJEITAR' | 'SUBMETER' | 'CANCELAR' | 'REATIVAR';
export type AcaoAusencia = 'INDICAR' | 'ANULAR' | 'CONFIRMAR';
export type QualidadeDecisao = 'TREINADOR' | 'ADMINISTRADOR';

export const TEXTO_QUALIDADE: Record<QualidadeDecisao, string> = {
  TREINADOR: 'treinador da equipa', ADMINISTRADOR: 'administrador'
};

/** v3 (R69): aviso a mostrar antes de aprovar ou rejeitar quando o utilizador não é treinador da equipa. */
export function avisoComoAdministrador(t: { qualidadeSeAprovar?: QualidadeDecisao | null }, acao: 'aprovar' | 'rejeitar'): string {
  return t.qualidadeSeAprovar === 'ADMINISTRADOR' ? `Vai ${acao} como administrador (não é treinador desta equipa).` : '';
}

/** treinador-ve-rascunho (R13): aviso ao ADMIN antes de desfazer ajustes de treinadores ('' sem ajustes). */
export function textoAjustadoPor(t: { ajustadoPor?: string[] | null } | null | undefined): string {
  const nomes = t?.ajustadoPor?.filter(n => !!n) ?? [];
  if (!nomes.length) { return ''; }
  const quem = nomes.length === 1 ? nomes[0] : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  return `${quem} ajustou a convocatória ou o treino físico deste treino. Esta ação desfaz esses ajustes.`;
}

// Textos para o ecrã
export const TEXTO_ESTADO: Record<EstadoTreino, string> = {
  RASCUNHO: 'Rascunho', PENDENTE: 'Pendente', APROVADO: 'Aprovado',
  REJEITADO: 'Rejeitado', CANCELADO: 'Cancelado', REALIZADO: 'Realizado'
};
export const ICONE_ESTADO: Record<EstadoTreino, string> = {
  RASCUNHO: 'fa-pen', PENDENTE: 'fa-hourglass-half', APROVADO: 'fa-circle-check',
  REJEITADO: 'fa-circle-xmark', CANCELADO: 'fa-ban', REALIZADO: 'fa-clipboard-check'
};
export const TEXTO_ESTADO_MC: Record<EstadoMicroCiclo, string> = {
  RASCUNHO: 'Rascunho', EM_APROVACAO: 'Em aprovação', PUBLICADO: 'Publicado', CANCELADO: 'Cancelado'
};
export const TEXTO_TIPO: Record<TipoTreino, string> = { ESCALAO: 'Escalão', FISICO: 'Físico', OUTRO: 'Outro' };
export const CATEGORIAS_AUSENCIA: { id: CategoriaAusencia; texto: string }[] = [
  { id: 'DOENCA', texto: 'Doença' }, { id: 'LESAO', texto: 'Lesão' }, { id: 'ESCOLA', texto: 'Escola' },
  { id: 'FAMILIA', texto: 'Família' }, { id: 'OUTRO', texto: 'Outro' }
];
export const MOTIVO_AUSENCIA_MAX = 90; // D6: "Categoria: texto" cabe nos 100 de presenca_jogador.motivo

export function textoCategoria(c: string | null | undefined): string {
  return CATEGORIAS_AUSENCIA.find(x => x.id === c)?.texto ?? (c ?? '');
}

// Tipo como se mostra: "Escalão", "Físico" ou a descrição do "Outro"
export function textoTipo(t: { tipo: TipoTreino; tipoDescricao: string | null }): string {
  return t.tipo === 'OUTRO' && t.tipoDescricao ? t.tipoDescricao : TEXTO_TIPO[t.tipo];
}

// --- Físico complementar (v6) ---------------------------------------------------------------------
export const MAX_FISICOS = 4; // X13
export const TEXTO_POSICAO: Record<PosicaoFisico, string> = { ANTES: 'antes', DURANTE: 'durante', DEPOIS: 'depois' };

/** v6: é um físico ligado a um principal (não é uma sessão própria). */
export function ehLigado(t: { idTreinoPrincipal?: number | null }): boolean {
  return !!t.idTreinoPrincipal;
}

/** v6 (§6.1): o backend é v6 (manda sempre fisicosLigaveis). Sem isto, não se criam físicos ligados. */
export function v6(semana: { fisicosLigaveis?: unknown } | null | undefined): boolean {
  return Array.isArray(semana?.fisicosLigaveis);
}

/** Cópia da regra X6 do backend, só para a pré-visualização no editor (a resposta traz a posição). */
export function posicaoFisico(principal: { horaInicio: string; horaFim: string | null }, ini: string, fim: string | null): PosicaoFisico {
  const pi = min(principal.horaInicio);
  const pf = principal.horaFim ? min(principal.horaFim) : pi + 60;
  const i = min(ini);
  if (i < pi) { return 'ANTES'; }
  return i < pf && (!fim || min(fim) <= pf) ? 'DURANTE' : 'DEPOIS';
}

/** "17:00–18:00" ou "a partir das 17:00". */
export function intervaloFisico(f: { horaInicio: string; horaFim: string | null }): string {
  return f.horaFim ? `${f.horaInicio}–${f.horaFim}` : `a partir das ${f.horaInicio}`;
}

/** R165: "Físico 17:00–18:00 · Ginásio · Grupo A" (o local só se for diferente do do principal). */
export function textoFisico(f: FisicoData, localPrincipal?: string | null): string {
  return 'Físico ' + intervaloFisico(f) + restoFisico(f, localPrincipal);
}

/**
 * v6.3: o que vem depois das horas (" · Ginásio"), para as horas ficarem num elemento que nunca parte.
 * O ecrã já não mostra a posição (antes/durante/depois); só a exportação a pede (comPosicao).
 */
export function restoFisico(f: FisicoData, localPrincipal?: string | null, comPosicao = false): string {
  const partes: string[] = [];
  if (comPosicao && f.posicao) { partes.push(TEXTO_POSICAO[f.posicao]); }
  if (f.local && f.local.trim().toLowerCase() !== (localPrincipal ?? '').trim().toLowerCase()) { partes.push(f.local); }
  if (f.subGrupo) { partes.push(f.subGrupo); }
  return partes.map(p => ' · ' + p).join('');
}

/** Os físicos "antes" (para cima do horário) e os restantes (para baixo). */
export function fisicosAntes(t: { fisicos?: FisicoData[] | null }): FisicoData[] {
  return (t.fisicos ?? []).filter(f => f.posicao === 'ANTES');
}
export function fisicosDepois(t: { fisicos?: FisicoData[] | null }): FisicoData[] {
  return (t.fisicos ?? []).filter(f => f.posicao !== 'ANTES');
}

// --- Cor da equipa (por escalao_epoca, ou seja, a mesma durante a época) -----------------------
/** v5 (Q66): sugestões claras; o ADMIN pode escolher qualquer cor (seletor livre), que se aclara na apresentação. */
export const SUGESTOES_CORES: { cor: string; nome: string }[] = [
  { cor: '#BFDBFE', nome: 'Azul' }, { cor: '#C7D2FE', nome: 'Índigo' }, { cor: '#A5F3FC', nome: 'Ciano' },
  { cor: '#99F6E4', nome: 'Turquesa' }, { cor: '#BBF7D0', nome: 'Verde' }, { cor: '#D9F99D', nome: 'Lima' },
  { cor: '#FDE68A', nome: 'Amarelo' }, { cor: '#FED7AA', nome: 'Laranja' }, { cor: '#FECACA', nome: 'Vermelho' },
  { cor: '#FBCFE8', nome: 'Rosa' }, { cor: '#E9D5FF', nome: 'Violeta' }, { cor: '#E2E8F0', nome: 'Cinzento' }
];

/** Atribuição automática (idEquipa % 8), em tons claros, para equipas e grupos sem cor guardada. */
const CORES_AUTO = ['#BFDBFE', '#BBF7D0', '#FED7AA', '#E9D5FF', '#A5F3FC', '#FBCFE8', '#FDE68A', '#E2E8F0'];

const HEX = /^#[0-9a-fA-F]{6}$/;

/** A cor guardada (qualquer #RRGGBB) ou a automática. O fundo usa esta cor tal como está; o texto usa contrasteDe e o bordo tomEscuro. */
export function corDaEquipa(idEquipa: number, corGuardada?: string | null): string {
  return HEX.test(corGuardada ?? '') ? corGuardada!.toUpperCase() : CORES_AUTO[Math.abs(idEquipa) % 8];
}

function paraRgb(hex: string): [number, number, number] {
  const h = HEX.test(hex) ? hex : '#E2E8F0';
  return [1, 3, 5].map(i => parseInt(h.substring(i, i + 2), 16)) as [number, number, number];
}

function paraHex(c: number[]): string {
  return '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** W4: escurece até ter contraste ≥ 3:1 com o branco (faixa, bordo e contorno). */
export function tomEscuro(hex: string): string {
  const c = paraRgb(hex);
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const m = paraHex(c.map(v => v * (1 - t)));
    if (1.05 / (luminancia(m) + 0.05) >= 3) { return m; }
  }
  return '#000000';
}

/** R116: nome da primeira cor "quase igual" (distância entre as cores abaixo de um limiar), ou null. */
export function parecidaCom(cor: string, outras: { nome: string; cor: string }[]): string | null {
  const a = paraRgb(cor);
  for (const o of outras) {
    const b = paraRgb(o.cor);
    if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 24) { return o.nome; }
  }
  return null;
}

// --- Ordem dentro do dia (v5, R105–R107; W3): uma só função para todas as vistas e para o PDF ---------
/** Chave de ordenação de qualquer item do dia. */
export interface ChaveOrdem {
  ini: number;              // minutos; sem hora = fim do dia
  escalao: string | null;   // nome da equipa (null nos eventos)
  grupo: string | null;     // nome do grupo (eventos)
  tipo: number;             // 0 jogo, 1 treino de escalão, 2 treino extra, 3 evento, 4 fora do plano
  sub: string;
  fim: number;
}

const SEM_HORA = 24 * 60 + 1;
function min(h: string | null | undefined): number {
  const m = /^(\d{2}):(\d{2})$/.exec(h ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : SEM_HORA;
}

/** Q64: ordem natural pelo primeiro número do nome (Sub-7, Sub-9, Sub-11…); sem número, depois. */
export function ordemEscalao(nome: string | null | undefined): number {
  const m = /(\d+)/.exec(nome ?? '');
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

export function comparaItens(a: ChaveOrdem, b: ChaveOrdem): number {
  if (a.ini !== b.ini) { return a.ini - b.ini; }
  // Eventos (sem equipa) depois das equipas, pelo nome do grupo
  const ea = a.escalao === null ? 1 : 0;
  const eb = b.escalao === null ? 1 : 0;
  if (ea !== eb) { return ea - eb; }
  if (ea === 0) {
    const n = ordemEscalao(a.escalao) - ordemEscalao(b.escalao);
    if (n !== 0) { return n; }
    const nome = (a.escalao ?? '').localeCompare(b.escalao ?? '', 'pt');
    if (nome !== 0) { return nome; }
  } else {
    const g = (a.grupo ?? '').localeCompare(b.grupo ?? '', 'pt');
    if (g !== 0) { return g; }
  }
  if (a.tipo !== b.tipo) { return a.tipo - b.tipo; }
  const s = a.sub.localeCompare(b.sub, 'pt');
  return s !== 0 ? s : a.fim - b.fim;
}

export function ehEvento(t: { idEquipa: number; idGrupo?: number | null }): boolean {
  return !t.idEquipa && !!t.idGrupo;
}

export function chaveTreino(t: { idEquipa: number; nomeEquipa: string; idGrupo?: number | null; nomeGrupo?: string | null;
  tipo: TipoTreino; subGrupo: string | null; horaInicio: string; horaFim: string | null }): ChaveOrdem {
  const evento = ehEvento(t);
  return {
    ini: min(t.horaInicio), escalao: evento ? null : t.nomeEquipa, grupo: evento ? (t.nomeGrupo ?? '') : null,
    tipo: evento ? 3 : t.tipo === 'ESCALAO' ? 1 : 2, sub: t.subGrupo ?? '', fim: min(t.horaFim)
  };
}

export function chaveJogo(j: { nomeEquipa: string; tipoEquipa: string | null; hora: string | null }): ChaveOrdem {
  const ini = min(j.hora);
  return { ini, escalao: j.nomeEquipa, grupo: null, tipo: 0, sub: j.tipoEquipa ?? '', fim: ini + 90 };
}

export function chaveFora(f: { nomeEquipa: string; hora: string }): ChaveOrdem {
  const ini = min(f.hora);
  return { ini, escalao: f.nomeEquipa, grupo: null, tipo: 4, sub: '', fim: ini + 60 };
}

function luminancia(hex: string): number {
  const c = [1, 3, 5].map(i => parseInt(hex.substring(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Texto sobre a cor: branco ou --sm-ink, o que der mais contraste (WCAG). */
export function contrasteDe(hex: string): string {
  const l = luminancia(hex);
  const comBranco = 1.05 / (l + 0.05);
  const comTinta = (l + 0.05) / (luminancia('#182031') + 0.05);
  return comBranco >= comTinta ? '#FFFFFF' : '#182031';
}

// --- Jogos (v4) -----------------------------------------------------------------------------------
/** Q54: o jogo dura 90 minutos; o conflito conta desde a concentração (ou hora - 60 min). */
export const DURACAO_JOGO_MIN = 90;

export function textoCasaFora(c: string | null | undefined): string {
  return c === 'CASA' ? 'Casa' : c === 'FORA' ? 'Fora' : 'Local por definir';
}

/** Símbolo do adversário (ficheiro estático da app); quem mostra usa default_clube.png se falhar. */
export const SIMBOLO_CLUBE_OMISSAO = 'assets/img/clubes/default_clube.png';
export function simboloClube(id: number | null | undefined): string {
  return id ? `assets/img/clubes/clube_${id}.png` : SIMBOLO_CLUBE_OMISSAO;
}

/** Intervalo ocupado pelo jogo, em minutos: [concentração ou hora - 60, hora + 90]; null sem hora. */
export function intervaloJogo(j: { hora: string | null; horaConcentracao: string | null }): [number, number] | null {
  const h = /^(\d{2}):(\d{2})$/.exec(j.hora ?? '');
  if (!h) { return null; }
  const hora = Number(h[1]) * 60 + Number(h[2]);
  const c = /^(\d{2}):(\d{2})$/.exec(j.horaConcentracao ?? '');
  return [c ? Number(c[1]) * 60 + Number(c[2]) : hora - 60, hora + DURACAO_JOGO_MIN];
}

/** "Sub-15" ou "Sub-15 B". */
export function equipaJogo(j: { nomeEquipa: string; tipoEquipa: string | null }): string {
  return j.nomeEquipa + (j.tipoEquipa === 'B' ? ' B' : '');
}

// --- v7: participantes do físico ---------------------------------------------------------------------
/** O backend é v7 para este físico (manda a contagem). Sem isto, não há colunas nem contagem. */
export function v7Fisico(f: FisicoData | null | undefined): boolean { return f?.numParticipantes !== undefined && f?.numParticipantes !== null; }

/** R193: "8 de 14" (participantes face aos convocados do principal), ou null sem dados v7. */
export function contagemFisico(f: FisicoData, numConvocados: number | null | undefined): string | null {
  return v7Fisico(f) && numConvocados != null ? `${f.numParticipantes} de ${numConvocados}` : null;
}

/** R193: com 0 participantes, a linha avisa (não bloqueia). */
export function ninguemFaz(f: FisicoData): boolean { return v7Fisico(f) && f.numParticipantes === 0; }

// --- v7: "Os meus atletas" (SemanaAtletasData, contrato fechado X9) ---------------------------------------------
export interface AusenciaItemAtleta { avisou?: boolean; categoria?: CategoriaAusencia | null; motivo?: string | null; }

export interface ItemAtletaSemana {
  chave: string;
  tipo: 'TREINO' | 'FISICO' | 'JOGO';
  /** null nos itens de outras equipas (não abrem o detalhe). */
  idTreino?: number | null;
  idPrincipal?: number | null;
  idJogo?: number | null;
  idEquipa: number;
  nomeEquipa: string;
  tipoTreino?: TipoTreino | null;
  tipoDescricao?: string | null;
  tipoEquipa?: string | null;
  subGrupo?: string | null;
  data: number;
  horaInicio: string | null;
  horaFim?: string | null;
  local?: string | null;
  casaFora?: 'CASA' | 'FORA' | null;
  nomeAdversario?: string | null;
  estado?: 'APROVADO' | 'REALIZADO' | 'PENDENTE' | 'RASCUNHO' | null;
  minha: boolean;
  ausencia?: AusenciaItemAtleta | null;
  conflito: boolean;
  /** v8: só nos TREINO aprovados/realizados; o FISICO repete o estado da sessão, sem data. */
  resposta?: RespostaItem | null;
}

export interface AtletaSemana {
  idJogador: number;
  nome: string;
  equipas: number[];
  comConflitos: boolean;
  itens: ItemAtletaSemana[];
  conflitos: { data: number; texto: string }[];
  /** v8: tem um treino aprovado por começar sem resposta ou caducado. */
  porConfirmar?: boolean;
}

export interface SemanaAtletasData {
  dataInicio: number;
  semPlano: boolean;
  equipas: { idEquipa: number; nome: string; cor: string | null; minha: boolean }[];
  atletas: AtletaSemana[];
  numAtletasComConflitos: number;
  /** v8 */
  numAtletasPorConfirmar?: number;
}

// --- v8: confirmação "Vou" (R218–R243) ---------------------------------------------------------------
export type EstadoResposta = 'VOU' | 'NAO_VOU' | 'SEM_RESPOSTA' | 'CADUCADA' | 'SEM_CONTA';
export interface ContagemRespostas { vao: number; naoVao: number; semResposta: number; semConta: number; }
export interface RespostaItem { estado: EstadoResposta; data?: string | number | null; }

/** Sempre ícone e texto (o estado nunca depende só da cor). Ícones distintos dos estados do treino. */
export const TEXTO_RESPOSTA: Record<EstadoResposta, string> = {
  VOU: 'Vai', NAO_VOU: 'Não vai', SEM_RESPOSTA: 'Sem resposta', CADUCADA: 'Mudou desde a confirmação', SEM_CONTA: 'Sem conta'
};
export const ICONE_RESPOSTA: Record<EstadoResposta, string> = {
  VOU: 'fa-check', NAO_VOU: 'fa-xmark', SEM_RESPOSTA: 'fa-question', CADUCADA: 'fa-rotate-right', SEM_CONTA: 'fa-user-slash'
};

/** O estado de um convocado no detalhe (resposta + caducada + sem conta), ou null no backend v7. */
export function estadoRespostaConvocado(c: { resposta?: 'VOU' | 'NAO_VOU' | null; caducada?: boolean; semConta?: boolean }): EstadoResposta | null {
  if (c.resposta === undefined && c.semConta === undefined) { return null; }
  if (c.resposta === 'NAO_VOU') { return 'NAO_VOU'; }
  if (c.resposta === 'VOU') { return c.caducada ? 'CADUCADA' : 'VOU'; }
  return c.semConta ? 'SEM_CONTA' : 'SEM_RESPOSTA';
}

/** "12 vão, 2 não vão, 4 sem resposta (1 sem conta)". */
export function rotuloContagem(r: ContagemRespostas): string {
  return `${r.vao} ${r.vao === 1 ? 'vai' : 'vão'}, ${r.naoVao} não ${r.naoVao === 1 ? 'vai' : 'vão'}, ${r.semResposta} sem resposta`
    + (r.semConta ? ` (${r.semConta} sem conta)` : '');
}

export interface PorConfirmarAtletaData {
  total: number;
  semana: number;
  itens: { id: number; data: number; horaInicio: string; nomeEquipa: string; sessao: string }[];
}

export interface ResultadoConfirmarTodosData {
  confirmados: number[];
  falhas: { id: number; motivo: string }[];
  treinos?: TreinoAtletaData[];
}

// --- v9: submeter, aprovar e publicar (R244–R261) ------------------------------------------------------
export interface ProgressoData {
  total: number;
  aprovados: number;
  pendentes: number;
  rejeitados: number;
  naoAprovadosATempo: number;
  pronto: boolean;
}

export interface PedidoPublicar { aprovarPendentes: boolean; itens: { id: number; versao: number }[]; }

// --- Balneários (contrato em .melhorias/balnearios/03-backend.md) ------------------------------------------
export type UsoBalneario = 'TODOS' | 'DEDICADO' | 'EXCLUSAO';
export interface BalnearioData {
  id: number; nome: string; ordem: number; libertacao: number | null; ativo: boolean; emUso: boolean;
  // v2: ausentes no backend v1. Escrita: uso ausente/null = não mexer na regra.
  uso?: UsoBalneario; usoEscaloes?: number[]; usoAdversarios?: boolean; notaUso?: string | null;
}
export interface BalnearioAtribuidoData { id: number; nome: string; ativo: boolean | null; origem: 'MANUAL' | 'AUTOMATICA' | null; }
export interface EscalaoBalneariosData { idEscalao: number; nome: string; comEquipas: boolean; preferencias: number[]; }
export interface ConfigBalneariosData {
  antecedencia: number;
  permanencia: number;
  libertacao: number;
  balnearios: BalnearioData[];
  /** Escrita: null = não mexer na ordem; senão a permutação exata dos ids. */
  ordem: number[] | null;
  escaloes: EscalaoBalneariosData[];
  preferenciaAdversarios: number[];
  prioridade: number[];
}
/** Exatamente um de idTreino/idJogo. No jogo, um lado null = não muda. Os `…Antes` são o que o utilizador viu. */
export interface PedidoBalneariosData {
  idTreino?: number; ids?: number[]; idsAntes?: number[];
  idJogo?: number; idsEquipa?: number[] | null; idsEquipaAntes?: number[];
  idsAdversario?: number[] | null; idsAdversarioAntes?: number[];
}
export type MudancaBalneario = 'NOVO' | 'ALTERADO' | 'RETIRADO' | 'IGUAL' | 'SEM_LIVRE';
export interface ItemCalculoBalneario {
  tipo: 'JOGO' | 'TREINO'; id: number; lado: 'EQUIPA' | 'ADVERSARIO' | null; data: number;
  inicio: string; fim: string; descricao: string; atuais: string[];
  idProposto: number | null; nomeProposto: string | null; origem: 'PREFERENCIA' | 'ORDEM' | null;
  mudanca: MudancaBalneario;
  /** v2: só sem proposta. */
  motivo?: 'SEM_LIVRE' | 'SEM_PERMITIDO' | null;
}
export interface CalculoBalneariosData {
  idMicroCiclo: number; assinatura: string; itens: ItemCalculoBalneario[]; semBalneario: string[]; alteracoes: number;
}

/** null sem nenhum; "Balneário 2" ou "Balneários 2, 3". Com `curto`, só os nomes ("2, 3"). */
export function textoBalnearios(nomes: string[] | null | undefined, curto = false): string | null {
  if (!nomes?.length) { return null; }
  if (curto) { return nomes.join(', '); }
  return (nomes.length === 1 ? 'Balneário ' : 'Balneários ') + nomes.join(', ');
}

/** "Balneário 1 · Adv. Visitantes" (as partes vazias saem); null sem nenhuma. Com `curto`: "1 · Adv. Visitantes". */
export function textoBalneariosJogo(j: { balnearios?: BalnearioAtribuidoData[] | null; balneariosAdversario?: BalnearioAtribuidoData[] | null },
  comAdversario: boolean, curto = false): string | null {
  const equipa = textoBalnearios(j.balnearios?.map(b => b.nome), curto);
  const adv = comAdversario && j.balneariosAdversario?.length ? 'Adv. ' + j.balneariosAdversario.map(b => b.nome).join(', ') : null;
  return [equipa, adv].filter(Boolean).join(' · ') || null;
}
