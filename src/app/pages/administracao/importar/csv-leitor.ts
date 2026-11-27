// Leitura de CSV no browser (desenho importar-csv §6 F1): funções puras, sem biblioteca.
// O ficheiro nunca sai do browser; ao servidor só vão os valores das colunas mapeadas.

export type EncodingCsv = 'utf-8' | 'windows-1252';
export type SeparadorCsv = ';' | ',' | '\t';

export interface LinhaCsv {
  /** Número da linha do ficheiro onde o registo começa (1 = primeira linha). */
  linha: number;
  celulas: string[];
  /** Aviso de leitura (R10), sem valores das células. '' se não houver. */
  aviso: string;
}

export interface LeituraCsv {
  cabecalhos: string[];
  linhas: LinhaCsv[];
}

/** R6: BOM UTF-8 → UTF-8; sem BOM, UTF-8 se for válido, senão Windows-1252 (o "CSV" do Excel PT). */
export function descodifica(buffer: ArrayBuffer, encoding?: EncodingCsv): { texto: string; encoding: EncodingCsv } {
  const bytes = new Uint8Array(buffer);
  const temBom = bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
  const corpo = temBom ? bytes.subarray(3) : bytes;
  if (encoding) {
    return { texto: new TextDecoder(encoding).decode(corpo), encoding };
  }
  if (temBom) {
    return { texto: new TextDecoder('utf-8').decode(corpo), encoding: 'utf-8' };
  }
  try {
    return { texto: new TextDecoder('utf-8', { fatal: true }).decode(corpo), encoding: 'utf-8' };
  } catch {
    return { texto: new TextDecoder('windows-1252').decode(corpo), encoding: 'windows-1252' };
  }
}

/** R7: o mais frequente fora de aspas na primeira linha não vazia; empate (ou nenhum) → ';'. */
export function detetaSeparador(texto: string): SeparadorCsv {
  const contagem: { [s: string]: number } = { ';': 0, ',': 0, '\t': 0 };
  let i = 0;
  // salta linhas vazias iniciais
  while (i < texto.length && (texto[i] === '\r' || texto[i] === '\n')) { i++; }
  let aspas = false;
  for (; i < texto.length; i++) {
    const c = texto[i];
    if (c === '"') { aspas = !aspas; continue; }
    if (aspas) { continue; }
    if (c === '\r' || c === '\n') { break; }
    if (c in contagem) { contagem[c]++; }
  }
  let melhor: SeparadorCsv = ';';
  for (const s of [',', '\t'] as SeparadorCsv[]) {
    if (contagem[s] > contagem[melhor]) { melhor = s; }
  }
  return melhor;
}

/** R8: tira espaços e o ' que a exportação põe antes de = + - @ (V6: só nesse caso). */
function limpaCelula(valor: string): string {
  const v = valor.trim();
  return /^'[=+\-@]/.test(v) ? v.substring(1) : v;
}

/** Registos do CSV (aspas, separador e quebras de linha dentro de aspas, "" = "), com a linha onde começam. */
function registos(texto: string, separador: string): { linha: number; celulas: string[] }[] {
  const saida: { linha: number; celulas: string[] }[] = [];
  let celulas: string[] = [];
  let celula = '';
  let aspas = false;
  let linhaAtual = 1;
  let inicio = 1;
  const fecha = () => {
    celulas.push(celula);
    saida.push({ linha: inicio, celulas });
    celulas = [];
    celula = '';
  };
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (c === '\r' || c === '\n') {
      if (c === '\r' && texto[i + 1] === '\n') { i++; }
      linhaAtual++;
      if (aspas) { celula += '\n'; continue; }
      fecha();
      inicio = linhaAtual;
      continue;
    }
    if (aspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { celula += '"'; i++; } else { aspas = false; }
      } else {
        celula += c;
      }
      continue;
    }
    if (c === '"') { aspas = true; continue; }
    if (c === separador) { celulas.push(celula); celula = ''; continue; }
    celula += c;
  }
  // último registo sem quebra de linha no fim
  if (celula !== '' || celulas.length > 0) { fecha(); }
  return saida;
}

/**
 * R8–R10: a primeira linha não vazia é o cabeçalho; linhas totalmente vazias (incluindo só separadores) não contam.
 * Cabeçalho vazio → "Coluna N"; repetido → "Email (2)". Células a mais são ignoradas (aviso se tiverem conteúdo),
 * a menos ficam vazias.
 */
export function leCsv(texto: string, separador: SeparadorCsv): LeituraCsv {
  const todos = registos(texto.replace(/^﻿/, ''), separador)
    .map(r => ({ linha: r.linha, celulas: r.celulas.map(limpaCelula) }))
    .filter(r => r.celulas.some(c => c !== ''));
  if (todos.length === 0) { return { cabecalhos: [], linhas: [] }; }

  const vistos: { [nome: string]: number } = {};
  const cabecalhos = todos[0].celulas.map((c, i) => {
    const base = c === '' ? `Coluna ${i + 1}` : c;
    const chave = base.toLowerCase();
    vistos[chave] = (vistos[chave] ?? 0) + 1;
    return vistos[chave] > 1 ? `${base} (${vistos[chave]})` : base;
  });
  const n = cabecalhos.length;

  const linhas = todos.slice(1).map(r => {
    const extra = r.celulas.slice(n).filter(c => c !== '').length;
    const celulas = r.celulas.slice(0, n);
    while (celulas.length < n) { celulas.push(''); }
    const aviso = extra > 0 ? `Tem ${extra} célula(s) a mais do que o cabeçalho (ignoradas).` : '';
    return { linha: r.linha, celulas, aviso };
  });
  return { cabecalhos, linhas };
}

/** Célula no formato da exportação de admin-utilizadores: aspas e prefixo ' contra fórmulas no Excel. */
export function celulaCsv(valor: string): string {
  let v = valor ?? '';
  if (/^[=+\-@\t\r]/.test(v)) { v = "'" + v; }
  return '"' + v.replace(/"/g, '""') + '"';
}

/** Descarrega um CSV `;` em UTF-8 com BOM (o formato da exportação existente). */
export function descarregaCsv(nome: string, linhas: string[][]): void {
  const csv = linhas.map(c => c.map(v => celulaCsv(v)).join(';')).join('\r\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
