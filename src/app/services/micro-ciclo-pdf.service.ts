import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';
import { ClubConfigService } from './club-config.service';
import { SIMBOLO_CLUBE_OMISSAO, contrasteDe, tomEscuro } from '../pages/micro-ciclo/microCicloData';

/** Só os campos que se imprimem: o serviço nunca recebe motivos de ausência, nomes de ausentes nem motivos de rejeição (R100). */
export interface TreinoPdf {
  tipo: 'treino';
  idEquipa: number;
  cor: string;
  horas: string;          // "18:00–19:30" ou "a partir das 18:00"
  equipa: string;         // com o sub-grupo
  tipoTexto: string | null;
  local: string | null;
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
}

export interface DiaPdf { titulo: string; itens: (TreinoPdf | JogoPdf)[]; }

// v5 (R130–R134): o PDF oficial é a semana completa do clube, só com aprovados, realizados e jogos.
// Sem estado, sem filtros e sem marca de rascunho.
export interface OpcoesPdf {
  titulo: string;         // "Micro Ciclo – semana de 16/11 a 22/11/2026"
  /** Sem treinos aprovados: só os jogos e o aviso. */
  semAprovados: boolean;
  dias: DiaPdf[];
  legenda: { nome: string; cor: string }[];
  geradoPor: string;
  ficheiroData: string;   // aaaa-mm-dd
}

interface Imagem { dados: string; larg: number; alt: number; }


// A4 paisagem, em mm
const PAG_L = 297;
const PAG_A = 210;
const MARGEM = 8;
const GAP_COL = 2;
const TOPO_CORPO = 36;
const RODAPE = 10;
const CAB_DIA = 7;
const GAP_BLOCO = 1.5;
const PAD = 1.5;
const MM_POR_PT = 0.3528;

/**
 * PDF do Micro Ciclo (v4, R98–R104; W9, W10): jsPDF a desenhar diretamente (retângulos, texto e addImage), sem html2canvas,
 * para o texto ficar selecionável e pesquisável e os blocos não se partirem entre páginas. Helvetica de base (WinAnsi):
 * as letras portuguesas e o "–" estão nessa codificação (confirmado nos bytes gerados pelo jsPDF 3.0.4).
 */
@Injectable({
  providedIn: 'root'
})
export class MicroCicloPdfService {

  constructor(private clubConfigService: ClubConfigService) { }

  async exportar(o: OpcoesPdf): Promise<void> {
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

    const pdf = new jsPDF('landscape', 'mm', 'a4');
    pdf.setFont('helvetica', 'normal');
    const colL = (PAG_L - 2 * MARGEM - 6 * GAP_COL) / 7;
    const corpoA = PAG_A - TOPO_CORPO - RODAPE - CAB_DIA - 2;

    // Tipo de letra: de 8 a 6 pt até caber; se nem a 6 couber, continua noutra página (sem partir blocos)
    let fs = 8;
    let alturas = this.medir(pdf, o.dias, colL, fs);
    while (fs > 6 && Math.max(0, ...alturas.map(a => a.reduce((s, h) => s + h + GAP_BLOCO, 0))) > corpoA) {
      fs--;
      alturas = this.medir(pdf, o.dias, colL, fs);
    }
    // Página de cada bloco, por dia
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
      if (p > 0) { pdf.addPage('a4', 'landscape'); }
      this.cabecalho(pdf, o, clube.name, logo, p > 0);
      o.dias.forEach((d, i) => {
        const x = MARGEM + i * (colL + GAP_COL);
        // Cabeçalho do dia
        pdf.setFillColor(241, 243, 246);
        pdf.rect(x, TOPO_CORPO, colL, CAB_DIA, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(24, 32, 49);
        pdf.text(d.titulo + (p > 0 ? ' (cont.)' : ''), x + PAD, TOPO_CORPO + 4.8, { maxWidth: colL - 2 * PAD });
        let y = TOPO_CORPO + CAB_DIA + 2;
        if (p === 0 && d.itens.length === 0) {
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(fs);
          pdf.setTextColor(138, 147, 163);
          pdf.text(o.semAprovados ? 'Sem treinos aprovados' : 'Sem treinos', x + PAD, y + 3, { maxWidth: colL - 2 * PAD });
        }
        d.itens.forEach((it, k) => {
          if (paginaDe[i][k] !== p) { return; }
          const h = alturas[i][k];
          if (it.tipo === 'treino') { this.blocoTreino(pdf, it, x, y, colL, h, fs); } else { this.blocoJogo(pdf, it, x, y, colL, h, fs, simbolos.get(it.simbolo) ?? null); }
          y += h + GAP_BLOCO;
        });
      });
    }

    // Rodapé com "Página X de Y" (só se sabe o total no fim)
    const agora = new Date();
    const dois = (n: number) => String(n).padStart(2, '0');
    const gerado = `Gerado em ${dois(agora.getDate())}/${dois(agora.getMonth() + 1)}/${agora.getFullYear()} `
      + `${dois(agora.getHours())}:${dois(agora.getMinutes())} por ${o.geradoPor || 'utilizador'}`;
    const total = pdf.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      pdf.setPage(p);
      const yR = PAG_A - 4;
      pdf.setDrawColor(225, 229, 236);
      pdf.setLineWidth(0.2);
      pdf.line(MARGEM, PAG_A - RODAPE + 2, PAG_L - MARGEM, PAG_A - RODAPE + 2);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(90, 100, 117);
      // v5 (R133, W9): o ícone recortado como no login (faixa central 2:1) e "SM - Sports Manager"
      let xR = MARGEM;
      if (icone) { pdf.addImage(icone.dados, 'PNG', MARGEM, yR - 3.6, 9, 4.5); xR += 10.5; }
      pdf.text('SM - Sports Manager', xR, yR);
      pdf.text(gerado, PAG_L / 2, yR, { align: 'center' });
      pdf.text(`Página ${p} de ${total}`, PAG_L - MARGEM, yR, { align: 'right' });
    }

    const nome = (v: string) => (v || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    pdf.save(`microciclo_${nome(clube.name)}_${o.ficheiroData}.pdf`);
  }

  // --- Medição ------------------------------------------------------------------------------------
  private linhaMm(fs: number): number { return fs * MM_POR_PT * 1.2; }

  private linhasTreino(pdf: jsPDF, t: TreinoPdf, larg: number, fs: number): string[] {
    pdf.setFontSize(fs);
    return [t.horas, t.equipa, t.tipoTexto, t.local]
      .filter((l): l is string => !!l)
      .flatMap(l => pdf.splitTextToSize(l, larg) as string[]);
  }

  private linhasJogo(pdf: jsPDF, j: JogoPdf, larg: number, fs: number): { cab: string[]; adv: string[]; equipa: string[] } {
    pdf.setFontSize(fs);
    return {
      cab: pdf.splitTextToSize(`Jogo ${j.hora || 'hora a definir'}, ${j.casaFora}`, larg) as string[],
      adv: pdf.splitTextToSize(j.adversario, larg - 7) as string[],
      equipa: pdf.splitTextToSize(j.equipa, larg) as string[]
    };
  }

  private medir(pdf: jsPDF, dias: DiaPdf[], colL: number, fs: number): number[][] {
    const larg = colL - 2 * PAD - 1;
    const lh = this.linhaMm(fs);
    return dias.map(d => d.itens.map(it => {
      if (it.tipo === 'treino') { return this.linhasTreino(pdf, it, larg, fs).length * lh + 2 * PAD; }
      const l = this.linhasJogo(pdf, it, larg, fs);
      return (l.cab.length + l.equipa.length) * lh + Math.max(6, l.adv.length * lh) + 3 * PAD + 1;
    }));
  }

  // --- Desenho --------------------------------------------------------------------------------------
  private rgb(hex: string): [number, number, number] {
    const h = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#475569';
    return [1, 3, 5].map(i => parseInt(h.substring(i, i + 2), 16)) as [number, number, number];
  }

  private blocoTreino(pdf: jsPDF, t: TreinoPdf, x: number, y: number, w: number, h: number, fs: number): void {
    // v5 (R132): só aprovados e realizados; fundo na cor escolhida, faixa e bordo escuros, texto no contraste
    pdf.setFillColor(...this.rgb(t.cor));
    pdf.setDrawColor(...this.rgb(tomEscuro(t.cor)));
    pdf.setLineWidth(0.3);
    pdf.roundedRect(x, y, w, h, 1, 1, 'FD');
    pdf.setFillColor(...this.rgb(tomEscuro(t.cor)));
    pdf.rect(x, y, 1.2, h, 'F');
    const txt = this.rgb(contrasteDe(t.cor));
    const larg = w - 2 * PAD - 1;
    const linhas = this.linhasTreino(pdf, t, larg, fs);
    const lh = this.linhaMm(fs);
    pdf.setTextColor(...txt);
    linhas.forEach((l, i) => {
      pdf.setFont('helvetica', i === 0 ? 'bold' : 'normal');
      const yl = y + PAD + lh * (i + 1) - lh * 0.25;
      pdf.text(l, x + PAD + 0.8, yl);
    });
  }

  private blocoJogo(pdf: jsPDF, j: JogoPdf, x: number, y: number, w: number, h: number, fs: number, simbolo: Imagem | null): void {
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
    if (simbolo) {
      const lado = 5.5;
      const r = simbolo.larg / simbolo.alt;
      const iw = r >= 1 ? lado : lado * r;
      const ih = r >= 1 ? lado / r : lado;
      pdf.addImage(simbolo.dados, 'PNG', x + PAD + 0.5, yy, iw, ih);
    }
    pdf.setTextColor(24, 32, 49);
    pdf.setFont('helvetica', 'bold');
    l.adv.forEach((t, i) => pdf.text(t, x + PAD + (simbolo ? 7 : 0.5), yy + lh * (i + 1) - lh * 0.15));
    yy += Math.max(6, l.adv.length * lh) + 0.5;
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(90, 100, 117);
    l.equipa.forEach((t, i) => pdf.text(t, x + PAD + 0.5, yy + lh * (i + 1) - lh * 0.4));
  }

  private cabecalho(pdf: jsPDF, o: OpcoesPdf, nomeClube: string, logo: Imagem | null, continuacao: boolean): void {
    let xTexto = MARGEM;
    if (logo) {
      // 14 mm de altura, no máximo 30 mm de largura, sem deformar
      const r = logo.larg / logo.alt;
      const larg = Math.min(30, 14 * r);
      pdf.addImage(logo.dados, 'PNG', MARGEM, MARGEM, larg, larg / r);
      xTexto = MARGEM + larg + 4;
    }
    pdf.setTextColor(24, 32, 49);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.text(nomeClube, xTexto, MARGEM + 5);
    pdf.setFontSize(11);
    pdf.text(o.titulo + (continuacao ? ' (continuação)' : ''), xTexto, MARGEM + 11);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(90, 100, 117);
    if (o.semAprovados) { pdf.text('Ainda não há treinos aprovados nesta semana.', xTexto, MARGEM + 16); }

    // Legenda das equipas presentes (amostra de cor + nome), à direita do cabeçalho
    let lx = PAG_L / 2 + 20;
    let ly = MARGEM + 4;
    pdf.setFontSize(8);
    for (const e of o.legenda) {
      const w = 4 + pdf.getTextWidth(e.nome) + 4;
      if (lx + w > PAG_L - MARGEM) { lx = PAG_L / 2 + 20; ly += 4.5; }
      if (ly > TOPO_CORPO - 3) { break; }
      pdf.setFillColor(...this.rgb(e.cor));
      pdf.setDrawColor(...this.rgb(tomEscuro(e.cor)));
      pdf.setLineWidth(0.3);
      pdf.rect(lx, ly - 2.6, 3, 3, 'FD');
      pdf.setTextColor(24, 32, 49);
      pdf.text(e.nome, lx + 4, ly);
      lx += w;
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
          resolve({ dados: canvas.toDataURL('image/png'), larg: 120, alt: 60 });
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
          resolve({ dados: canvas.toDataURL('image/png'), larg: canvas.width, alt: canvas.height });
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
