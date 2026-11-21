// v6.3: o modelo do PDF (o que se imprime), sem Angular nem jsPDF, para se poder verificar com dados em memória.
import type { DiaPdf, FisicoPdf, JogoPdf, TreinoPdf } from '../../services/micro-ciclo-pdf.service';
import {
  FisicoData, JogoSemanaData, TreinoData, comparaItens, corDaEquipa, ehEvento, ehLigado, equipaJogo, posicaoFisico,
  intervaloFisico, restoFisico, simboloClube, textoCasaFora, textoTipo
} from './microCicloData';
import { formataDiaMes, intervalo, minutos, nomeDia } from './micro-ciclo-datas';

export interface DiaOrigemPdf { date: Date; itens: { treino?: TreinoData; jogo?: JogoSemanaData }[]; }

export interface ModeloPdf {
  dias: DiaPdf[];
  legenda: { nome: string; cor: string }[];
  numTreinos: number;
}

/**
 * Os físicos de uma sessão. Vêm em `principal.fisicos` (backend v6); se essa lista vier vazia, usa os físicos ligados
 * que vêm também em `treinos` (com idTreinoPrincipal), para o PDF nunca perder um físico que o ecrã conhece.
 */
export function fisicosDaSessao(principal: TreinoData, todos: TreinoData[]): FisicoData[] {
  if (principal.fisicos?.length) { return principal.fisicos; }
  return todos.filter(f => ehLigado(f) && f.idTreinoPrincipal === principal.id)
    .map(f => ({
      id: f.id, horaInicio: f.horaInicio, horaFim: f.horaFim, local: f.local, subGrupo: f.subGrupo,
      posicao: posicaoFisico(principal, f.horaInicio, f.horaFim)
    }))
    .sort((a, b) => minutos(a.horaInicio) - minutos(b.horaInicio));
}

/** Só aprovados e realizados (R130–R134); os jogos vão todos; sem estados nem dados de R100. */
export function modeloPdf(origem: DiaOrigemPdf[], todos: TreinoData[],
  corJogo: (j: JogoSemanaData) => string): ModeloPdf {
  const legenda = new Map<string, { nome: string; cor: string }>();
  const hora = (h: string | null | undefined) => { const m = minutos(h); return isNaN(m) ? null : m; };
  let numTreinos = 0;
  const dias: DiaPdf[] = origem.map(({ date, itens: itensDia }) => {
    const itens: (TreinoPdf | JogoPdf)[] = [];
    for (const it of itensDia) {
      if (it.treino && !ehLigado(it.treino) && (it.treino.estado === 'APROVADO' || it.treino.estado === 'REALIZADO')) {
        const t = it.treino;
        const evento = ehEvento(t);
        const cor = corDaEquipa(evento ? (t.idGrupo ?? 0) : t.idEquipa, t.corEquipa);
        const nome = evento ? (t.nomeGrupo ?? 'Evento') : t.nomeEquipa;
        legenda.set((evento ? 'g' : 'e') + (evento ? t.idGrupo : t.idEquipa), { nome, cor });
        const fisicoAvulso = t.tipo === 'FISICO' && !evento;
        // v7 (R194): sem contagem no PDF, e um físico com 0 participantes não entra
        const fisicos: FisicoPdf[] = fisicosDaSessao(t, todos).filter(f => f.numParticipantes !== 0)
          .map(f => ({ horas: intervaloFisico(f), resto: restoFisico(f, t.local), antes: f.posicao === 'ANTES' }));
        itens.push({
          tipo: 'treino', idEquipa: t.idEquipa, cor, horas: intervalo(t.horaInicio, t.horaFim),
          equipa: nome + (t.subGrupo ? ` (${t.subGrupo})` : ''),
          tipoTexto: evento ? 'Evento do clube' : fisicoAvulso ? 'Treino físico avulso' : t.tipo === 'ESCALAO' ? null : textoTipo(t),
          local: t.local, fisicos, fisicoAvulso, ini: hora(t.horaInicio), fim: hora(t.horaFim)
        });
        numTreinos++;
      } else if (it.jogo) {
        const j = it.jogo;
        const cor = corJogo(j);
        legenda.set('e' + j.idEquipa, { nome: j.nomeEquipa, cor });
        itens.push({
          tipo: 'jogo', idEquipa: j.idEquipa, cor, hora: j.hora, casaFora: textoCasaFora(j.casaFora),
          adversario: j.nomeAdversario || 'Adversário', simbolo: simboloClube(j.idAdversario), equipa: equipaJogo(j), ini: hora(j.hora)
        });
      }
    }
    return { titulo: `${nomeDia(date)[0].toUpperCase()}${nomeDia(date).slice(1)}, ${formataDiaMes(date)}`, itens };
  });
  const ordem = (n: string) => ({ ini: 0, escalao: n, grupo: null, tipo: 0, sub: '', fim: 0 });
  return { dias, legenda: [...legenda.values()].sort((a, b) => comparaItens(ordem(a.nome), ordem(b.nome))), numTreinos };
}
