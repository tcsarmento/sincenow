import { ApiError, NetworkError } from '../api/client';
import { api } from '../api/endpoints';
import { db } from '../data/db';
import type { AuditEntry, Counter, CounterEvent } from '../domain/types';
import { META_SYNC_USER, getMeta } from './meta';
import { getState, setState } from './store';
import type { QueueOp, ServerCounter } from './types';

const RESET_BATCH = 100;

let running: Promise<void> | null = null;
let again = false;

/** Pede uma sincronização. Várias chamadas seguidas viram uma rodada, mais uma de repetição se algo mudou no meio. */
export function requestSync(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await runOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function runOnce(): Promise<void> {
  const { session } = getState();
  if (session.status !== 'authenticated' || !session.user) return;
  if (!session.user.emailVerified) {
    setState({ sync: { phase: 'needs-verification' } });
    return;
  }
  // Só sincroniza depois do consentimento: a conta atual precisa ser a dona do estado local.
  if ((await getMeta<string>(META_SYNC_USER)) !== session.user.id) return;

  setState({ sync: { phase: 'syncing', error: undefined } });
  try {
    await pushQueue();
    await pull();
    setState({ sync: { phase: 'idle', lastSyncAt: new Date().toISOString(), error: undefined } });
  } catch (e) {
    handleError(e);
  }
}

function handleError(e: unknown): void {
  if (e instanceof NetworkError) {
    setState({ sync: { phase: 'offline' } });
  } else if (e instanceof ApiError && e.status === 403 && e.code === 'EMAIL_NOT_VERIFIED') {
    setState({ session: { user: { ...getState().session.user!, emailVerified: false } }, sync: { phase: 'needs-verification' } });
  } else if (e instanceof ApiError && e.status === 401) {
    setState({ sync: { phase: 'idle' } }); // a sessão expirou; o aviso vem de onSessionExpired
  } else if (e instanceof ApiError) {
    setState({ sync: { phase: 'error', error: e.code } });
  } else {
    setState({ sync: { phase: 'error', error: 'UNKNOWN' } });
    console.error(e);
  }
}

// ---------- envio ----------

async function refreshCounterStatus(counterId: string): Promise<void> {
  const counter = await db.counters.get(counterId);
  if (!counter) return;
  const ops = await db.queue.where('counterId').equals(counterId).toArray();
  const status = ops.some((o) => o.status === 'CONFLICT') ? 'CONFLICT' : ops.length ? 'PENDING' : 'SYNCED';
  if (counter.syncStatus !== status) await db.counters.update(counterId, { syncStatus: status });
}

async function finish(op: QueueOp, serverVersion?: number): Promise<void> {
  await db.transaction('rw', db.queue, db.counters, async () => {
    await db.queue.delete(op.seq!);
    if (serverVersion !== undefined) await db.counters.update(op.counterId, { version: serverVersion });
    await refreshCounterStatus(op.counterId);
  });
}

async function markConflict(op: QueueOp, reason: string, current?: ServerCounter): Promise<void> {
  await db.transaction('rw', db.queue, db.counters, async () => {
    await db.queue.update(op.seq!, { status: 'CONFLICT', attempts: op.attempts + 1, conflict: { reason, current } });
    await refreshCounterStatus(op.counterId);
  });
}

const isAuthed = () => getState().session.status === 'authenticated';

async function pushQueue(): Promise<void> {
  while (isAuthed()) {
    const all = await db.queue.orderBy('seq').toArray();
    // Um contador com conflito espera a decisão do usuário; as operações dele não passam à frente.
    const blocked = new Set(all.filter((o) => o.status === 'CONFLICT').map((o) => o.counterId));
    const ops = all.filter((o) => o.status === 'PENDING' && !blocked.has(o.counterId));
    if (!ops.length) return;
    const op = ops[0];
    switch (op.type) {
      case 'CREATE_COUNTER':
        await pushCreate(op);
        break;
      case 'UPDATE_COUNTER':
        await pushUpdate(op);
        break;
      case 'START_DATE_CHANGE':
        await pushStartDate(op);
        break;
      case 'RESET_EVENT':
        await pushResets(takeWhile(ops, 'RESET_EVENT', RESET_BATCH));
        break;
      case 'DELETE_COUNTER':
        await pushDelete(op);
        break;
    }
  }
}

function takeWhile(ops: QueueOp[], type: QueueOp['type'], max: number): QueueOp[] {
  const out: QueueOp[] = [];
  for (const op of ops) {
    if (op.type !== type || out.length >= max) break;
    out.push(op);
  }
  return out;
}

function validationReason(e: ApiError): string {
  return e.codes[0] ?? e.code;
}

async function pushCreate(op: QueueOp): Promise<void> {
  try {
    const dto = await api.createCounter(op.payload);
    await finish(op, dto.version);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 400 || e.status === 409)) return markConflict(op, validationReason(e));
    throw e;
  }
}

async function pushUpdate(op: QueueOp): Promise<void> {
  const counter = await db.counters.get(op.counterId);
  if (!counter) return finish(op);
  try {
    const dto = await api.patchCounter(op.counterId, { expectedVersion: counter.version, ...op.payload });
    await finish(op, dto.version);
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 409 && e.code === 'VERSION_CONFLICT') return markConflict(op, 'VERSION_CONFLICT', e.details as ServerCounter);
      if (e.status === 404) return markConflict(op, 'COUNTER_NOT_FOUND');
      if (e.status === 400) return markConflict(op, validationReason(e));
    }
    throw e;
  }
}

async function pushStartDate(op: QueueOp): Promise<void> {
  const counter = await db.counters.get(op.counterId);
  if (!counter) return finish(op);
  const res = await api.sync({
    startDateChanges: [
      {
        counterId: op.counterId,
        newStartDate: op.payload.newStartDate,
        clientChangedAt: op.payload.clientChangedAt,
        expectedVersion: counter.version,
      },
    ],
  });
  const r = res.startDateChanges[0];
  if (r?.status === 'ACCEPTED') return finish(op, r.current?.version);
  if (r?.status === 'CONFLICT') return markConflict(op, 'VERSION_CONFLICT', r.current);
  return markConflict(op, r?.reasons[0] ?? 'NO_RESULT');
}

async function pushResets(batch: QueueOp[]): Promise<void> {
  const res = await api.sync({
    events: batch.map((o) => ({
      eventId: o.payload.eventId,
      counterId: o.counterId,
      clientEventAt: o.payload.clientEventAt,
      timezoneId: o.payload.timezoneId,
    })),
  });
  const byRef = new Map(res.events.map((r) => [r.ref, r]));
  for (const op of batch) {
    const eventId = op.payload.eventId as string;
    const r = byRef.get(eventId);
    if (r && (r.status === 'ACCEPTED' || r.status === 'DUPLICATE')) {
      await db.events.update(eventId, { syncStatus: 'SYNCED' });
      await finish(op);
    } else {
      await db.events.update(eventId, { syncStatus: 'CONFLICT' });
      await markConflict(op, r?.reasons[0] ?? 'NO_RESULT');
    }
  }
}

async function pushDelete(op: QueueOp): Promise<void> {
  try {
    await api.deleteCounter(op.counterId);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) throw e;
  }
  await finish(op);
}

// ---------- recebimento ----------

export function toLocalCounter(s: ServerCounter): Counter {
  return {
    id: s.id,
    name: s.name,
    description: s.description,
    type: s.type,
    startDate: s.startDate,
    targetDate: s.targetDate,
    timezoneId: s.timezoneId,
    icon: s.icon || undefined,
    color: s.color || undefined,
    favorite: s.favorite,
    version: s.version,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    syncStatus: 'SYNCED',
    ...(s.source === 'HOLIDAY' && { source: 'HOLIDAY' as const, holidayKey: s.holidayKey ?? undefined }),
  };
}

/** Substitui contador, eventos e auditoria locais pelo estado do servidor (só quando não há pendências). */
export async function applyServerState(s: ServerCounter): Promise<boolean> {
  const [events, audit] = await Promise.all([api.getEvents(s.id), api.getAudit(s.id)]);
  const localEvents: CounterEvent[] = events.map((e) => ({
    id: e.id,
    counterId: e.counterId,
    eventType: 'RESET',
    eventDate: new Date(e.eventDate).toISOString(),
    timezoneId: s.timezoneId,
    origin: e.origin,
    description: e.description,
    syncStatus: 'SYNCED',
  }));
  const localAudit: AuditEntry[] = audit
    .filter((a) => a.action === 'START_DATE_CHANGED')
    .map((a) => ({
      id: a.id,
      counterId: s.id,
      action: 'START_DATE_CHANGED',
      oldValue: JSON.parse(a.oldValue ?? '{}'),
      newValue: JSON.parse(a.newValue ?? '{}'),
      createdAt: a.createdAt,
    }));

  return db.transaction('rw', db.counters, db.events, db.audit, db.queue, async () => {
    // O usuário pode ter editado enquanto buscávamos: pendência local vence, e vai no próximo envio.
    if ((await db.queue.where('counterId').equals(s.id).count()) > 0) return false;
    await db.counters.put(toLocalCounter(s));
    await db.events.where('counterId').equals(s.id).delete();
    await db.events.bulkPut(localEvents);
    await db.audit.where('counterId').equals(s.id).delete();
    await db.audit.bulkPut(localAudit);
    return true;
  });
}

async function pull(): Promise<void> {
  const server = await api.listCounters();
  const serverIds = new Set(server.map((c) => c.id));
  const withOps = new Set((await db.queue.toArray()).map((o) => o.counterId));

  for (const s of server) {
    if (withOps.has(s.id)) continue;
    const local = await db.counters.get(s.id);
    const localLast = Math.max(
      0,
      ...(await db.events.where('counterId').equals(s.id).toArray()).map((e) => Date.parse(e.eventDate)),
    );
    const serverLast = s.lastResetAt ? Date.parse(s.lastResetAt) : 0;
    if (!local || local.version !== s.version || localLast !== serverLast) await applyServerState(s);
  }

  // Sincronizado antes e sumiu do servidor: foi excluído em outro dispositivo.
  for (const l of await db.counters.toArray()) {
    if (serverIds.has(l.id) || withOps.has(l.id) || l.syncStatus !== 'SYNCED') continue;
    if ((await db.queue.where('counterId').equals(l.id).count()) > 0) continue;
    await db.transaction('rw', db.counters, db.events, db.audit, async () => {
      await db.events.where('counterId').equals(l.id).delete();
      await db.audit.where('counterId').equals(l.id).delete();
      await db.counters.delete(l.id);
    });
  }
}
