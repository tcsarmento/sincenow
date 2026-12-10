import { DICTIONARIES } from '../i18n/dictionaries';
import { LANGUAGES, type Language } from '../i18n/languages';

/** RN029: feriados nacionais como contadores. Funções puras; datas como string YYYY-MM-DD. */

export interface Holiday {
  /** `YYYY-MM-DD:SLUG` */
  key: string;
  slug: string;
  name: string;
  /** YYYY-MM-DD */
  date: string;
}

const p2 = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${p2(m)}-${p2(d)}`;

/** Páscoa gregoriana (Meeus/Jones/Butcher). */
export function easterOf(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

/** Sexta-feira Santa = Páscoa − 2 dias (aritmética em UTC apenas para o calendário, sem fuso). */
function goodFriday(year: number): string {
  const { month, day } = easterOf(year);
  const t = new Date(Date.UTC(year, month - 1, day - 2));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Nome do feriado no idioma (RN030). */
export const holidayName = (slug: string, lang: Language): string =>
  (DICTIONARIES[lang].h.names as Record<string, string>)[slug] ?? slug;

/** O nome ainda é o padrão do feriado em algum dos idiomas (não foi editado pelo usuário)? */
export const isDefaultHolidayName = (slug: string, name: string): boolean =>
  LANGUAGES.some((l) => holidayName(slug, l) === name);

export function holidaysOfYear(year: number, lang: Language = 'pt-BR'): Holiday[] {
  const raw: [string, string][] = [
    ['CONFRATERNIZACAO', ymd(year, 1, 1)],
    ['SEXTA_SANTA', goodFriday(year)],
    ['TIRADENTES', ymd(year, 4, 21)],
    ['TRABALHO', ymd(year, 5, 1)],
    ['INDEPENDENCIA', ymd(year, 9, 7)],
    ['APARECIDA', ymd(year, 10, 12)],
    ['FINADOS', ymd(year, 11, 2)],
    ['REPUBLICA', ymd(year, 11, 15)],
    ['NATAL', ymd(year, 12, 25)],
  ];
  if (year >= 2024) raw.push(['CONSCIENCIA_NEGRA', ymd(year, 11, 20)]);
  return raw
    .map(([slug, date]) => ({ key: `${date}:${slug}`, slug, name: holidayName(slug, lang), date }))
    .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
}

/** Data de hoje (YYYY-MM-DD) no fuso IANA informado. */
export function todayInZone(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export interface HolidayPlanInput {
  now: Date;
  timeZone: string;
  existing: { holidayKey: string; targetDate: string }[];
  dismissed: string[];
  enabled: boolean;
  /** Idioma dos nomes dos contadores a criar (padrão pt-BR). */
  lang?: Language;
}

export function planHolidayCounters(i: HolidayPlanInput): { toCreate: Holiday[]; toRemove: string[] } {
  if (!i.enabled) return { toCreate: [], toRemove: i.existing.map((e) => e.holidayKey) };
  const today = todayInZone(i.now, i.timeZone);
  const toRemove = i.existing.filter((e) => e.targetDate < today).map((e) => e.holidayKey);
  const have = new Set(i.existing.map((e) => e.holidayKey));
  const dismissed = new Set(i.dismissed);
  const month = today.slice(0, 7);
  const toCreate = holidaysOfYear(Number(today.slice(0, 4)), i.lang).filter(
    (h) => h.date.startsWith(month) && h.date >= today && !have.has(h.key) && !dismissed.has(h.key),
  );
  return { toCreate, toRemove };
}

/* ---- UUIDv5 determinístico ---- */

/** Namespace fixo do app para ids de contadores de feriado. Não alterar (quebra a idempotência entre dispositivos). */
export const HOLIDAY_NAMESPACE = '3f0c7a52-6b1e-5d84-9a47-2c8e1b5d90f3';

export function sha1Hex(data: Uint8Array): string {
  const rotl = (x: number, n: number) => (x << n) | (x >>> (32 - n));
  const len = data.length;
  const total = (((len + 8) >> 6) + 1) << 6;
  const buf = new Uint8Array(total);
  buf.set(data);
  buf[len] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(total - 8, Math.floor((len * 8) / 0x100000000));
  dv.setUint32(total - 4, (len * 8) >>> 0);
  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Array<number>(80);
  for (let o = 0; o < total; o += 64) {
    for (let t = 0; t < 16; t++) w[t] = dv.getUint32(o + t * 4);
    for (let t = 16; t < 80; t++) w[t] = rotl(w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16], 1);
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let t = 0; t < 80; t++) {
      let f: number, k: number;
      if (t < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
      else if (t < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
      else if (t < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
      else { f = b ^ c ^ d; k = 0xca62c1d6; }
      const tmp = (rotl(a, 5) + f + e + k + w[t]) | 0;
      e = d; d = c; c = rotl(b, 30); b = a; a = tmp;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  return [h0, h1, h2, h3, h4].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

export function uuidV5(namespace: string, name: string): string {
  const ns = namespace.replace(/-/g, '');
  const nsBytes = Uint8Array.from({ length: 16 }, (_, i) => parseInt(ns.slice(i * 2, i * 2 + 2), 16));
  const nameBytes = new TextEncoder().encode(name);
  const input = new Uint8Array(16 + nameBytes.length);
  input.set(nsBytes);
  input.set(nameBytes, 16);
  const hex = sha1Hex(input).slice(0, 32).split('');
  const b = Array.from({ length: 16 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2).join(''), 16));
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const s = b.map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/** Id determinístico do contador de feriado: UUIDv5 de `escopo:holidayKey`. */
export const holidayCounterId = (scope: string, holidayKey: string): string =>
  uuidV5(HOLIDAY_NAMESPACE, `${scope}:${holidayKey}`);
