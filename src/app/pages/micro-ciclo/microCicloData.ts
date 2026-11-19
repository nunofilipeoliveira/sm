// Espelho dos DTOs do Micro Ciclo (sm-core data/, §5.2 do desenho). Datas yyyymmdd (number), horas 'HH:MM'.

export type EstadoMicroCiclo = 'RASCUNHO' | 'PUBLICADO' | 'CANCELADO';
export type EstadoTreino = 'RASCUNHO' | 'PENDENTE' | 'APROVADO' | 'REJEITADO' | 'CANCELADO' | 'REALIZADO';
export type TipoTreino = 'ESCALAO' | 'FISICO' | 'OUTRO';
export type CategoriaAusencia = 'DOENCA' | 'LESAO' | 'ESCOLA' | 'FAMILIA' | 'OUTRO';

export interface MicroCicloData {
  id: number;
  dataInicio: number;
  estado: EstadoMicroCiclo;
  motivoCancelamento: string | null;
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
  /** v5: catálogo de grupos de eventos do clube. */
  grupos?: GrupoEventoData[];
  avisos: string[] | null;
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
}
export interface SemanaClubeAtletaData {
  dataInicio: number;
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
}

export interface TreinoAusenciaData {
  idJogador: number;
  nome: string;
  categoria: CategoriaAusencia;
  motivo: string | null;
  dataIndicacao: string | number | null;
  estado: string;
  pendenteConfirmacao: boolean;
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
}

export interface AusenciaAtletaData {
  categoria: CategoriaAusencia;
  motivo: string | null;
  dataIndicacao: string | number | null;
  pendenteConfirmacao: boolean;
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
}

export interface TreinosEquipaDiaData {
  dia: TreinoData[];
  porMarcar: TreinoData[];
}

export interface PresencaTreinoData {
  presenca: PresencaData;
  idPresencaManual: number | null;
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
  RASCUNHO: 'Rascunho', PUBLICADO: 'Publicado', CANCELADO: 'Cancelado'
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
