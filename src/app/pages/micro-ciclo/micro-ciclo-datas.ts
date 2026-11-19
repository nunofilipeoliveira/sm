// Datas do Micro Ciclo: o backend usa yyyymmdd (number) e horas 'HH:MM'. Tudo em hora local do browser.

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DIAS_ABREV = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export function paraYyyymmdd(d: Date): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

export function deYyyymmdd(n: number): Date {
  return new Date(Math.floor(n / 10000), Math.floor(n / 100) % 100 - 1, n % 100);
}

export function somaDias(d: Date, dias: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias);
}

export function segundaDe(d: Date): Date {
  return somaDias(d, -((d.getDay() + 6) % 7));
}

export function hoje(): Date {
  const a = new Date();
  return new Date(a.getFullYear(), a.getMonth(), a.getDate());
}

export function nomeDia(d: Date): string { return DIAS[d.getDay()]; }
export function abrevDia(d: Date): string { return DIAS_ABREV[d.getDay()]; }

/** "18 nov" */
export function formataDiaMes(d: Date): string { return `${d.getDate()} ${MESES_ABREV[d.getMonth()]}`; }

/** "dd/mm/aaaa" */
export function formataData(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/** "16 – 22 nov 2026" ou "30 nov – 6 dez 2026" */
export function formataSemana(segunda: Date): string {
  const domingo = somaDias(segunda, 6);
  const inicio = segunda.getMonth() === domingo.getMonth() ? `${segunda.getDate()}` : formataDiaMes(segunda);
  return `${inicio} – ${formataDiaMes(domingo)} ${domingo.getFullYear()}`;
}

/** 'HH:MM' → minutos desde as 00:00 (NaN se inválida) */
export function minutos(hora: string | null | undefined): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hora ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
}

export const HORA_VALIDA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "18:00–19:30" ou "a partir das 18:00" */
export function intervalo(inicio: string, fim: string | null | undefined): string {
  return fim ? `${inicio}–${fim}` : `a partir das ${inicio}`;
}

/** Data e hora de início já passaram (hora local)? */
export function inicioPassou(data: number, hora: string): boolean {
  const d = deYyyymmdd(data);
  const min = minutos(hora);
  d.setHours(Math.floor(min / 60), min % 60, 0, 0);
  return d.getTime() <= Date.now();
}

/** Data em ms ou ISO (Timestamp do backend) → "dd/mm/aaaa" ('' se inválida) */
export function formataTimestamp(v: string | number | null | undefined, comHora = false): string {
  if (v == null) { return ''; }
  const d = new Date(v);
  if (isNaN(d.getTime())) { return ''; }
  const hora = comHora ? ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  return formataData(d) + hora;
}
