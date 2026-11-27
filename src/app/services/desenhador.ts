// v9 (Z6): o desenho do PDF do Micro Ciclo passa por esta interface, para o mesmo código desenhar em PDF (jsPDF) e em
// imagem (Canvas 2D). As assinaturas são o subconjunto do jsPDF que o micro-ciclo-pdf.service usa, por isso o jsPDF
// serve diretamente de DesenhadorPdf (o PDF fica igual ao de antes). Unidades: mm; tamanhos de letra em pt.

export type Estilo = 'S' | 'F' | 'FD' | 'DF' | undefined;

export interface Desenhador {
  setFont(familia: string, estilo?: string): unknown;
  setFontSize(pt: number): unknown;
  setTextColor(r: number, g: number, b: number): unknown;
  setFillColor(r: number, g: number, b: number): unknown;
  setDrawColor(r: number, g: number, b: number): unknown;
  setLineWidth(mm: number): unknown;
  setLineDashPattern(padrao: number[], fase: number): unknown;
  rect(x: number, y: number, w: number, h: number, estilo?: string | null): unknown;
  roundedRect(x: number, y: number, w: number, h: number, rx: number, ry: number, estilo?: string | null): unknown;
  line(x1: number, y1: number, x2: number, y2: number): unknown;
  text(texto: string | string[], x: number, y: number, opcoes?: { maxWidth?: number; align?: 'left' | 'center' | 'right' }): unknown;
  getTextWidth(texto: string): number;
  splitTextToSize(texto: string, largura: number): string[] | unknown;
  addImage(dados: string, formato: string, x: number, y: number, w: number, h: number): unknown;
  getNumberOfPages(): number;
  setPage(n: number): unknown;
}

const PT_EM_MM = 0.3528;
const FATOR_LINHA = 1.15; // o lineHeightFactor do jsPDF, para os textos com várias linhas

/**
 * Canvas 2D em mm × escala (px por mm). Uma só página (a imagem é uma tira contínua). Com `medir`, não desenha: só
 * guarda o ponto mais baixo desenhado (`maxY`, em mm), para se saber a altura da imagem antes de a criar.
 * As imagens (dataURL) têm de ser registadas antes, já descodificadas (`registarImagem`), porque o drawImage é síncrono.
 */
export class DesenhadorCanvas implements Desenhador {
  maxY = 0;
  private estilo = 'normal';
  private pt = 10;
  private corTexto = 'rgb(0,0,0)';
  private corFundo = 'rgb(0,0,0)';
  private corLinha = 'rgb(0,0,0)';
  private espessura = 0.2;
  private tracejado: number[] = [];
  private static imagens = new Map<string, CanvasImageSource>();

  constructor(private ctx: CanvasRenderingContext2D, private escala: number, private medir = false) {
    this.aplicarLetra();
  }

  static registarImagem(dados: string, el: CanvasImageSource): void { DesenhadorCanvas.imagens.set(dados, el); }

  private aplicarLetra(): void {
    this.ctx.font = `${this.estilo === 'bold' ? '700' : '400'} ${this.pt * PT_EM_MM * this.escala}px Helvetica, Arial, sans-serif`;
  }
  private px(v: number): number { return v * this.escala; }
  private baixo(y: number): void { if (y > this.maxY) { this.maxY = y; } }

  setFont(_familia: string, estilo = 'normal'): void { this.estilo = estilo; this.aplicarLetra(); }
  setFontSize(pt: number): void { this.pt = pt; this.aplicarLetra(); }
  setTextColor(r: number, g: number, b: number): void { this.corTexto = `rgb(${r},${g},${b})`; }
  setFillColor(r: number, g: number, b: number): void { this.corFundo = `rgb(${r},${g},${b})`; }
  setDrawColor(r: number, g: number, b: number): void { this.corLinha = `rgb(${r},${g},${b})`; }
  setLineWidth(mm: number): void { this.espessura = mm; }
  setLineDashPattern(padrao: number[], _fase: number): void { this.tracejado = padrao; }

  private pintar(estilo: string | null | undefined): void {
    const c = this.ctx;
    const e = estilo ?? 'S';
    if (e.includes('F')) { c.fillStyle = this.corFundo; c.fill(); }
    if (e.includes('D') || e === 'S') {
      c.strokeStyle = this.corLinha;
      c.lineWidth = this.px(this.espessura);
      c.setLineDash(this.tracejado.map(v => this.px(v)));
      c.stroke();
      c.setLineDash([]);
    }
  }

  rect(x: number, y: number, w: number, h: number, estilo?: string | null): void {
    this.baixo(y + h);
    if (this.medir) { return; }
    this.ctx.beginPath();
    this.ctx.rect(this.px(x), this.px(y), this.px(w), this.px(h));
    this.pintar(estilo);
  }

  roundedRect(x: number, y: number, w: number, h: number, rx: number, _ry: number, estilo?: string | null): void {
    this.baixo(y + h);
    if (this.medir) { return; }
    const c = this.ctx;
    const r = Math.min(this.px(rx), this.px(w) / 2, this.px(h) / 2);
    const X = this.px(x), Y = this.px(y), W = this.px(w), H = this.px(h);
    c.beginPath();
    c.moveTo(X + r, Y);
    c.arcTo(X + W, Y, X + W, Y + H, r);
    c.arcTo(X + W, Y + H, X, Y + H, r);
    c.arcTo(X, Y + H, X, Y, r);
    c.arcTo(X, Y, X + W, Y, r);
    c.closePath();
    this.pintar(estilo);
  }

  line(x1: number, y1: number, x2: number, y2: number): void {
    this.baixo(Math.max(y1, y2));
    if (this.medir) { return; }
    this.ctx.beginPath();
    this.ctx.moveTo(this.px(x1), this.px(y1));
    this.ctx.lineTo(this.px(x2), this.px(y2));
    this.pintar('S');
  }

  text(texto: string | string[], x: number, y: number, opcoes?: { maxWidth?: number; align?: 'left' | 'center' | 'right' }): void {
    let linhas = Array.isArray(texto) ? texto : [texto];
    if (opcoes?.maxWidth) { linhas = linhas.flatMap(l => this.splitTextToSize(l, opcoes.maxWidth!)); }
    const passo = this.pt * PT_EM_MM * FATOR_LINHA;
    this.baixo(y + passo * (linhas.length - 1) + this.pt * PT_EM_MM * 0.25);
    if (this.medir) { return; }
    const c = this.ctx;
    c.fillStyle = this.corTexto;
    c.textAlign = opcoes?.align ?? 'left';
    c.textBaseline = 'alphabetic';
    linhas.forEach((l, i) => c.fillText(l, this.px(x), this.px(y + passo * i)));
    c.textAlign = 'left';
  }

  getTextWidth(texto: string): number { return this.ctx.measureText(texto).width / this.escala; }

  /** Quebra por palavras, como o jsPDF; uma palavra mais larga do que a linha parte-se por letras. */
  splitTextToSize(texto: string, largura: number): string[] {
    const linhas: string[] = [];
    for (const paragrafo of String(texto).split('\n')) {
      let atual = '';
      for (const palavra of paragrafo.split(' ')) {
        const tentativa = atual ? atual + ' ' + palavra : palavra;
        if (this.getTextWidth(tentativa) <= largura) { atual = tentativa; continue; }
        if (atual) { linhas.push(atual); }
        atual = '';
        let resto = palavra;
        while (this.getTextWidth(resto) > largura && resto.length > 1) {
          let n = resto.length - 1;
          while (n > 1 && this.getTextWidth(resto.slice(0, n)) > largura) { n--; }
          linhas.push(resto.slice(0, n));
          resto = resto.slice(n);
        }
        atual = resto;
      }
      linhas.push(atual);
    }
    return linhas;
  }

  addImage(dados: string, _formato: string, x: number, y: number, w: number, h: number): void {
    this.baixo(y + h);
    if (this.medir) { return; }
    const el = DesenhadorCanvas.imagens.get(dados);
    if (el) { this.ctx.drawImage(el, this.px(x), this.px(y), this.px(w), this.px(h)); }
  }

  getNumberOfPages(): number { return 1; }
  setPage(_n: number): void { }
}

/**
 * Telemóvel ou tablet: ecrã tátil sem rato (pelas capacidades, nunca pelo user agent). No computador descarrega-se
 * sempre, mesmo que o browser saiba partilhar (Chrome e Edge no Windows sabem).
 */
export function emTelemovel(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches;
}

/**
 * O único sítio que decide (staff e atleta): no telemóvel, partilha nativa com os ficheiros se o sistema a aceitar;
 * se não aceitar ou falhar, descarrega. Cancelar a partilha (AbortError) não faz nada. Nada vai ao servidor.
 */
export async function partilharOuDescarregar(ficheiros: { nome: string; blob: Blob }[], titulo: string): Promise<void> {
  const files = ficheiros.map(f => new File([f.blob], f.nome, { type: f.blob.type }));
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (emTelemovel() && nav.canShare?.({ files }) && nav.share) {
    try {
      await nav.share({ files, title: titulo });
      return;
    } catch (e: any) {
      if (e?.name === 'AbortError') { return; } // o utilizador fechou a partilha
      // outro erro (ex.: NotAllowedError, se a geração demorou e o browser já não aceita a partilha): descarrega
    }
  }
  for (const f of ficheiros) {
    const url = URL.createObjectURL(f.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
