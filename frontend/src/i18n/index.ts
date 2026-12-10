import { useSyncExternalStore } from 'react';
import type { CounterResult } from '../domain/types';
import type { ReminderRule } from '../domain/reminders';
import type { ValidationCode } from '../domain/validation';
import type { QueueOp } from '../sync/types';
import { DICTIONARIES } from './dictionaries';
import { detectLanguage, localeOf, type Language } from './languages';

export * from './languages';

/* ---- idioma em uso (estado de módulo; a troca avisa os componentes) ---- */

const browserLanguage = (): Language =>
  detectLanguage(typeof navigator !== 'undefined' ? (navigator.languages?.length ? navigator.languages : [navigator.language]) : []);

let current: Language = browserLanguage();
const listeners = new Set<() => void>();

export const getLanguage = (): Language => current;
export const detectBrowserLanguage = browserLanguage;

/** Troca ao vivo (sem recarregar) e acompanha `<html lang>`. Não persiste: ver data/languageService. */
export function setLanguage(lang: Language): void {
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  if (lang === current) return;
  current = lang;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/* ---- textos e formatação do idioma ---- */

function lookup(table: Record<string, string>, key: string | undefined): string | undefined {
  return key !== undefined && Object.hasOwn(table, key) ? table[key] : undefined;
}

function build(lang: Language) {
  const d = DICTIONARIES[lang];
  const locale = localeOf(lang);

  const apiErrorMessage = (e: unknown): string => {
    const err = e as { codes?: string[]; code?: string; message?: string } | undefined;
    const code = e instanceof Error ? (err?.codes?.[0] ?? err?.code ?? e.message) : '';
    return lookup(d.apiErrors, code) ?? lookup(d.apiErrors, err?.message) ?? d.apiErrors.UNKNOWN;
  };

  /** YYYY-MM-DD no formato do locale (a data é de calendário, sem fuso). */
  const formatDate = (date: string): string => {
    const [y, m, day] = date.split('-').map(Number);
    if (!y || !m || !day) return date;
    return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(
      new Date(Date.UTC(y, m - 1, day)),
    );
  };

  return {
    lang,
    locale,
    ...d,
    apiErrorMessage,
    reminderErrorMessage: apiErrorMessage,
    errorMessage: (code: ValidationCode) => d.validation[code],
    ruleLabel: (rule: Pick<ReminderRule, 'kind' | 'value'>) => d.r.rule(rule.kind, rule.value ?? 0),
    conflictText: (op: QueueOp, counterName?: string) =>
      d.conflict.line(
        d.conflict.what[op.type],
        counterName ?? d.conflict.defaultName,
        lookup(d.conflict.reasons, op.conflict?.reason) ?? d.conflict.unknownReason,
      ),
    resultLabel: (r: CounterResult) => d.resultLabel(r),
    formatDate,
    formatInstant: (iso: string, timeZone: string) =>
      new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)),
    formatDateTime: (iso: string) => new Date(iso).toLocaleString(locale),
    formatShortDate: (iso: string) => new Date(iso).toLocaleDateString(locale),
    formatNumber: (n: number) => new Intl.NumberFormat(locale).format(n),
  };
}

export type I18n = ReturnType<typeof build>;

const cache = new Map<Language, I18n>();
export function i18nFor(lang: Language): I18n {
  let v = cache.get(lang);
  if (!v) cache.set(lang, (v = build(lang)));
  return v;
}

/** Fora de componentes (serviços). */
export const getI18n = (): I18n => i18nFor(current);

/** Em componentes: re-renderiza ao trocar o idioma. */
export function useI18n(): I18n {
  return i18nFor(useSyncExternalStore(subscribe, getLanguage, getLanguage));
}
