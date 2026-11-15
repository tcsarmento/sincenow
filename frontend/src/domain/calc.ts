import type { Counter, CounterEvent, CounterResult } from './types';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Verdadeiro para um fuso IANA reconhecido (ex.: America/Sao_Paulo). */
export function isValidTimezone(timezoneId: string): boolean {
  if (!timezoneId) return false;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: timezoneId });
    return true;
  } catch {
    return false;
  }
}

/** Verdadeiro para YYYY-MM-DD que existe no calendário. */
export function isValidDateString(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Data de calendário (YYYY-MM-DD) de um instante no fuso informado. */
export function localDate(instant: Date | string, timezoneId: string): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezoneId,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function toUtcDays(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

/** Dias inteiros de `from` até `to` (negativo se `to` for anterior). */
export function daysBetween(from: string, to: string): number {
  return toUtcDays(to) - toUtcDays(from);
}

/** Data de calendário do último RESET no fuso do contador, se houver. */
export function lastResetDate(
  counter: Pick<Counter, 'timezoneId'>,
  events: Pick<CounterEvent, 'eventType' | 'eventDate'>[],
): string | undefined {
  let latest: string | undefined;
  for (const e of events) {
    if (e.eventType !== 'RESET') continue;
    if (!latest || e.eventDate > latest) latest = e.eventDate;
  }
  return latest ? localDate(latest, counter.timezoneId) : undefined;
}

/**
 * Resultado exibido de um contador.
 * - CONTINUOUS: dias desde `startDate`.
 * - RESETTABLE: dias desde o último RESET; sem reset, desde `startDate`.
 * - TARGET: dias restantes até `targetDate`; na data ou depois, dias após a meta.
 * "Hoje" é sempre a data atual no fuso do contador, nunca a do dispositivo.
 */
export function calculate(
  counter: Pick<Counter, 'type' | 'startDate' | 'targetDate' | 'timezoneId'>,
  events: Pick<CounterEvent, 'eventType' | 'eventDate'>[],
  now: Date,
): CounterResult {
  const today = localDate(now, counter.timezoneId);

  if (counter.type === 'TARGET') {
    const target = counter.targetDate ?? counter.startDate;
    const remaining = daysBetween(today, target);
    return remaining > 0
      ? { days: remaining, kind: 'REMAINING' }
      : { days: Math.abs(remaining), kind: 'AFTER_TARGET' };
  }

  const reference =
    counter.type === 'RESETTABLE'
      ? (lastResetDate(counter, events) ?? counter.startDate)
      : counter.startDate;
  return { days: Math.max(0, daysBetween(reference, today)), kind: 'ELAPSED' };
}
