// v6.3: o modelo do PDF (o que se imprime), sem Angular nem jsPDF, para se poder verificar com dados em memória.
import type { DiaPdf, FisicoPdf, JogoPdf, TreinoPdf } from '../../services/micro-ciclo-pdf.service';
import {
  FisicoData, JogoSemanaData, PosicaoFisico, TreinoData, comparaItens, corDaEquipa, ehEvento, ehLigado, equipaJogo, posicaoFisico,
  intervaloFisico, simboloClube, textoCasaFora, textoTipo, SemanaClubeAtletaData, textoBalnearios, textoBalneariosJogo
} from './microCicloData';
import { abrevDia, formataDiaMes, intervalo, minutos, nomeDia } from './micro-ciclo-datas';
import { DiaSemanaAtleta, fisicosDoAtleta } from './semana-atleta/semana-atleta-modelo';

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

/** Balneários (V2): o texto vai junto ao local ou ao casa/fora (" · "); sem texto, fica igual. */
function comBalnearios(base: string | null, extra: string | null): string | null {
  return [base, extra].filter(v => !!v).join(' · ') || null;
}

/** Todos os treinos menos os rejeitados e cancelados (antes só aprovados e realizados, R130–R134); os jogos vão todos; sem estados nem dados de R100. */
export function modeloPdf(origem: DiaOrigemPdf[], todos: TreinoData[],
  corJogo: (j: JogoSemanaData) => string, incluirBalnearios = false): ModeloPdf {
  const legenda = new Map<string, { nome: string; cor: string }>();
  const hora = (h: string | null | undefined) => { const m = minutos(h); return isNaN(m) ? null : m; };
  let numTreinos = 0;
  const dias: DiaPdf[] = origem.map(({ date, itens: itensDia }) => {
    const itens: (TreinoPdf | JogoPdf)[] = [];
    for (const it of itensDia) {
      if (it.treino && !ehLigado(it.treino) && it.treino.estado !== 'REJEITADO' && it.treino.estado !== 'CANCELADO') {
        const t = it.treino;
        const evento = ehEvento(t);
        const cor = corDaEquipa(evento ? (t.idGrupo ?? 0) : t.idEquipa, t.corEquipa);
        const nome = evento ? (t.nomeGrupo ?? 'Evento') : t.nomeEquipa;
        legenda.set((evento ? 'g' : 'e') + (evento ? t.idGrupo : t.idEquipa), { nome, cor });
        const fisicoAvulso = t.tipo === 'FISICO' && !evento;
        // no quadrado do treino o físico leva só o horário ("Físico 17:00–18:00"); antes/depois lê-se pela posição
        // v7 (R194): sem contagem no PDF; um físico de quem foram excluídos todos os convocados não entra.
        // Sem convocatória (treino ainda por aprovar) os participantes vêm a 0 e o físico tem de sair na mesma
        const fisicos: FisicoPdf[] = fisicosDaSessao(t, todos).filter(f => f.numParticipantes !== 0 || !t.numConvocados)
          .map(f => ({ horas: intervaloFisico(f), resto: '', antes: f.posicao === 'ANTES' }));
        itens.push({
          tipo: 'treino', idEquipa: t.idEquipa, cor, horas: intervalo(t.horaInicio, t.horaFim),
          equipa: nome + (t.subGrupo ? ` (${t.subGrupo})` : ''),
          tipoTexto: evento ? 'Evento do clube' : fisicoAvulso ? 'Treino físico avulso' : t.tipo === 'ESCALAO' ? null : textoTipo(t),
          local: incluirBalnearios ? comBalnearios(t.local, textoBalnearios(t.balnearios?.map(b => b.nome))) : t.local,
          observacoes: t.observacoes,
          fisicos, fisicoAvulso, ini: hora(t.horaInicio), fim: hora(t.horaFim)
        });
        numTreinos++;
      } else if (it.jogo) {
        const j = it.jogo;
        const cor = corJogo(j);
        legenda.set('e' + j.idEquipa, { nome: j.nomeEquipa, cor });
        itens.push({
          tipo: 'jogo', idEquipa: j.idEquipa, cor, hora: j.hora,
          casaFora: incluirBalnearios ? comBalnearios(textoCasaFora(j.casaFora), textoBalneariosJogo(j, true))! : textoCasaFora(j.casaFora),
          adversario: j.nomeAdversario || 'Adversário', simbolo: simboloClube(j.idAdversario), equipa: equipaJogo(j), ini: hora(j.hora)
        });
      }
    }
    return { titulo: `${nomeDia(date)[0].toUpperCase()}${nomeDia(date).slice(1)}, ${formataDiaMes(date)}`, itens };
  });
  const ordem = (n: string) => ({ ini: 0, escalao: n, grupo: null, tipo: 0, sub: '', fim: 0 });
  return { dias, legenda: [...legenda.values()].sort((a, b) => comparaItens(ordem(a.nome), ordem(b.nome))), numTreinos };
}

// --- v9 (Z7): exportação do atleta, só com o que o atleta recebe ------------------------------------------------
const TEXTO_LIGADO: Record<PosicaoFisico, string> = { ANTES: 'antes do treino', DURANTE: 'durante o treino', DEPOIS: 'depois do treino' };

/** v3: "45 min" ou "1 h 30 min"; null sem fim ou com horas inválidas. */
export function duracao(ini: string | null | undefined, fim: string | null | undefined): string | null {
  const m = minutos(fim) - minutos(ini);
  if (!(m > 0)) { return null; }
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h` + (m % 60 ? ` ${m % 60} min` : '');
}

/**
 * "minha": as sessões do atleta não canceladas (com os físicos em que participa) e os seus jogos; "clube": tudo o que a
 * vista "Semana" mostra sem "Só os meus". Sem estados, respostas, ausências nem contagens (os tipos de entrada nem os têm
 * no que aqui se usa). Os "em revisão" saem como "Em revisão", sem horas nem local.
 */
export function modeloPdfAtleta(dias: DiaSemanaAtleta[], ambito: 'minha' | 'clube', clube: SemanaClubeAtletaData | null,
  incluirBalnearios = false): ModeloPdf {
  // P15: só os balneários do próprio atleta, em "A minha semana" (a "Semana do clube" não os tem)
  const bal = incluirBalnearios && ambito === 'minha';
  const legenda = new Map<string, { nome: string; cor: string }>();
  const corEquipa = (id: number) => corDaEquipa(id, clube?.cores.find(c => c.idEquipa === id)?.cor ?? null);
  const corGrupo = (id: number) => corDaEquipa(id, clube?.grupos.find(g => g.idGrupo === id)?.cor ?? null);
  const hora = (h: string | null | undefined) => { const m = minutos(h); return isNaN(m) ? null : m; };
  let numTreinos = 0;
  const saida: DiaPdf[] = dias.map(d => {
    const itens: (TreinoPdf | JogoPdf)[] = [];
    for (const i of d.itens) {
      if ((ambito === 'minha' && !i.doAtleta) || i.cancelado) { continue; }
      if (i.jogo) {
        const j = i.jogo;
        const cor = corDaEquipa(j.idEquipa, clube?.cores.find(c => c.idEquipa === j.idEquipa)?.cor ?? j.corEquipa ?? null);
        legenda.set('e' + j.idEquipa, { nome: j.nomeEquipa, cor });
        itens.push({
          tipo: 'jogo', idEquipa: j.idEquipa, cor, hora: j.hora,
          casaFora: bal ? comBalnearios(textoCasaFora(j.casaFora), textoBalneariosJogo(i.detalheJogo ?? j, false))! : textoCasaFora(j.casaFora),
          adversario: j.nomeAdversario || 'Adversário', simbolo: simboloClube(j.idAdversario), equipa: equipaJogo(j), ini: hora(j.hora)
        });
        continue;
      }
      const c = i.clube;
      const t = i.meu;
      const idGrupo = c?.idGrupo ?? 0;
      const idEquipa = c?.idEquipa ?? 0;
      const evento = !!idGrupo;
      const nome = evento ? (c?.nomeGrupo ?? 'Evento') : ((c?.nomeEquipa ?? t?.nomeEquipa) || '');
      const cor = evento ? corGrupo(idGrupo) : c ? corEquipa(idEquipa) : corDaEquipa(0, t?.corEquipa ?? null);
      legenda.set(evento ? 'g' + idGrupo : 'e' + (c ? idEquipa : nome), { nome, cor });
      const base = c ?? t!;
      const fisicosVisiveis = i.emRevisao ? [] : ambito === 'minha' ? fisicosDoAtleta(i) : (c?.fisicos ?? t?.fisicos ?? []);
      const avulso = base.tipo === 'FISICO' && !evento;
      // v3: cada físico ligado é uma linha própria (horas na coluna das horas, duração e local), com o contorno tracejado e
      // o haltere do físico, logo antes ou logo depois do treino a que pertence. Antes era só uma faixa dentro da linha
      // do treino, sem duração e sem local quando era o mesmo, e lia-se como parte do treino. Só no atleta: o staff usa modeloPdf.
      const linhaFisico = (f: FisicoData): TreinoPdf => ({
        tipo: 'treino', idEquipa, cor, horas: intervaloFisico(f),
        equipa: nome + ((f.subGrupo ?? base.subGrupo) ? ` (${f.subGrupo ?? base.subGrupo})` : ''),
        tipoTexto: [`Treino físico, ${TEXTO_LIGADO[f.posicao ?? 'DEPOIS']} das ${base.horaInicio}`, duracao(f.horaInicio, f.horaFim)]
          .filter(v => !!v).join(', '),
        local: f.local, fisicos: [], fisicoAvulso: true, ini: hora(f.horaInicio), fim: hora(f.horaFim)
      });
      itens.push(...fisicosVisiveis.filter(f => f.posicao === 'ANTES').map(linhaFisico));
      itens.push({
        tipo: 'treino', idEquipa, cor,
        horas: i.emRevisao ? 'Em revisão' : intervalo(base.horaInicio, base.horaFim),
        equipa: nome + (base.subGrupo ? ` (${base.subGrupo})` : ''),
        tipoTexto: evento ? 'Evento do clube' : avulso ? ['Treino físico avulso', i.emRevisao ? null : duracao(base.horaInicio, base.horaFim)].filter(v => !!v).join(', ')
          : base.tipo === 'ESCALAO' ? null : textoTipo(base),
        local: i.emRevisao ? null : bal ? comBalnearios(base.local, textoBalnearios(t?.balnearios)) : base.local,
        // MC-Q76: só as observações do próprio treino, nunca as do item do clube
        observacoes: i.emRevisao ? null : (t?.observacoes ?? null),
        fisicos: [],
        fisicoAvulso: avulso,
        ini: i.emRevisao ? null : hora(base.horaInicio), fim: i.emRevisao ? null : hora(base.horaFim)
      });
      itens.push(...fisicosVisiveis.filter(f => f.posicao !== 'ANTES').map(linhaFisico));
      numTreinos++;
    }
    return { titulo: `${nomeDia(d.date)[0].toUpperCase()}${nomeDia(d.date).slice(1)}, ${formataDiaMes(d.date)}`, itens, abrev: abrevDia(d.date) };
  });
  const ordem = (n: string) => ({ ini: 0, escalao: n, grupo: null, tipo: 0, sub: '', fim: 0 });
  return { dias: saida, legenda: [...legenda.values()].sort((a, b) => comparaItens(ordem(a.nome), ordem(b.nome))), numTreinos };
}
