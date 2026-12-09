import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import { Desenhador, DesenhadorCanvas, partilharOuDescarregar } from './desenhador';
import { ClubConfigService } from './club-config.service';
import { SIMBOLO_CLUBE_OMISSAO, contrasteDe, tomEscuro } from '../pages/micro-ciclo/microCicloData';

/** v6 (R172): físico ligado, já em texto ("Físico 17:00–18:00 · antes · Ginásio"), antes ou depois do horário de pista. */
/** v6.3: horas ("17:00–18:00") à parte do resto (" · antes · Ginásio"), para as horas nunca se partirem. */
export interface FisicoPdf { horas: string; resto: string; antes: boolean; }

/** Só os campos que se imprimem: o serviço nunca recebe motivos de ausência, nomes de ausentes nem motivos de rejeição (R100). */
export interface TreinoPdf {
  tipo: 'treino';
  idEquipa: number;
  cor: string;
  horas: string;          // "18:00–19:30" ou "a partir das 18:00"
  equipa: string;         // com o sub-grupo
  tipoTexto: string | null;
  local: string | null;
  /** As observações do treino (as mesmas que o atleta vê); null sem observações. */
  observacoes?: string | null;
  /** v6: físicos ligados (faixa própria dentro do bloco). */
  fisicos: FisicoPdf[];
  /** v6: treino físico sem treino de pista (contorno tracejado e marcador). */
  fisicoAvulso: boolean;
  /** v6.1 (calendário): minutos desde as 00:00; fim null = sem hora de fim (conta 60 min, como no ecrã). */
  ini: number | null;
  fim: number | null;
}

export interface JogoPdf {
  tipo: 'jogo';
  idEquipa: number;
  cor: string;
  hora: string | null;
  casaFora: string;       // "Casa" / "Fora" / "Local por definir"
  adversario: string;
  simbolo: string;        // assets/img/clubes/clube_{id}.png
  equipa: string;
  /** v6.1 (calendário): minutos desde as 00:00, ou null sem hora. */
  ini: number | null;
}

export interface DiaPdf { titulo: string; itens: (TreinoPdf | JogoPdf)[]; /** v9: "seg"… (nome do PNG por dia) */ abrev?: string; }

/**
 * v6.1: o layout acompanha a vista do ecrã. "grelha": 7 colunas; "calendario": 7 colunas com eixo de horas;
 * "lista": dias uns por baixo dos outros, em retrato ("Os meus treinos", "Lista da semana" e "Por dia").
 */
export type ModoPdf = 'grelha' | 'calendario' | 'lista';

// v6.1: o PDF mostra o que está visível no ecrã (filtros e vista), mas nunca escreve os filtros, os estados, quem o gerou
// nem quando. Leva todos os treinos menos os rejeitados e cancelados.
export interface OpcoesPdf {
  titulo: string;         // "Micro Ciclo – semana de 16/11 a 22/11/2026"
  modo: ModoPdf;
  /** Sem treinos no que se exporta: só os jogos e o aviso. */
  semAprovados: boolean;
  dias: DiaPdf[];
  legenda: { nome: string; cor: string }[];
  ficheiroData: string;   // aaaa-mm-dd
  // v9 (Z6–Z9, R269–R274)
  formato?: 'pdf' | 'png';
  /** "Por publicar" (staff, antes da publicação, R274). */
  marca?: string;
  /** Por baixo do título (o nome do atleta em "A minha semana"). */
  subtitulo?: string;
  /** "Gerado em …" no rodapé, sem autor (só o atleta, R270). */
  geradoEm?: boolean;
  /** PNG muito alto: uma imagem por dia (Z8; não em "A minha semana"). */
  dividirPorDia?: boolean;
  /** Nome do ficheiro sem extensão (por omissão microciclo_{clube}_{data}). */
  nomeFicheiro?: string;
}

interface Imagem { dados: string; larg: number; alt: number; /** v9: já descodificada, para o canvas */ el?: CanvasImageSource; }
interface ImagensPdf { logo: Imagem | null; icone: Imagem | null; simbolos: Map<string, Imagem | null>; nomeClube: string; }

/** Uma peça do conteúdo de um treino: linha de texto ou faixa do físico. Medida e desenho usam a mesma lista. */
type Peca =
  | { tipo: 'linha'; texto: string; negrito: boolean; marcador: boolean; h: number; fs: number }
  | { tipo: 'fisico'; linhas: { texto: string; fs: number }[]; h: number };

const MARGEM = 8;
const GAP_COL = 2;
const TOPO_CORPO = 36;
const RODAPE = 10;
const CAB_DIA = 7;
const GAP_BLOCO = 1.5;
const PAD = 1.5;
const FAIXA = 1.2;        // faixa escura à esquerda do bloco
const MM_POR_PT = 0.3528;
const TINTA: [number, number, number] = [24, 32, 49];
const TINTA_2: [number, number, number] = [90, 100, 117];
const TINTA_3: [number, number, number] = [138, 147, 163];
const SUPERFICIE_2: [number, number, number] = [241, 243, 246];
const LINHA: [number, number, number] = [225, 229, 236];

/**
 * PDF do Micro Ciclo (v4, R98–R104; W9, W10): jsPDF a desenhar diretamente (retângulos, texto e addImage), sem html2canvas,
 * para o texto ficar selecionável e pesquisável e os blocos não se partirem entre páginas. Helvetica de base (WinAnsi):
 * as letras portuguesas, o "–" e o "·" estão nessa codificação (confirmado nos bytes gerados pelo jsPDF 3.0.4).
 */
@Injectable({
  providedIn: 'root'
})
export class MicroCicloPdfService {
  // Dimensões da página em uso (A4; paisagem na grelha e no calendário, retrato na lista)
  private L = 297;
  private A = 210;

  constructor(private clubConfigService: ClubConfigService) { }

  /** v9 (Z8): acima de 5 × a largura, a "Semana do clube" e o PNG do staff saem uma imagem por dia. */
  private static readonly RACIO_MAX = 5;
  /** v9: em PNG não há páginas: uma tira contínua (as quebras de página não se aplicam). */
  private semPaginas = false;

  /**
   * Exporta em PDF (por omissão) ou PNG (v9, Z6): o mesmo modelo e as mesmas funções de desenho, sobre um Desenhador.
   * Devolve quantos ficheiros saíram (o PNG grande sai um por dia, Z8).
   */
  async exportar(o: OpcoesPdf): Promise<{ ficheiros: number; porDia: boolean }> {
    const clube = this.clubConfigService.getCurrentClubConfig();
    const cache = new Map<string, Promise<Imagem | null>>();
    const imagem = (url: string) => {
      if (!cache.has(url)) { cache.set(url, this.carregaImagem(url)); }
      return cache.get(url)!;
    };

    // Imagens primeiro (são assíncronas); o desenho depois é síncrono
    const logo = await imagem(clube.logoPath);
    const icone = await this.carregaIconeSM();
    const simbolos = new Map<string, Imagem | null>();
    for (const d of o.dias) {
      for (const it of d.itens) {
        if (it.tipo === 'jogo' && !simbolos.has(it.simbolo)) { simbolos.set(it.simbolo, await imagem(it.simbolo)); }
      }
    }
    const nome = (v: string) => (v || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    const base = o.nomeFicheiro ?? `microciclo_${nome(clube.name)}_${o.ficheiroData}`;
    const imagens = { logo, icone, simbolos, nomeClube: clube.name };

    if (o.formato === 'png') { return this.exportarPng(o, imagens, base); }

    this.semPaginas = false;
    const retrato = o.modo === 'lista';
    this.L = retrato ? 210 : 297;
    this.A = retrato ? 297 : 210;
    const pdf = new jsPDF(retrato ? 'portrait' : 'landscape', 'mm', 'a4');
    pdf.setFont('helvetica', 'normal');
    this.desenhar(pdf as unknown as Desenhador, o, imagens, () => pdf.addPage('a4', retrato ? 'portrait' : 'landscape'), true);
    // Partilhar no telemóvel, descarregar no computador: decide só partilharOuDescarregar (staff e atleta)
    await partilharOuDescarregar([{ nome: base + '.pdf', blob: pdf.output('blob') }], o.titulo);
    return { ficheiros: 1, porDia: false };
  }

  /** O desenho todo (corpo e, se pedido, o rodapé), igual para o PDF e para o PNG. */
  private desenhar(pdf: Desenhador, o: OpcoesPdf, img: ImagensPdf, novaPagina: () => void, comRodape: boolean): void {
    pdf.setFont('helvetica', 'normal');
    const cab = (continuacao: boolean) => this.cabecalho(pdf, o, img.nomeClube, img.logo, continuacao);
    if (o.modo === 'lista') {
      this.desenhaLista(pdf, o, img.simbolos, cab, novaPagina);
    } else if (o.modo === 'calendario') {
      this.desenhaCalendario(pdf, o, img.simbolos, cab, novaPagina);
    } else {
      this.desenhaGrelha(pdf, o, img.simbolos, cab, novaPagina);
    }
    if (!comRodape) { return; }

    // Rodapé: ícone e "SM - Sports Manager" à esquerda, "Página X de Y" à direita (sem autor, v6.1)
    const total = pdf.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      pdf.setPage(p);
      const yR = this.A - 4;
      pdf.setDrawColor(...LINHA);
      pdf.setLineWidth(0.2);
      pdf.line(MARGEM, this.A - RODAPE + 2, this.L - MARGEM, this.A - RODAPE + 2);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(...TINTA_2);
      // v5 (R133, W9): o ícone recortado como no login (faixa central 2:1) e "SM - Sports Manager"
      let xR = MARGEM;
      if (img.icone) { pdf.addImage(img.icone.dados, 'PNG', MARGEM, yR - 3.6, 9, 4.5); xR += 10.5; }
      pdf.text('SM - Sports Manager', xR, yR);
      // v9 (R270): só na exportação do atleta, a data (nunca quem)
      if (o.geradoEm) {
        const a = new Date();
        const dd = (n: number) => String(n).padStart(2, '0');
        pdf.text(`Gerado em ${dd(a.getDate())}/${dd(a.getMonth() + 1)}/${a.getFullYear()} ${dd(a.getHours())}:${dd(a.getMinutes())}`,
          this.L / 2, yR, { align: 'center' });
      }
      if (total > 1 || !this.semPaginas) { pdf.text(`Página ${p} de ${total}`, this.L - MARGEM, yR, { align: 'right' }); }
    }
  }

  /**
   * PNG (Z6, Z8): mede a altura com um Desenhador que não desenha, cria o canvas com essa altura e desenha de novo.
   * Largura: 1080 px na lista; 1754 px (A4 paisagem a 150 dpi) na grelha e no calendário.
   */
  private async exportarPng(o: OpcoesPdf, img: ImagensPdf, base: string): Promise<{ ficheiros: number; porDia: boolean }> {
    for (const i of [img.logo, img.icone, ...img.simbolos.values()]) { if (i?.el) { DesenhadorCanvas.registarImagem(i.dados, i.el); } }
    const umaImagem = (opcoes: OpcoesPdf): HTMLCanvasElement => {
      const retrato = opcoes.modo === 'lista';
      this.semPaginas = true;
      this.L = retrato ? 210 : 297;
      const larguraPx = retrato ? 1080 : 1754;
      const escala = larguraPx / this.L;
      // 1.ª passagem: só medir (altura "infinita", sem quebras)
      this.A = 100000;
      const medidor = new DesenhadorCanvas(document.createElement('canvas').getContext('2d')!, escala, true);
      this.desenhar(medidor, opcoes, img, () => { }, false);
      this.A = Math.ceil(medidor.maxY + RODAPE + 4);
      const canvas = document.createElement('canvas');
      canvas.width = larguraPx;
      canvas.height = Math.ceil(this.A * escala);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      this.desenhar(new DesenhadorCanvas(ctx, escala), opcoes, img, () => { }, true);
      return canvas;
    };
    const blob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, falha) =>
      c.toBlob(b => b ? ok(b) : falha(new Error('toBlob falhou')), 'image/png'));

    try {
      const inteira = umaImagem(o);
      const grande = inteira.height > MicroCicloPdfService.RACIO_MAX * inteira.width;
      if (!grande || !o.dividirPorDia) {
        await partilharOuDescarregar([{ nome: base + '.png', blob: await blob(inteira) }], o.titulo);
        return { ficheiros: 1, porDia: false };
      }
      // Z8: uma imagem por dia (em lista), só os dias com itens
      const ficheiros: { nome: string; blob: Blob }[] = [];
      for (const d of o.dias.filter(x => x.itens.length > 0)) {
        const c = umaImagem({ ...o, modo: 'lista', dias: [d] });
        ficheiros.push({ nome: `${base}-${(d.abrev ?? d.titulo.slice(0, 3)).toLowerCase()}.png`, blob: await blob(c) });
      }
      await partilharOuDescarregar(ficheiros, o.titulo);
      return { ficheiros: ficheiros.length, porDia: true };
    } finally {
      this.semPaginas = false;
    }
  }

  // --- Grelha (7 colunas, blocos empilhados por dia) --------------------------------------------------
  private desenhaGrelha(pdf: Desenhador, o: OpcoesPdf, simbolos: Map<string, Imagem | null>, cab: (c: boolean) => void,
    novaPagina: () => void): void {
    const colL = this.larguraColuna();
    const corpoA = this.semPaginas ? Infinity : this.A - TOPO_CORPO - RODAPE - CAB_DIA - 2;
    const medir = (fs: number) => o.dias.map(d => d.itens.map(it => this.altura(pdf, it, colL, fs)));

    // Tipo de letra: de 8 a 6 pt até caber; se nem a 6 couber, continua noutra página (sem partir blocos)
    let fs = 8;
    let alturas = medir(fs);
    while (fs > 6 && Math.max(0, ...alturas.map(a => a.reduce((s, h) => s + h + GAP_BLOCO, 0))) > corpoA) {
      fs--;
      alturas = medir(fs);
    }
    const paginaDe: number[][] = alturas.map(lista => {
      let pag = 0;
      let usado = 0;
      return lista.map(h => {
        if (usado > 0 && usado + h > corpoA) { pag++; usado = 0; }
        usado += h + GAP_BLOCO;
        return pag;
      });
    });
    const paginas = Math.max(1, ...paginaDe.flat().map(p => p + 1));

    for (let p = 0; p < paginas; p++) {
      if (p > 0) { novaPagina(); }
      cab(p > 0);
      o.dias.forEach((d, i) => {
        const x = MARGEM + i * (colL + GAP_COL);
        this.cabecalhoDia(pdf, d.titulo + (p > 0 ? ' (cont.)' : ''), x, TOPO_CORPO, colL);
        let y = TOPO_CORPO + CAB_DIA + 2;
        if (p === 0 && d.itens.length === 0) { this.semTreinos(pdf, o, x, y + 3, colL, fs); }
        d.itens.forEach((it, k) => {
          if (paginaDe[i][k] !== p) { return; }
          const h = alturas[i][k];
          this.bloco(pdf, it, x, y, colL, h, fs, simbolos);
          y += h + GAP_BLOCO;
        });
      });
    }
  }

  // --- Calendário (7 colunas com eixo de horas; sobrepostos lado a lado, como no ecrã) ------------------
  // v6.3: a escala já não é uma só. O eixo tem fatias de 15 min com altura própria: as fatias com treinos crescem até o
  // conteúdo de cada bloco caber inteiro; as vazias encolhem. Cada faixa tem pelo menos a largura de "18:00–19:30";
  // com mais sobreposições do que faixas, o grupo empilha-se (por ordem de início) no seu intervalo.
  private desenhaCalendario(pdf: Desenhador, o: OpcoesPdf, simbolos: Map<string, Imagem | null>, cab: (c: boolean) => void,
    novaPagina: () => void): void {
    const fs = 7;
    const colL = this.larguraColuna();
    const GAP_FAIXA = 0.8;
    const FATIA = 15;
    interface Pos { it: TreinoPdf | JogoPdf; ini: number; fim: number; faixa: number; faixas: number; }
    // Unidade = um bloco (ou um grupo empilhado), com o intervalo que ocupa no eixo e a altura de que precisa
    interface Unidade {
      ini: number; fim: number; precisa: number;
      blocos: { it: TreinoPdf | JogoPdf; dx: number; dy: number; w: number; h: number | null }[];
    }

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(fs);
    const larguraMin = pdf.getTextWidth('00:00–00:00') + FAIXA + 2 * PAD + 1;
    const maxFaixas = Math.max(1, Math.floor((colL + GAP_FAIXA) / (larguraMin + GAP_FAIXA)));

    const unidadesDias: Unidade[][] = o.dias.map(d => {
      const lista: Pos[] = d.itens.filter(it => it.ini !== null).map(it => {
        const ini = it.ini!;
        const fim = it.tipo === 'jogo' ? ini + 90 : (it.fim !== null && it.fim > ini ? it.fim : ini + 60);
        return { it, ini, fim, faixa: 0, faixas: 1 };
      });
      // Faixas (o mesmo algoritmo do calendario-semana): grupos que se tocam, primeira faixa livre
      const grupos: Pos[][] = [];
      let grupo: Pos[] = [];
      let fimGrupo = -1;
      const fecha = () => {
        const n = Math.max(1, ...grupo.map(b => b.faixa + 1));
        grupo.forEach(b => b.faixas = n);
        grupos.push(grupo);
      };
      for (const b of lista) {
        if (b.ini >= fimGrupo && grupo.length) { fecha(); grupo = []; }
        const ocupadas = grupo.filter(g => g.fim > b.ini).map(g => g.faixa);
        let f = 0;
        while (ocupadas.includes(f)) { f++; }
        b.faixa = f;
        grupo.push(b);
        fimGrupo = Math.max(fimGrupo, b.fim);
      }
      if (grupo.length) { fecha(); }
      return grupos.flatMap((g): Unidade[] => {
        const n = g[0].faixas;
        if (n <= maxFaixas) {
          const w = colL / n - (n > 1 ? GAP_FAIXA : 0);
          return g.map(b => ({
            ini: b.ini, fim: b.fim, precisa: this.altura(pdf, b.it, w, fs),
            blocos: [{ it: b.it, dx: b.faixa * (colL / n), dy: 0, w, h: null }]
          }));
        }
        // Empilhado: maxFaixas colunas, cada bloco na coluna mais baixa (por ordem de início)
        const w = colL / maxFaixas - (maxFaixas > 1 ? GAP_FAIXA : 0);
        const alturas: number[] = new Array(maxFaixas).fill(0);
        const blocos = g.map(b => {
          const h = this.altura(pdf, b.it, w, fs);
          const c = alturas.indexOf(Math.min(...alturas));
          const bloco = { it: b.it, dx: c * (colL / maxFaixas), dy: alturas[c], w, h };
          alturas[c] += h + GAP_BLOCO;
          return bloco;
        });
        return [{
          ini: Math.min(...g.map(b => b.ini)), fim: Math.max(...g.map(b => b.fim)),
          precisa: Math.max(...alturas) - GAP_BLOCO, blocos
        }];
      });
    });
    // Jogos sem hora: não têm lugar no eixo; ficam por cima, logo abaixo do cabeçalho do dia
    const semHora = o.dias.map(d => d.itens.filter(it => it.ini === null));
    const faixaTopo = Math.max(0, ...semHora.map(l => l.reduce((s, it) => s + this.altura(pdf, it, colL, fs) + GAP_BLOCO, 0)));
    const unidades = unidadesDias.flat();

    // Fatias de 15 min: 0,3 mm/min com treinos e 0,1 mm/min vazias; depois cada unidade estica as suas até caber
    let janelaIni = 17 * 60;
    let janelaFim = 22 * 60;
    if (unidades.length) {
      janelaIni = Math.max(0, Math.floor((Math.min(...unidades.map(u => u.ini)) - 30) / 60) * 60);
      janelaFim = Math.min(24 * 60, Math.ceil((Math.max(...unidades.map(u => u.fim)) + 30) / 60) * 60);
    }
    const nFatias = Math.max(1, Math.ceil((janelaFim - janelaIni) / FATIA));
    const fatia = (m: number, cima: boolean) =>
      Math.max(0, Math.min(nFatias, (cima ? Math.ceil : Math.floor)((m - janelaIni) / FATIA)));
    const k0De = (u: Unidade) => fatia(u.ini, false);
    const k1De = (u: Unidade) => Math.max(k0De(u) + 1, fatia(u.fim, true));
    const H = Array.from({ length: nFatias }, (_, k) => {
      const m = janelaIni + k * FATIA;
      return unidades.some(u => u.ini < m + FATIA && u.fim > m) ? 0.3 * FATIA : 0.1 * FATIA;
    });
    [...unidades].sort((a, b) => (a.fim - a.ini) - (b.fim - b.ini)).forEach(u => {
      const a = k0De(u);
      const b = k1De(u);
      const tem = H.slice(a, b).reduce((s, h) => s + h, 0);
      if (tem < u.precisa) { for (let k = a; k < b; k++) { H[k] += (u.precisa - tem) / (b - a); } }
    });
    const Y = [0];
    H.forEach(h => Y.push(Y[Y.length - 1] + h));

    // Páginas: cortes só em limites de fatia que nenhuma unidade atravessa
    const disponivelTotal = this.semPaginas ? Infinity : this.A - TOPO_CORPO - RODAPE - CAB_DIA - 4;
    const atravessa = (k: number) => unidades.some(u => k0De(u) < k && k1De(u) > k);
    const cortes: [number, number][] = [];
    let inicio = 0;
    while (inicio < nFatias) {
      const disponivel = disponivelTotal - (cortes.length === 0 ? faixaTopo : 0);
      let fim = inicio + 1;
      let melhor = -1;
      while (fim <= nFatias && Y[fim] - Y[inicio] <= disponivel) {
        if (fim === nFatias || !atravessa(fim)) { melhor = fim; }
        fim++;
      }
      // shortcut: uma unidade mais alta do que a página não tem corte possível; corta onde a página acaba (fica truncada)
      const termo = melhor > inicio ? melhor : Math.max(inicio + 1, fim - 1);
      cortes.push([inicio, termo]);
      inicio = termo;
    }

    cortes.forEach(([a, b], p) => {
      if (p > 0) { novaPagina(); }
      cab(p > 0);
      const topoGrelha = TOPO_CORPO + CAB_DIA + 2 + (p === 0 ? faixaTopo : 0);
      const fundo = this.A - RODAPE - 1;
      const yDe = (k: number) => topoGrelha + Y[k] - Y[a];
      // Linhas de hora, com a etiqueta dentro da primeira coluna (como no ecrã)
      pdf.setLineWidth(0.15);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.5);
      for (let k = a; k <= b; k++) {
        const m = janelaIni + k * FATIA;
        if (m % 60 !== 0) { continue; }
        pdf.setDrawColor(...LINHA);
        pdf.line(MARGEM, yDe(k), this.L - MARGEM, yDe(k));
        pdf.setTextColor(...TINTA_3);
        pdf.text(`${Math.floor(m / 60)}h`, MARGEM + 0.5, yDe(k) - 0.5);
      }
      o.dias.forEach((d, i) => {
        const x = MARGEM + i * (colL + GAP_COL);
        this.cabecalhoDia(pdf, d.titulo + (p > 0 ? ' (cont.)' : ''), x, TOPO_CORPO, colL);
        if (p === 0) {
          let y = TOPO_CORPO + CAB_DIA + 2;
          if (d.itens.length === 0) { this.semTreinos(pdf, o, x, y + 3, colL, fs); }
          semHora[i].forEach(it => {
            const h = this.altura(pdf, it, colL, fs);
            this.bloco(pdf, it, x, y, colL, h, fs, simbolos);
            y += h + GAP_BLOCO;
          });
        }
        unidadesDias[i].filter(u => k0De(u) >= a && k0De(u) < b).forEach(u => {
          const y = yDe(k0De(u));
          const alto = Math.min(fundo, yDe(Math.min(k1De(u), b))) - y;
          u.blocos.forEach(bl =>
            this.bloco(pdf, bl.it, x + bl.dx, y + bl.dy, bl.w, Math.min(bl.h ?? alto, fundo - y - bl.dy), fs, simbolos));
        });
      });
    });
  }

  // --- Lista (retrato; um dia por baixo do outro, uma linha por treino) --------------------------------
  private desenhaLista(pdf: Desenhador, o: OpcoesPdf, simbolos: Map<string, Imagem | null>, cab: (c: boolean) => void,
    novaPagina: () => void): void {
    const fs = 9;
    const largura = this.L - 2 * MARGEM;
    const fundo = this.semPaginas ? Infinity : this.A - RODAPE - 2;
    const lh = this.linhaMm(fs);
    let y = TOPO_CORPO;
    cab(false);
    const quebra = () => { novaPagina(); cab(true); y = TOPO_CORPO; };
    for (const d of o.dias) {
      const alturas = d.itens.map(it => this.alturaLinhaLista(pdf, it, largura, fs));
      const primeira = alturas.length ? alturas[0] : lh + 2;
      if (y > TOPO_CORPO && y + CAB_DIA + 1 + primeira > fundo) { quebra(); }
      this.cabecalhoDia(pdf, d.titulo, MARGEM, y, largura);
      y += CAB_DIA + 1;
      if (d.itens.length === 0) {
        this.semTreinos(pdf, o, MARGEM, y + lh * 0.8, largura, fs);
        y += lh + 3;
        continue;
      }
      d.itens.forEach((it, k) => {
        if (y + alturas[k] > fundo) {
          quebra();
          this.cabecalhoDia(pdf, d.titulo + ' (cont.)', MARGEM, y, largura);
          y += CAB_DIA + 1;
        }
        this.linhaLista(pdf, it, MARGEM, y, largura, alturas[k], fs, simbolos);
        y += alturas[k] + 1;
      });
      y += 3;
    }
  }

  private readonly LISTA_HORA = 30; // largura da coluna das horas, na cor da equipa

  private alturaLinhaLista(pdf: Desenhador, it: TreinoPdf | JogoPdf, w: number, fs: number): number {
    const lh = this.linhaMm(fs);
    pdf.setFontSize(fs);
    if (it.tipo === 'jogo') {
      const adv = (pdf.splitTextToSize(it.adversario, w - this.LISTA_HORA - 2 * PAD - 8) as string[]).length;
      return Math.max(7, adv * lh) + lh + 2 * PAD;
    }
    const esq = (pdf.splitTextToSize(it.horas, this.LISTA_HORA - 2 * PAD) as string[]).length * lh;
    const dir = this.pecasTreino(pdf, this.paraLista(it), w - this.LISTA_HORA - 2 * PAD, fs).reduce((s, p) => s + p.h, 0);
    return Math.max(esq, dir) + 2 * PAD;
  }

  /** Na lista, o horário vai na coluna da esquerda; à direita ficam a equipa, o tipo e o local numa só linha. */
  private paraLista(t: TreinoPdf): TreinoPdf {
    return { ...t, horas: '', tipoTexto: [t.tipoTexto, t.local].filter(v => !!v).join(', ') || null, local: null };
  }

  private linhaLista(pdf: Desenhador, it: TreinoPdf | JogoPdf, x: number, y: number, w: number, h: number, fs: number,
    simbolos: Map<string, Imagem | null>): void {
    const lh = this.linhaMm(fs);
    const escuro = this.rgb(tomEscuro(it.cor));
    // Coluna das horas na cor da equipa (texto no contraste), o resto em branco com contorno claro
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(...LINHA);
    pdf.setLineWidth(0.25);
    pdf.rect(x, y, w, h, 'FD');
    pdf.setFillColor(...this.rgb(it.cor));
    pdf.rect(x, y, this.LISTA_HORA, h, 'F');
    pdf.setFillColor(...escuro);
    pdf.rect(x, y, FAIXA, h, 'F');
    const txt = this.rgb(contrasteDe(it.cor));
    const xd = x + this.LISTA_HORA + PAD;
    const wd = w - this.LISTA_HORA - 2 * PAD;
    pdf.setFontSize(fs);
    pdf.setTextColor(...txt);
    pdf.setFont('helvetica', 'bold');
    if (it.tipo === 'jogo') {
      pdf.text(pdf.splitTextToSize(`Jogo ${it.hora || 'hora a definir'}`, this.LISTA_HORA - 2 * PAD) as string[],
        x + FAIXA + PAD, y + PAD + lh * 0.8);
      const simbolo = simbolos.get(it.simbolo) ?? null;
      let xa = xd;
      if (simbolo) { this.simbolo(pdf, simbolo, xd, y + PAD, 6); xa += 8; }
      pdf.setTextColor(...TINTA);
      const adv = pdf.splitTextToSize(it.adversario, wd - (simbolo ? 8 : 0)) as string[];
      adv.forEach((l, i) => pdf.text(l, xa, y + PAD + lh * (i + 0.8)));
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(...TINTA_2);
      pdf.text(`${it.equipa}, ${it.casaFora}`, xd, y + PAD + Math.max(7, adv.length * lh) + lh * 0.8, { maxWidth: wd });
      return;
    }
    (pdf.splitTextToSize(it.horas, this.LISTA_HORA - 2 * PAD) as string[])
      .forEach((l, i) => pdf.text(l, x + FAIXA + PAD, y + PAD + lh * (i + 0.8)));
    if (it.fisicoAvulso) { this.contornoAvulso(pdf, x, y, w, h, escuro); }
    this.desenhaPecas(pdf, this.pecasTreino(pdf, this.paraLista(it), wd, fs), xd, y + PAD, wd, fs, TINTA, escuro, x + this.LISTA_HORA, x + w - 0.15);
  }

  // --- Blocos (grelha e calendário) -----------------------------------------------------------------
  private larguraColuna(): number { return (this.L - 2 * MARGEM - 6 * GAP_COL) / 7; }
  private linhaMm(fs: number): number { return fs * MM_POR_PT * 1.2; }

  /**
   * As peças de um treino, pela ordem em que se desenham: os físicos "antes", o horário (a negrito), a equipa, o tipo
   * (com o marcador no físico avulso), o local e os outros físicos. Cada físico é uma faixa própria, com o marcador.
   */
  private pecasTreino(pdf: Desenhador, t: TreinoPdf, larg: number, fs: number): Peca[] {
    const lh = this.linhaMm(fs);
    pdf.setFontSize(fs);
    // v6.3: as horas nunca se partem: ficam numa linha própria e, se nem assim couberem, a letra dessa linha encolhe
    const atomica = (texto: string, largura: number, negrito: boolean): number => {
      pdf.setFont('helvetica', negrito ? 'bold' : 'normal');
      pdf.setFontSize(fs);
      const w = pdf.getTextWidth(texto);
      return w <= largura ? fs : Math.max(4.5, fs * largura / w);
    };
    const fisico = (f: FisicoPdf): Peca => {
      const largura = larg - 2 * 0.8 - this.larguraMarcador(fs) - 0.8;
      const inteiro = 'Físico ' + f.horas;
      const linhas: { texto: string; fs: number }[] = [];
      if (atomica(inteiro + f.resto, largura, true) === fs) {
        linhas.push({ texto: inteiro + f.resto, fs });
      } else {
        if (atomica(inteiro, largura, true) === fs) {
          linhas.push({ texto: inteiro, fs });
        } else {
          linhas.push({ texto: 'Físico', fs }, { texto: f.horas, fs: atomica(f.horas, largura, true) });
        }
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(fs);
        const resto = f.resto.replace(/^ · /, '· ');
        if (resto) { (pdf.splitTextToSize(resto, largura) as string[]).forEach(l => linhas.push({ texto: l, fs })); }
      }
      return { tipo: 'fisico', linhas, h: linhas.length * lh + 1.2 + 0.8 };
    };
    const linhas = (texto: string | null, negrito: boolean, marcador = false): Peca[] => {
      if (!texto) { return []; }
      pdf.setFont('helvetica', negrito ? 'bold' : 'normal');
      pdf.setFontSize(fs);
      const larguraTexto = larg - (marcador ? this.larguraMarcador(fs) + 0.8 : 0);
      return (pdf.splitTextToSize(texto, larguraTexto) as string[])
        .map((l, i): Peca => ({ tipo: 'linha', texto: l, negrito, marcador: marcador && i === 0, h: lh, fs }));
    };
    const horas: Peca[] = t.horas ? [{ tipo: 'linha', texto: t.horas, negrito: true, marcador: false, h: lh, fs: atomica(t.horas, larg, true) }] : [];
    const pecas = [
      ...t.fisicos.filter(f => f.antes).map(fisico),
      ...horas,
      ...linhas(t.equipa, !t.horas),
      ...linhas(t.tipoTexto, false, t.fisicoAvulso),
      ...linhas(t.local, false),
      ...linhas(t.observacoes ? 'Obs.: ' + t.observacoes.replace(/\s+/g, ' ').trim() : null, false),
      ...t.fisicos.filter(f => !f.antes).map(fisico)
    ];
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(fs);
    return pecas;
  }

  private alturaJogo(pdf: Desenhador, j: JogoPdf, w: number, fs: number): number {
    const lh = this.linhaMm(fs);
    const l = this.linhasJogo(pdf, j, w - 2 * PAD - 1, fs);
    return (l.cab.length + l.equipa.length) * lh + Math.max(6, l.adv.length * lh) + 3 * PAD + 1;
  }

  private altura(pdf: Desenhador, it: TreinoPdf | JogoPdf, w: number, fs: number): number {
    if (it.tipo === 'jogo') { return this.alturaJogo(pdf, it, w, fs); }
    return this.pecasTreino(pdf, it, w - FAIXA - 2 * PAD, fs).reduce((s, p) => s + p.h, 0) + 2 * PAD;
  }

  private linhasJogo(pdf: Desenhador, j: JogoPdf, larg: number, fs: number): { cab: string[]; adv: string[]; equipa: string[] } {
    pdf.setFontSize(fs);
    return {
      cab: pdf.splitTextToSize(`Jogo ${j.hora || 'hora a definir'}, ${j.casaFora}`, larg) as string[],
      adv: pdf.splitTextToSize(j.adversario, larg - 7) as string[],
      equipa: pdf.splitTextToSize(j.equipa, larg) as string[]
    };
  }

  private bloco(pdf: Desenhador, it: TreinoPdf | JogoPdf, x: number, y: number, w: number, h: number, fs: number,
    simbolos: Map<string, Imagem | null>): void {
    if (it.tipo === 'treino') { this.blocoTreino(pdf, it, x, y, w, h, fs); } else { this.blocoJogo(pdf, it, x, y, w, h, fs, simbolos.get(it.simbolo) ?? null); }
  }

  // --- Desenho --------------------------------------------------------------------------------------
  private rgb(hex: string): [number, number, number] {
    const h = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#475569';
    return [1, 3, 5].map(i => parseInt(h.substring(i, i + 2), 16)) as [number, number, number];
  }

  private blocoTreino(pdf: Desenhador, t: TreinoPdf, x: number, y: number, w: number, h: number, fs: number): void {
    // v5 (R132): fundo na cor escolhida, faixa e bordo escuros, texto no contraste (v5.1)
    const escuro = this.rgb(tomEscuro(t.cor));
    pdf.setFillColor(...this.rgb(t.cor));
    pdf.setDrawColor(...escuro);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(x, y, w, h, 1, 1, 'FD');
    pdf.setFillColor(...escuro);
    pdf.rect(x, y, FAIXA, h, 'F');
    if (t.fisicoAvulso) { this.contornoAvulso(pdf, x, y, w, h, escuro); }
    const larg = w - FAIXA - 2 * PAD;
    this.desenhaPecas(pdf, this.pecasTreino(pdf, t, larg, fs), x + FAIXA + PAD, y + PAD, larg, fs, this.rgb(contrasteDe(t.cor)), escuro,
      x + FAIXA, x + w - 0.15);
  }

  /**
   * Desenha as peças de cima para baixo: linhas no texto dado e faixas do físico. v6.2: a faixa do físico vai de x0 a x1
   * (de bordo a bordo, encostada à faixa escura da equipa, como um "agrafo"), em branco, com traços tracejados no tom
   * escuro da equipa por cima e por baixo, marcador de haltere no tom escuro e texto escuro.
   */
  private desenhaPecas(pdf: Desenhador, pecas: Peca[], x: number, y: number, larg: number, fs: number,
    texto: [number, number, number], escuro: [number, number, number], x0: number, x1: number): void {
    const lh = this.linhaMm(fs);
    pdf.setFontSize(fs);
    for (const p of pecas) {
      if (p.tipo === 'linha') {
        pdf.setFont('helvetica', p.negrito ? 'bold' : 'normal');
        pdf.setTextColor(...texto);
        let xt = x;
        if (p.marcador) { this.marcador(pdf, x, y + lh * 0.5, fs, texto); xt += this.larguraMarcador(fs) + 0.8; }
        pdf.setFontSize(p.fs);
        pdf.text(p.texto, xt, y + lh * 0.8);
        pdf.setFontSize(fs);
      } else {
        const fy = y + 0.4;
        const fh = p.h - 0.8;
        pdf.setFillColor(255, 255, 255);
        pdf.rect(x0, fy, x1 - x0, fh, 'F');
        pdf.setDrawColor(...escuro);
        pdf.setLineWidth(0.25);
        pdf.setLineDashPattern([0.8, 0.5], 0);
        pdf.line(x0, fy, x1, fy);
        pdf.line(x0, fy + fh, x1, fy + fh);
        pdf.setLineDashPattern([], 0);
        this.marcador(pdf, x + 0.8, fy + 0.6 + lh * 0.5, fs, escuro);
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(...TINTA);
        const xt = x + 0.8 + this.larguraMarcador(fs) + 0.8;
        p.linhas.forEach((l, i) => { pdf.setFontSize(l.fs); pdf.text(l.texto, xt, fy + 0.6 + lh * (i + 0.8)); });
        pdf.setFontSize(fs);
      }
      y += p.h;
    }
    pdf.setFont('helvetica', 'normal');
  }

  private larguraMarcador(fs: number): number { return fs * 0.32; }

  /** Marcador do físico: um haltere desenhado (barra e dois discos), já que o PDF não tem os ícones da aplicação. */
  private marcador(pdf: Desenhador, x: number, yCentro: number, fs: number, cor: [number, number, number]): void {
    const w = this.larguraMarcador(fs);
    const disco = w * 0.22;
    const alt = fs * 0.2;
    pdf.setFillColor(...cor);
    pdf.rect(x, yCentro - alt * 0.12, w, alt * 0.24, 'F');
    pdf.rect(x + w * 0.06, yCentro - alt / 2, disco, alt, 'F');
    pdf.rect(x + w * 0.94 - disco, yCentro - alt / 2, disco, alt, 'F');
  }

  /** Físico avulso: contorno tracejado por dentro do bloco, além do marcador no tipo (não depende só da cor). */
  private contornoAvulso(pdf: Desenhador, x: number, y: number, w: number, h: number, escuro: [number, number, number]): void {
    pdf.setDrawColor(...escuro);
    pdf.setLineWidth(0.35);
    pdf.setLineDashPattern([1.2, 0.8], 0);
    pdf.roundedRect(x + FAIXA + 0.5, y + 0.5, w - FAIXA - 1, h - 1, 0.6, 0.6, 'S');
    pdf.setLineDashPattern([], 0);
  }

  private blocoJogo(pdf: Desenhador, j: JogoPdf, x: number, y: number, w: number, h: number, fs: number, simbolo: Imagem | null): void {
    const cor = this.rgb(tomEscuro(j.cor));
    const fundoCab = this.rgb(j.cor);
    const txtCab = this.rgb(contrasteDe(j.cor));
    const lh = this.linhaMm(fs);
    const larg = w - 2 * PAD - 1;
    const l = this.linhasJogo(pdf, j, larg, fs);
    // Contorno duplo na cor da equipa e faixa de cima cheia
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(...cor);
    pdf.setLineWidth(0.5);
    pdf.rect(x, y, w, h, 'FD');
    pdf.setLineWidth(0.25);
    pdf.rect(x + 0.9, y + 0.9, w - 1.8, h - 1.8, 'S');
    const cabA = l.cab.length * lh + PAD;
    pdf.setFillColor(...fundoCab);
    pdf.rect(x + 0.9, y + 0.9, w - 1.8, cabA, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(fs);
    pdf.setTextColor(...txtCab);
    l.cab.forEach((t, i) => pdf.text(t, x + PAD + 0.5, y + 0.9 + lh * (i + 1) - lh * 0.15));
    let yy = y + 0.9 + cabA + PAD;
    if (simbolo) { this.simbolo(pdf, simbolo, x + PAD + 0.5, yy, 5.5); }
    pdf.setTextColor(...TINTA);
    pdf.setFont('helvetica', 'bold');
    l.adv.forEach((t, i) => pdf.text(t, x + PAD + (simbolo ? 7 : 0.5), yy + lh * (i + 1) - lh * 0.15));
    yy += Math.max(6, l.adv.length * lh) + 0.5;
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(...TINTA_2);
    l.equipa.forEach((t, i) => pdf.text(t, x + PAD + 0.5, yy + lh * (i + 1) - lh * 0.4));
  }

  private simbolo(pdf: Desenhador, s: Imagem, x: number, y: number, lado: number): void {
    const r = s.larg / s.alt;
    pdf.addImage(s.dados, 'PNG', x, y, r >= 1 ? lado : lado * r, r >= 1 ? lado / r : lado);
  }

  private cabecalhoDia(pdf: Desenhador, titulo: string, x: number, y: number, w: number): void {
    pdf.setFillColor(...SUPERFICIE_2);
    pdf.rect(x, y, w, CAB_DIA, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(...TINTA);
    pdf.text(titulo, x + PAD, y + 4.8, { maxWidth: w - 2 * PAD });
  }

  private semTreinos(pdf: Desenhador, o: OpcoesPdf, x: number, y: number, w: number, fs: number): void {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(fs);
    pdf.setTextColor(...TINTA_3);
    pdf.text('Sem treinos', x + PAD, y, { maxWidth: w - 2 * PAD });
  }

  private cabecalho(pdf: Desenhador, o: OpcoesPdf, nomeClube: string, logo: Imagem | null, continuacao: boolean): void {
    let xTexto = MARGEM;
    if (logo) {
      // 14 mm de altura, no máximo 30 mm de largura, sem deformar
      const r = logo.larg / logo.alt;
      const larg = Math.min(30, 14 * r);
      pdf.addImage(logo.dados, 'PNG', MARGEM, MARGEM, larg, larg / r);
      xTexto = MARGEM + larg + 4;
    }
    const retrato = this.L === 210; // v9: pela largura (no PNG a altura é a da imagem)
    // Em retrato, a legenda vai por baixo do título; em paisagem, à direita
    const larguraTitulo = retrato ? this.L - MARGEM - xTexto : this.L / 2 + 16 - xTexto;
    pdf.setTextColor(...TINTA);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.text(nomeClube, xTexto, MARGEM + 5, { maxWidth: larguraTitulo });
    pdf.setFontSize(retrato ? 10 : 11);
    pdf.text(o.titulo + (continuacao ? ' (continuação)' : ''), xTexto, MARGEM + 11, { maxWidth: larguraTitulo });
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(...TINTA_2);
    // v9: o subtítulo (o nome do atleta em "A minha semana") e a marca "RASCUNHO", na linha seguinte ao título
    let xLinha = xTexto;
    if (o.subtitulo) {
      pdf.setFontSize(9);
      pdf.text(o.subtitulo, xLinha, MARGEM + 16, { maxWidth: larguraTitulo });
      xLinha += pdf.getTextWidth(o.subtitulo) + 4;
    }
    if (o.marca) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      const w = pdf.getTextWidth(o.marca) + 4;
      pdf.setFillColor(254, 243, 199);
      pdf.setDrawColor(180, 83, 9);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(xLinha, MARGEM + 12.8, w, 4.4, 1.2, 1.2, 'FD');
      pdf.setTextColor(146, 64, 14);
      pdf.text(o.marca, xLinha + 2, MARGEM + 16);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(...TINTA_2);
    }
    pdf.setFontSize(8.5);
    if (o.semAprovados && !retrato && !o.subtitulo && !o.marca) { pdf.text('Sem treinos para mostrar.', xTexto, MARGEM + 16); }

    // Legenda das equipas presentes (amostra de cor + nome)
    const lx0 = retrato ? xTexto : this.L / 2 + 20;
    let lx = lx0;
    let ly = retrato ? MARGEM + (o.subtitulo || o.marca ? 21.5 : 17) : MARGEM + 4;
    pdf.setFontSize(8);
    for (const e of o.legenda) {
      const w = 4 + pdf.getTextWidth(e.nome) + 4;
      if (lx + w > this.L - MARGEM) { lx = lx0; ly += 4.5; }
      if (ly > TOPO_CORPO - 3) { break; }
      pdf.setFillColor(...this.rgb(e.cor));
      pdf.setDrawColor(...this.rgb(tomEscuro(e.cor)));
      pdf.setLineWidth(0.3);
      pdf.rect(lx, ly - 2.6, 3, 3, 'FD');
      pdf.setFillColor(...this.rgb(tomEscuro(e.cor)));
      pdf.rect(lx, ly - 2.6, 0.8, 3, 'F'); // a faixa escura, como nos blocos
      pdf.setTextColor(...TINTA);
      pdf.text(e.nome, lx + 4, ly);
      lx += w;
    }
    // v6.2: o sinal do físico na legenda (faixa branca tracejada com o haltere), se houver algum
    const temFisico = o.dias.some(d => d.itens.some(i => i.tipo === 'treino' && (i.fisicos.length > 0 || i.fisicoAvulso)));
    if (temFisico) {
      const texto = 'Treino físico';
      const w = 9 + pdf.getTextWidth(texto) + 4;
      if (lx + w > this.L - MARGEM) { lx = lx0; ly += 4.5; }
      if (ly <= TOPO_CORPO - 3) {
        pdf.setFillColor(...TINTA_3);
        pdf.rect(lx, ly - 2.8, 1, 3.4, 'F');
        pdf.setFillColor(255, 255, 255);
        pdf.rect(lx + 1, ly - 2.8, 6, 3.4, 'F');
        pdf.setDrawColor(...TINTA_3);
        pdf.setLineWidth(0.2);
        pdf.setLineDashPattern([0.6, 0.4], 0);
        pdf.line(lx + 1, ly - 2.8, lx + 7, ly - 2.8);
        pdf.line(lx + 1, ly + 0.6, lx + 7, ly + 0.6);
        pdf.setLineDashPattern([], 0);
        this.marcador(pdf, lx + 2.4, ly - 1.1, 8, TINTA_2);
        pdf.setTextColor(...TINTA);
        pdf.text(texto, lx + 9, ly);
      }
    }
  }

  /**
   * W9: o ícone da aplicação (assets/favicon.ico) recortado como no login: a imagem quadrada numa caixa 2:1, com a
   * faixa central (25% a 75% da altura, login.component.css: 40x20 com margin-top -10px). Reduzido a 120x60 px.
   * Se falhar, o rodapé fica só com o texto.
   */
  private carregaIconeSM(): Promise<Imagem | null> {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const lado = Math.min(img.naturalWidth, img.naturalHeight) || 64;
          const canvas = document.createElement('canvas');
          canvas.width = 120;
          canvas.height = 60;
          canvas.getContext('2d')!.drawImage(img, 0, lado * 0.25, lado, lado * 0.5, 0, 0, 120, 60);
          resolve({ dados: canvas.toDataURL('image/png'), larg: 120, alt: 60, el: canvas });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = 'assets/favicon.ico';
    });
  }

  // --- Imagens (mesma origem: assets/...), com default_clube.png e, se falhar, só texto ---------------
  private carregaImagem(url: string, alternativa = true): Promise<Imagem | null> {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 64;
          canvas.height = img.naturalHeight || 64;
          canvas.getContext('2d')!.drawImage(img, 0, 0);
          resolve({ dados: canvas.toDataURL('image/png'), larg: canvas.width, alt: canvas.height, el: canvas });
        } catch {
          resolve(null); // canvas "tainted" (outra origem sem CORS): fica só o texto (caso limite 31)
        }
      };
      img.onerror = () => {
        if (alternativa && !url.endsWith(SIMBOLO_CLUBE_OMISSAO) && url.includes('assets/img/clubes/')) {
          this.carregaImagem(SIMBOLO_CLUBE_OMISSAO, false).then(resolve);
        } else {
          resolve(null);
        }
      };
      img.src = url;
    });
  }
}
