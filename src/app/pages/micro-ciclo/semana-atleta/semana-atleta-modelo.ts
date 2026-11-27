// v9 (R262–R268): a semana do atleta, montada só com o que o atleta recebe (getMicroCicloAtleta + getTreinosAtleta).
// Função pura: serve o ecrã ("Semana") e a exportação (modeloPdfAtleta), e verifica-se com dados em memória.
import {
  DURACAO_JOGO_MIN, FisicoData, ItemClubeAtleta, JogoSemanaData, PorConfirmarAtletaData, SemanaClubeAtletaData, TreinoAtletaData,
  chaveJogo, chaveTreino, comparaItens
} from '../microCicloData';
import { deYyyymmdd, minutos, paraYyyymmdd, segundaDe, somaDias } from '../micro-ciclo-datas';

/** As ações de um treino do atleta (item-atleta → página). */
export type AcaoItem = 'VOU' | 'ANULAR' | 'NAO_VOU' | 'AFINAL_VOU' | 'CONTINUO';

export interface ItemSemanaAtleta {
  chave: string;
  tipo: 'treino' | 'jogo';
  /** O item do clube (horas, local e físicos aprovados), se o treino estiver publicado e aprovado. */
  clube?: ItemClubeAtleta;
  /** Os dados do próprio atleta (resposta, sessão, prazo, emRevisao), se for um treino seu. */
  meu?: TreinoAtletaData;
  jogo?: JogoSemanaData;
  /** O jogo de getJogosAtleta com o mesmo id (concentração, estado, golos, convocado). */
  detalheJogo?: JogoSemanaData;
  /** É do atleta: convocado para o treino ou jogo do seu escalão / convocado. */
  doAtleta: boolean;
  emRevisao: boolean;
  cancelado: boolean;
  data: number;
  /** Início do atleta (o menor entre a pista e os físicos em que participa), em HH:MM; null sem hora. */
  inicio: string | null;
  /** Fim do atleta (o maior entre a pista e os físicos que faz); null se faltar algum fim (sem "a decorrer"). */
  fim: string | null;
}

export interface DiaSemanaAtleta { data: number; date: Date; itens: ItemSemanaAtleta[]; }

/**
 * A hora do jogo em 'HH:MM'. A coluna jogo.hora não está no schema versionado: se vier '18:00:00' ou '9:30',
 * minutos() dava NaN e o jogo ficava sem hora (fora do "Agora"). Devolve null se não for uma hora.
 */
export function hhmm(h: string | null | undefined): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec((h ?? '').trim());
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}

/** Os físicos em que o atleta participa (no clube vêm com `meu`; nos seus treinos já vêm filtrados). */
export function fisicosDoAtleta(i: ItemSemanaAtleta): FisicoData[] {
  if (i.meu?.fisicos) { return i.meu.fisicos; }
  return (i.clube?.fisicos ?? []).filter(f => f.meu);
}

function inicioDe(hora: string | null | undefined, fisicos: FisicoData[]): string | null {
  const todas = [hora, ...fisicos.map(f => f.horaInicio)].filter(h => !isNaN(minutos(h))) as string[];
  return todas.length ? todas.reduce((a, b) => minutos(a) <= minutos(b) ? a : b) : null;
}

/** O maior fim (pista e físicos); null se algum faltar. */
function fimDe(hora: string | null | undefined, fisicos: FisicoData[]): string | null {
  const todas = [hora, ...fisicos.map(f => f.horaFim)];
  if (todas.some(h => isNaN(minutos(h)))) { return null; }
  return (todas as string[]).reduce((a, b) => minutos(a) >= minutos(b) ? a : b);
}

/**
 * Junta o clube e os treinos do atleta por id. Os treinos do atleta "em revisão" ou cancelados (que o clube não traz)
 * entram como itens próprios. Os jogos vêm do clube; sem clube (a outra semana, ainda não pedida), de jogosAtleta
 * (getJogosAtleta só devolve os do atleta). Ordem de R105 em cada dia.
 */
export function semanaDoAtleta(clube: SemanaClubeAtletaData | null, meus: TreinoAtletaData[], segunda: Date,
  jogosAtleta: JogoSemanaData[] = []): DiaSemanaAtleta[] {
  const porId = new Map(meus.map(t => [t.id, t] as [number, TreinoAtletaData]));
  const publicado = clube?.publicado !== false;
  const itens: ItemSemanaAtleta[] = [];
  const vistos = new Set<number>();
  for (const c of publicado ? (clube?.itens ?? []) : []) {
    const meu = porId.get(c.id);
    vistos.add(c.id);
    const fis = meu?.fisicos ?? (c.fisicos ?? []).filter(f => f.meu);
    itens.push({
      chave: 't' + c.id, tipo: 'treino', clube: c, meu, doAtleta: c.meu || !!meu, emRevisao: !!meu?.emRevisao,
      cancelado: meu?.estado === 'CANCELADO', data: c.data, inicio: inicioDe(c.horaInicio, fis), fim: fimDe(c.horaFim, fis)
    });
  }
  for (const t of meus) {
    if (vistos.has(t.id) || !publicado) { continue; }
    itens.push({
      chave: 't' + t.id, tipo: 'treino', meu: t, doAtleta: true, emRevisao: !!t.emRevisao, cancelado: t.estado === 'CANCELADO',
      data: t.data, inicio: t.emRevisao ? null : inicioDe(t.horaInicio, t.fisicos ?? []),
      fim: t.emRevisao ? null : fimDe(t.horaFim, t.fisicos ?? [])
    });
  }
  const detalhe = new Map(jogosAtleta.map(j => [j.id, j] as [number, JogoSemanaData]));
  for (const j of clube ? (clube.jogos ?? []) : jogosAtleta) {
    itens.push({
      chave: 'j' + j.id, tipo: 'jogo', jogo: j, detalheJogo: detalhe.get(j.id), doAtleta: !clube || !!(j.meu || j.convocado),
      emRevisao: false, cancelado: false, data: j.data, inicio: hhmm(j.hora), fim: null
    });
  }
  const ordem = (i: ItemSemanaAtleta) => {
    if (i.jogo) { return chaveJogo(i.jogo); }
    const t = i.clube ?? i.meu!;
    const idGrupo = i.clube?.idGrupo ?? 0;
    return chaveTreino({
      idEquipa: idGrupo ? 0 : 1, nomeEquipa: (i.clube?.nomeEquipa ?? i.meu?.nomeEquipa) ?? '', idGrupo, nomeGrupo: i.clube?.nomeGrupo ?? null,
      tipo: t.tipo, subGrupo: t.subGrupo, horaInicio: i.emRevisao ? '' : t.horaInicio, horaFim: t.horaFim
    });
  };
  return [0, 1, 2, 3, 4, 5, 6].map(k => {
    const date = somaDias(segunda, k);
    const data = paraYyyymmdd(date);
    return { data, date, itens: itens.filter(i => i.data === data).sort((a, b) => comparaItens(ordem(a), ordem(b))) };
  });
}

// --- "Agora" (R8) --------------------------------------------------------------------------------------
export interface AgoraAtleta { item: ItemSemanaAtleta; modo: 'A_DECORRER' | 'HOJE' | 'PROXIMO'; emRevisaoAntes: number; }

/** Minutos desde 1/1/1970 (local) de um item: para comparar (data, hora) entre dias. */
function instante(data: number, hora: string): number {
  return deYyyymmdd(data).getTime() / 60000 + minutos(hora);
}

/**
 * O item do atleta a decorrer ou o próximo, nas duas semanas (qualquer que seja a mostrada; P5).
 * Elegíveis: do atleta, não cancelados, não em revisão, com hora; nos jogos, só convocado (Q2).
 */
export function agoraDoAtleta(semanas: DiaSemanaAtleta[][], agora: Date): AgoraAtleta | null {
  const todos = semanas.flat().flatMap(d => d.itens);
  const agoraMin = instante(paraYyyymmdd(agora), '00:00') + agora.getHours() * 60 + agora.getMinutes();
  const eleg = todos.filter(i => i.doAtleta && !i.cancelado && !i.emRevisao && !!i.inicio
    && (!i.jogo || !!(i.jogo.convocado || i.detalheJogo?.convocado)));
  const ini = (i: ItemSemanaAtleta) => instante(i.data, i.inicio!);
  const fim = (i: ItemSemanaAtleta): number | null =>
    i.jogo ? ini(i) + DURACAO_JOGO_MIN : i.fim ? instante(i.data, i.fim) : null;
  const menor = (l: ItemSemanaAtleta[]) => l.reduce<ItemSemanaAtleta | null>((a, b) => !a || ini(b) < ini(a) ? b : a, null);
  let item = menor(eleg.filter(i => { const f = fim(i); return ini(i) <= agoraMin && f !== null && agoraMin < f; }));
  let modo: AgoraAtleta['modo'] = 'A_DECORRER';
  if (!item) {
    item = menor(eleg.filter(i => ini(i) >= agoraMin));
    if (!item) { return null; }
    modo = item.data === paraYyyymmdd(agora) ? 'HOJE' : 'PROXIMO';
  }
  const hoje = paraYyyymmdd(agora);
  const alvo = item.data;
  const emRevisaoAntes = todos.filter(i => i.doAtleta && i.emRevisao && i.data >= hoje && i.data <= alvo).length;
  return { item, modo, emRevisaoAntes };
}

/** D2: "daqui a 40 min" / "daqui a 2 h", só no próprio dia. */
export function contagemRelativa(a: AgoraAtleta, agora: Date): string | null {
  if (a.modo !== 'HOJE' || !a.item.inicio) { return null; }
  const falta = minutos(a.item.inicio) - (agora.getHours() * 60 + agora.getMinutes());
  if (falta < 1) { return 'a começar'; }
  return falta < 60 ? `daqui a ${falta} min` : `daqui a ${Math.floor(falta / 60)} h`;
}

// --- Estados de um treino do atleta (R13) ------------------------------------------------------------------
export type EstadoTreinoAtleta = 'EM_REVISAO' | 'CANCELADO' | 'REALIZADO' | 'INDISPONIVEL' | 'PRAZO' | 'NAO_VOU_RECONFIRMAR' | 'NAO_VOU'
  | 'MUDOU' | 'CONFIRMADO' | 'POR_CONFIRMAR';

/** O primeiro que se aplica, pela ordem de R13. emRevisao primeiro: o servidor põe prazoTerminado nos em revisão (Q3). */
export function estadoDoTreino(t: TreinoAtletaData): EstadoTreinoAtleta {
  if (t.emRevisao) { return 'EM_REVISAO'; }
  if (t.estado === 'CANCELADO') { return 'CANCELADO'; }
  if (t.estado === 'REALIZADO') { return 'REALIZADO'; }
  // Indisponibilidades (R17): coberto por uma indisponibilidade, sem "Vou" nem "Afinal vou"; antes do prazo, porque diz mais
  if (t.ausencia?.idIndisponibilidade) { return 'INDISPONIVEL'; }
  if (t.prazoTerminado) { return 'PRAZO'; }
  if (t.ausencia?.pendenteConfirmacao) { return 'NAO_VOU_RECONFIRMAR'; }
  if (t.ausencia) { return 'NAO_VOU'; }
  if (t.resposta === 'VOU' && t.caducada) { return 'MUDOU'; }
  if (t.resposta === 'VOU') { return 'CONFIRMADO'; }
  return 'POR_CONFIRMAR';
}

/** O atleta ainda tem de responder (pode responder, não avisou e não tem um "Vou" válido). */
export function porResponder(i: ItemSemanaAtleta): boolean {
  const t = i.meu;
  return !!t?.podeResponder && !t.ausencia && !(t.resposta === 'VOU' && !t.caducada);
}

/**
 * Os treinos por confirmar das duas semanas, com a regra de porConfirmarAtleta do backend (MicroCicloHelper):
 * podeResponder && (sem resposta || caducada), por data, hora de início e id.
 * Contrato implícito: se o backend mudar essa regra, esta função tem de acompanhar.
 */
export function porConfirmarDe(treinos: TreinoAtletaData[]): PorConfirmarAtletaData {
  const l = treinos.filter(t => t.podeResponder && (!t.resposta || t.caducada))
    .sort((a, b) => a.data - b.data || a.horaInicio.localeCompare(b.horaInicio) || a.id - b.id);
  return {
    total: l.length,
    semana: l.length ? paraYyyymmdd(segundaDe(deYyyymmdd(l[0].data))) : 0,
    itens: l.map(t => ({
      id: t.id, data: t.data, horaInicio: inicioDe(t.horaInicio, t.fisicos ?? []) ?? t.horaInicio, nomeEquipa: t.nomeEquipa,
      sessao: t.sessao ?? ''
    }))
  };
}

/** As ausências a reconfirmar (o treino mudou depois do aviso); as dos treinos em revisão ficam de fora (§1.2). */
export function aReconfirmar(treinos: TreinoAtletaData[]): TreinoAtletaData[] {
  return treinos.filter(t => !!t.ausencia?.pendenteConfirmacao && !t.emRevisao && t.estado === 'APROVADO' && !t.prazoTerminado)
    .sort((a, b) => a.data - b.data || a.horaInicio.localeCompare(b.horaInicio) || a.id - b.id);
}
