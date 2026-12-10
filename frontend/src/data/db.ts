import Dexie, { type Table } from 'dexie';
import type { AuditEntry, Counter, CounterEvent } from '../domain/types';
import type { QueueOp } from '../sync/types';

/**
 * IndexedDB local. A fila de sincronização fica em store própria,
 * separada de contadores e eventos.
 */
export class AppDB extends Dexie {
  counters!: Table<Counter, string>;
  events!: Table<CounterEvent, string>;
  audit!: Table<AuditEntry, string>;
  queue!: Table<QueueOp, number>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor(name = 'contador') {
    super(name);
    this.version(1).stores({
      counters: 'id, favorite, createdAt',
      events: 'id, counterId, eventDate',
      audit: 'id, counterId, createdAt',
    });
    this.version(2).stores({
      counters: 'id, favorite, createdAt',
      events: 'id, counterId, eventDate',
      audit: 'id, counterId, createdAt',
      queue: '++seq, counterId, status',
      meta: 'key',
    });
    // RN029: `source` e `holidayKey` (aditivo; nenhum dado é reescrito).
    this.version(3).stores({
      counters: 'id, favorite, createdAt, source, holidayKey',
      events: 'id, counterId, eventDate',
      audit: 'id, counterId, createdAt',
      queue: '++seq, counterId, status',
      meta: 'key',
    });
  }
}

export const db = new AppDB();

/** UUID v4; `crypto.randomUUID` só existe em contexto seguro (não em http na rede local). */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0'));
  return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-${h.slice(6, 8).join('')}-${h.slice(8, 10).join('')}-${h.slice(10).join('')}`;
}
