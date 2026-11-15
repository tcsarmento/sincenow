import { api } from '../api/endpoints';
import { db } from '../data/db';
import { applyServerState, toLocalCounter } from './engine';
import { createSnapshot, rebuildQueueFromLocal } from './queue';
import { emitLocalChange } from './signal';
import type { QueueOp } from './types';

/** Decisões do usuário sobre operações que o servidor recusou ou que colidiram com outro dispositivo. */

export type ConflictKind = 'VERSION' | 'EVENT' | 'CREATE' | 'OTHER';
export type Resolution = 'mine' | 'server' | 'now' | 'discard' | 'recreate' | 'delete-local';

export function conflictKind(op: QueueOp): ConflictKind {
  if (op.conflict?.reason === 'VERSION_CONFLICT') return 'VERSION';
  if (op.type === 'RESET_EVENT') return 'EVENT';
  if (op.type === 'CREATE_COUNTER') return 'CREATE';
  return 'OTHER';
}

async function removeCounterOps(counterId: string): Promise<void> {
  await db.queue.where('counterId').equals(counterId).delete();
}

export async function resolveConflict(op: QueueOp, resolution: Resolution): Promise<void> {
  const id = op.counterId;
  switch (resolution) {
    case 'mine': {
      // Aceita a versão do servidor como base e reenvia a minha alteração por cima.
      const cur = op.conflict?.current;
      await db.transaction('rw', db.queue, db.counters, async () => {
        if (cur) await db.counters.update(id, { version: cur.version });
        await db.queue.update(op.seq!, { status: 'PENDING', conflict: undefined });
        await db.counters.update(id, { syncStatus: 'PENDING' });
      });
      break;
    }
    case 'server': {
      const cur = op.conflict?.current;
      await removeCounterOps(id);
      if (cur) {
        await db.counters.put(toLocalCounter(cur));
        await applyServerState(cur);
      } else {
        await db.counters.update(id, { syncStatus: 'SYNCED' }); // a próxima sincronização remove o que não existe no servidor
      }
      break;
    }
    case 'now': {
      // Registra o reset agora, no horário do servidor, com o mesmo id do evento recusado.
      await api.reset(id, op.payload.eventId as string);
      await db.transaction('rw', db.queue, db.events, db.counters, async () => {
        await db.queue.delete(op.seq!);
        await db.events.update(op.payload.eventId as string, { syncStatus: 'SYNCED' });
        const remaining = await db.queue.where('counterId').equals(id).toArray();
        await db.counters.update(id, {
          syncStatus: remaining.some((o) => o.status === 'CONFLICT') ? 'CONFLICT' : remaining.length ? 'PENDING' : 'SYNCED',
        });
      });
      break;
    }
    case 'discard': {
      const eventId = op.payload.eventId as string | undefined;
      await db.transaction('rw', db.queue, db.events, db.counters, async () => {
        await db.queue.delete(op.seq!);
        if (eventId) await db.events.delete(eventId);
        const remaining = await db.queue.where('counterId').equals(id).toArray();
        await db.counters.update(id, {
          syncStatus: remaining.some((o) => o.status === 'CONFLICT') ? 'CONFLICT' : remaining.length ? 'PENDING' : 'SYNCED',
        });
      });
      break;
    }
    case 'recreate': {
      // Refaz só este contador no servidor: criação + resets locais.
      const counter = await db.counters.get(id);
      if (!counter) break;
      const events = (await db.events.where('counterId').equals(id).toArray()).sort((a, b) => (a.eventDate < b.eventDate ? -1 : 1));
      await db.transaction('rw', db.queue, db.counters, db.events, async () => {
        await removeCounterOps(id);
        const now = new Date().toISOString();
        await db.queue.add({ type: 'CREATE_COUNTER', counterId: id, payload: createSnapshot(counter), createdAt: now, attempts: 0, status: 'PENDING' });
        for (const e of events) {
          await db.queue.add({
            type: 'RESET_EVENT', counterId: id, createdAt: now, attempts: 0, status: 'PENDING',
            payload: { eventId: e.id, clientEventAt: e.eventDate, timezoneId: e.timezoneId },
          });
        }
        await db.events.where('counterId').equals(id).modify({ syncStatus: 'PENDING' });
        await db.counters.update(id, { version: 0, syncStatus: 'PENDING' });
      });
      break;
    }
    case 'delete-local': {
      await db.transaction('rw', db.queue, db.counters, db.events, db.audit, async () => {
        await removeCounterOps(id);
        await db.events.where('counterId').equals(id).delete();
        await db.audit.where('counterId').equals(id).delete();
        await db.counters.delete(id);
      });
      break;
    }
  }
  emitLocalChange();
}

export { rebuildQueueFromLocal };
