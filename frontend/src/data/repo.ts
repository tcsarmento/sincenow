import { db, newId } from './db';
import { localDate } from '../domain/calc';
import {
  enqueueCreate,
  enqueueDelete,
  enqueueReset,
  enqueueStartDate,
  enqueueUpdate,
} from '../sync/queue';
import { emitLocalChange } from '../sync/signal';
import type { Counter, CounterEvent, CounterType } from '../domain/types';
import {
  DESCRIPTION_MAX,
  NAME_MAX,
  ValidationError,
  validateDraft,
  validateStartDate,
  type ValidationCode,
} from '../domain/validation';

export interface NewCounter {
  /** Só para contadores de feriado (id determinístico, RN029). */
  id?: string;
  source?: 'USER' | 'HOLIDAY';
  holidayKey?: string;
  name: string;
  description?: string;
  type: CounterType;
  startDate: string;
  targetDate?: string;
  /** Padrão: fuso do dispositivo no momento da criação. Depois disso é imutável. */
  timezoneId?: string;
  icon?: string;
  color?: string;
  favorite?: boolean;
}

export type CounterPatch = Partial<
  Pick<Counter, 'name' | 'description' | 'targetDate' | 'icon' | 'color' | 'favorite'>
>;

export function deviceTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function todayIn(timezoneId: string, now = new Date()): string {
  return localDate(now, timezoneId);
}

export async function createCounter(input: NewCounter, now = new Date()): Promise<Counter> {
  const timezoneId = input.timezoneId ?? deviceTimezone();
  const codes = validateDraft({ ...input, timezoneId }, now);
  if (codes.length) throw new ValidationError(codes);

  const iso = now.toISOString();
  const counter: Counter = {
    id: input.id ?? newId(),
    name: input.name.trim(),
    description: input.description?.trim() || undefined,
    type: input.type,
    startDate: input.startDate,
    targetDate: input.type === 'TARGET' ? input.targetDate : undefined,
    timezoneId,
    icon: input.icon,
    color: input.color,
    favorite: input.favorite ?? false,
    version: 0,
    createdAt: iso,
    updatedAt: iso,
    syncStatus: 'PENDING',
    ...(input.source === 'HOLIDAY' && { source: 'HOLIDAY' as const, holidayKey: input.holidayKey }),
  };
  await db.transaction('rw', db.counters, db.queue, async () => {
    await db.counters.add(counter);
    await enqueueCreate(counter, now);
  });
  emitLocalChange();
  return counter;
}

async function getOrThrow(id: string): Promise<Counter> {
  const counter = await db.counters.get(id);
  if (!counter) throw new ValidationError(['NOT_FOUND']);
  return counter;
}

/** Edita campos que não envolvem data inicial, tipo ou fuso (esses não mudam por aqui). */
export async function updateCounter(id: string, patch: CounterPatch, now = new Date()): Promise<Counter> {
  const current = await getOrThrow(id);
  const next: Counter = {
    ...current,
    ...(patch.name !== undefined && { name: patch.name }),
    ...(patch.description !== undefined && { description: patch.description }),
    ...(patch.targetDate !== undefined && { targetDate: patch.targetDate }),
    ...(patch.icon !== undefined && { icon: patch.icon }),
    ...(patch.color !== undefined && { color: patch.color }),
    ...(patch.favorite !== undefined && { favorite: patch.favorite }),
  };
  const codes: ValidationCode[] = [];
  const name = next.name.trim();
  if (!name) codes.push('NAME_REQUIRED');
  if (name.length > NAME_MAX) codes.push('NAME_TOO_LONG');
  if ((next.description ?? '').length > DESCRIPTION_MAX) codes.push('DESCRIPTION_TOO_LONG');
  if (current.type === 'TARGET' && !next.targetDate) codes.push('TARGET_REQUIRED');
  if (codes.length) throw new ValidationError(codes);

  const saved: Counter = {
    ...next,
    name,
    description: next.description?.trim() || undefined,
    updatedAt: now.toISOString(),
    syncStatus: 'PENDING',
  };
  await db.transaction('rw', db.counters, db.queue, async () => {
    await db.counters.put(saved);
    await enqueueUpdate(saved, now);
  });
  emitLocalChange();
  return saved;
}

/**
 * `version` é a versão do servidor que este dispositivo conhece; mudanças locais não a alteram
 * (ela só muda quando o servidor confirma), e o `syncStatus` PENDING indica o que falta enviar.
 *
 * RN013: altera a data inicial sem criar RESET nem tocar eventos ou `targetDate`;
 * o histórico de reinicializações fica intacto e a mudança vai para a auditoria.
 */
export async function changeStartDate(id: string, startDate: string, now = new Date()): Promise<Counter> {
  const current = await getOrThrow(id);
  const codes = validateStartDate(current.type, startDate, current.timezoneId, now);
  if (codes.length) throw new ValidationError(codes);
  if (startDate === current.startDate) return current;

  const saved: Counter = {
    ...current,
    startDate,
    updatedAt: now.toISOString(),
    syncStatus: 'PENDING',
  };
  await db.transaction('rw', db.counters, db.audit, db.queue, async () => {
    await db.counters.put(saved);
    await enqueueStartDate(id, startDate, now);
    await db.audit.add({
      id: newId(),
      counterId: id,
      action: 'START_DATE_CHANGED',
      oldValue: { startDate: current.startDate },
      newValue: { startDate },
      createdAt: now.toISOString(),
    });
  });
  emitLocalChange();
  return saved;
}

/** RN014: só reinicia "agora"; a data é gerada aqui, nunca recebida do formulário. */
export async function resetCounter(id: string, now = new Date()): Promise<CounterEvent> {
  const counter = await getOrThrow(id);
  if (counter.type !== 'RESETTABLE') throw new ValidationError(['RESET_NOT_ALLOWED']);
  const event: CounterEvent = {
    id: newId(),
    counterId: id,
    eventType: 'RESET',
    eventDate: now.toISOString(),
    timezoneId: counter.timezoneId,
    origin: 'OFFLINE',
    syncStatus: 'PENDING',
  };
  await db.transaction('rw', db.events, db.counters, db.queue, async () => {
    await db.events.add(event);
    await db.counters.update(id, { syncStatus: 'PENDING' });
    await enqueueReset(event, now);
  });
  emitLocalChange();
  return event;
}

export async function deleteCounter(id: string, now = new Date()): Promise<void> {
  await db.transaction('rw', db.counters, db.events, db.audit, db.queue, async () => {
    await db.events.where('counterId').equals(id).delete();
    await db.audit.where('counterId').equals(id).delete();
    await db.counters.delete(id);
    await enqueueDelete(id, now);
  });
  emitLocalChange();
}
