import type { CounterType } from './types';

/** RN028: regras de lembrete (Web Push). */
export type ReminderKind = 'DAYS_BEFORE' | 'ON_TARGET' | 'FINAL_COUNTDOWN' | 'MILESTONE' | 'ANNIVERSARY';

export interface ReminderRule {
  /** Ausente em rascunhos ainda não enviados ao servidor. */
  id?: string;
  kind: ReminderKind;
  /** ON_TARGET não tem valor. ANNIVERSARY: intervalo em meses (1 mensal, 12 anual). */
  value?: number;
  timeOfDay: string;
  enabled: boolean;
}

export const MAX_RULES = 5;
export const DEFAULT_TIME = '09:00';
export const MILESTONE_PRESETS = [7, 30, 100, 365] as const;
export const MAX_VALUE: Record<ReminderKind, number> = {
  DAYS_BEFORE: 36500,
  FINAL_COUNTDOWN: 36500,
  MILESTONE: 36500,
  ANNIVERSARY: 120,
  ON_TARGET: 0,
};

const TARGET_KINDS: ReminderKind[] = ['DAYS_BEFORE', 'ON_TARGET', 'FINAL_COUNTDOWN'];
const OPEN_KINDS: ReminderKind[] = ['MILESTONE', 'ANNIVERSARY'];

export const kindsFor = (type: CounterType): ReminderKind[] => (type === 'TARGET' ? TARGET_KINDS : OPEN_KINDS);

export type ReminderErrorCode =
  | 'KIND_INVALID'
  | 'VALUE_INVALID'
  | 'TIME_INVALID'
  | 'DUPLICATE'
  | 'LIMIT';

export function isValidTime(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/** Interpreta o texto digitado em um campo numérico: só inteiros positivos. */
export function parsePositiveInt(s: string): number | undefined {
  return /^\d{1,6}$/.test(s.trim()) && Number(s) > 0 ? Number(s) : undefined;
}

export const sameRule = (a: Pick<ReminderRule, 'kind' | 'value'>, b: Pick<ReminderRule, 'kind' | 'value'>) =>
  a.kind === b.kind && (a.value ?? null) === (b.value ?? null);

/** Valida uma regra nova contra o tipo do contador e as regras existentes. Devolve os códigos de erro. */
export function validateRule(
  type: CounterType,
  rule: Pick<ReminderRule, 'kind' | 'value' | 'timeOfDay'>,
  existing: ReminderRule[],
): ReminderErrorCode[] {
  const errors: ReminderErrorCode[] = [];
  if (!kindsFor(type).includes(rule.kind)) return ['KIND_INVALID'];
  if (rule.kind === 'ON_TARGET') {
    if (rule.value !== undefined) errors.push('VALUE_INVALID');
  } else if (
    !Number.isInteger(rule.value) ||
    (rule.value as number) < 1 ||
    (rule.value as number) > MAX_VALUE[rule.kind]
  ) {
    errors.push('VALUE_INVALID');
  }
  if (!isValidTime(rule.timeOfDay)) errors.push('TIME_INVALID');
  if (existing.some((r) => sameRule(r, rule))) errors.push('DUPLICATE');
  if (existing.length >= MAX_RULES) errors.push('LIMIT');
  return errors;
}

export type PresetName = 'BASIC' | 'INTENSE';

const PRESETS: Record<'TARGET' | 'OPEN', Record<PresetName, Pick<ReminderRule, 'kind' | 'value'>[]>> = {
  TARGET: {
    BASIC: [{ kind: 'DAYS_BEFORE', value: 7 }, { kind: 'ON_TARGET' }],
    INTENSE: [
      { kind: 'DAYS_BEFORE', value: 30 },
      { kind: 'DAYS_BEFORE', value: 7 },
      { kind: 'DAYS_BEFORE', value: 1 },
      { kind: 'ON_TARGET' },
      { kind: 'FINAL_COUNTDOWN', value: 3 },
    ],
  },
  OPEN: {
    BASIC: [{ kind: 'MILESTONE', value: 30 }, { kind: 'MILESTONE', value: 365 }],
    INTENSE: [
      { kind: 'MILESTONE', value: 7 },
      { kind: 'MILESTONE', value: 30 },
      { kind: 'MILESTONE', value: 100 },
      { kind: 'MILESTONE', value: 365 },
      { kind: 'ANNIVERSARY', value: 1 },
    ],
  },
};

/**
 * Regras que um preset acrescentaria: ignora as que já existem e para no limite de 5.
 * `skipped` conta as que não couberam (para avisar o usuário).
 */
export function presetRules(
  type: CounterType,
  preset: PresetName,
  existing: ReminderRule[],
  timeOfDay: string,
  enabled = true,
): { toAdd: ReminderRule[]; skipped: number } {
  const wanted = PRESETS[type === 'TARGET' ? 'TARGET' : 'OPEN'][preset].filter(
    (p) => !existing.some((r) => sameRule(r, p)),
  );
  const room = Math.max(0, MAX_RULES - existing.length);
  return {
    toAdd: wanted.slice(0, room).map((p) => ({ ...p, timeOfDay, enabled })),
    skipped: Math.max(0, wanted.length - room),
  };
}

/** Corpo enviado à API (ON_TARGET não leva `value`). */
export function toRequestBody(r: ReminderRule): Record<string, unknown> {
  return {
    kind: r.kind,
    ...(r.kind === 'ON_TARGET' ? {} : { value: r.value }),
    timeOfDay: r.timeOfDay,
    enabled: r.enabled,
  };
}

/** Ordem estável para exibir: por tipo e depois valor decrescente nos "faltando", crescente nos demais. */
export function sortRules(rules: ReminderRule[]): ReminderRule[] {
  const order: ReminderKind[] = ['DAYS_BEFORE', 'ON_TARGET', 'FINAL_COUNTDOWN', 'MILESTONE', 'ANNIVERSARY'];
  return [...rules].sort((a, b) => {
    const k = order.indexOf(a.kind) - order.indexOf(b.kind);
    if (k !== 0) return k;
    const d = (a.value ?? 0) - (b.value ?? 0);
    return a.kind === 'DAYS_BEFORE' ? -d : d;
  });
}

/** Todas as regras silenciadas = contador silenciado. Sem regras, não está silenciado. */
export const isMuted = (rules: ReminderRule[]) => rules.length > 0 && rules.every((r) => !r.enabled);
