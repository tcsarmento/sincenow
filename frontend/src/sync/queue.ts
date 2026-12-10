import { db, newId } from '../data/db';
import type { Counter, CounterEvent } from '../domain/types';
import type { QueueOp } from './types';

/**
 * Fila de operações pendentes de envio. Todas as funções de escrita precisam rodar dentro de uma
 * transação Dexie que inclua `db.queue` (o repositório faz isso junto da própria mudança).
 */

/** Estado do contador no momento da criação; as mudanças posteriores seguem como operações próprias. */
export function createSnapshot(c: Counter): Record<string, unknown> {
  return {
    id: c.id,
    name: c.name,
    description: c.description ?? '',
    type: c.type,
    startDate: c.startDate,
    targetDate: c.type === 'TARGET' ? c.targetDate : undefined,
    timezoneId: c.timezoneId,
    icon: c.icon ?? '',
    color: c.color ?? '',
    favorite: c.favorite,
    ...(c.source === 'HOLIDAY' && { source: 'HOLIDAY', holidayKey: c.holidayKey }),
  };
}

export function editableFields(c: Counter): Record<string, unknown> {
  return {
    name: c.name,
    description: c.description ?? '',
    targetDate: c.type === 'TARGET' ? c.targetDate : undefined,
    icon: c.icon ?? '',
    color: c.color ?? '',
    favorite: c.favorite,
  };
}

function newOp(type: QueueOp['type'], counterId: string, payload: Record<string, unknown>, now: Date): QueueOp {
  return { type, counterId, payload, createdAt: now.toISOString(), attempts: 0, status: 'PENDING' };
}

export async function enqueueCreate(counter: Counter, now: Date): Promise<void> {
  await db.queue.add(newOp('CREATE_COUNTER', counter.id, createSnapshot(counter), now));
}

/** Edições comuns: se a criação ainda não foi enviada, entram nela; senão, colapsam numa única atualização. */
export async function enqueueUpdate(counter: Counter, now: Date): Promise<void> {
  const ops = await db.queue.where('counterId').equals(counter.id).toArray();
  const create = ops.find((o) => o.type === 'CREATE_COUNTER');
  if (create) {
    const fields = editableFields(counter);
    await db.queue.update(create.seq!, { payload: { ...create.payload, ...fields } });
    return;
  }
  const update = ops.find((o) => o.type === 'UPDATE_COUNTER' && o.status === 'PENDING');
  if (update) {
    await db.queue.update(update.seq!, { payload: editableFields(counter) });
    return;
  }
  await db.queue.add(newOp('UPDATE_COUNTER', counter.id, editableFields(counter), now));
}

export async function enqueueStartDate(counterId: string, newStartDate: string, now: Date): Promise<void> {
  await db.queue.add(newOp('START_DATE_CHANGE', counterId, { newStartDate, clientChangedAt: now.toISOString() }, now));
}

export async function enqueueReset(event: CounterEvent, now: Date): Promise<void> {
  await db.queue.add(
    newOp(
      'RESET_EVENT',
      event.counterId,
      { eventId: event.id, clientEventAt: event.eventDate, timezoneId: event.timezoneId },
      now,
    ),
  );
}

/** Contador que nunca chegou ao servidor some da fila inteira; os demais viram uma única exclusão. */
export async function enqueueDelete(counterId: string, now: Date): Promise<void> {
  const ops = await db.queue.where('counterId').equals(counterId).toArray();
  const neverSent = ops.some((o) => o.type === 'CREATE_COUNTER');
  await db.queue.bulkDelete(ops.map((o) => o.seq!));
  if (!neverSent) await db.queue.add(newOp('DELETE_COUNTER', counterId, {}, now));
}

/**
 * Refaz a fila a partir dos dados locais (conta excluída ou trocada, RN016): cada contador vira uma criação
 * e cada reset local, um evento offline. Os contadores voltam para PENDING com versão 0.
 *
 * `reassignIds`: use ao mudar para outra conta que convive com a anterior. Os ids são chaves globais no servidor,
 * então reutilizá-los colidiria com os dados da conta antiga; cada contador, evento e auditoria ganha id novo.
 */
export async function rebuildQueueFromLocal(now: Date, opts: { reassignIds?: boolean } = {}): Promise<void> {
  await db.transaction('rw', db.counters, db.events, db.audit, db.queue, async () => {
    await db.queue.clear();
    if (opts.reassignIds) await reassignLocalIds();
    // Ordem de criação (a chave primária é um UUID aleatório): a fila fica reproduzível.
    const counters = await db.counters.orderBy('createdAt').toArray();
    for (const c of counters) {
      await db.queue.add(newOp('CREATE_COUNTER', c.id, createSnapshot(c), now));
      const events = (await db.events.where('counterId').equals(c.id).toArray()).sort((a, b) =>
        a.eventDate < b.eventDate ? -1 : 1,
      );
      for (const e of events) await enqueueReset(e, now);
      await db.events.where('counterId').equals(c.id).modify({ syncStatus: 'PENDING' });
    }
    await db.counters.toCollection().modify({ version: 0, syncStatus: 'PENDING' });
  });
}

async function reassignLocalIds(): Promise<void> {
  for (const c of await db.counters.toArray()) {
    const id = newId();
    await db.counters.delete(c.id);
    await db.counters.add({ ...c, id });
    const events = await db.events.where('counterId').equals(c.id).toArray();
    await db.events.where('counterId').equals(c.id).delete();
    await db.events.bulkAdd(events.map((e) => ({ ...e, id: newId(), counterId: id })));
    const audit = await db.audit.where('counterId').equals(c.id).toArray();
    await db.audit.where('counterId').equals(c.id).delete();
    await db.audit.bulkAdd(audit.map((a) => ({ ...a, id: newId(), counterId: id })));
  }
}
