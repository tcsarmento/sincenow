import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../data/db';
import { changeStartDate, createCounter, deleteCounter, resetCounter, updateCounter } from '../data/repo';
import { rebuildQueueFromLocal } from './queue';

const SP = 'America/Sao_Paulo';
const NOW = new Date('2026-11-15T12:00:00Z');

beforeEach(async () => {
  await Promise.all([db.counters.clear(), db.events.clear(), db.audit.clear(), db.queue.clear(), db.meta.clear()]);
});

const types = async () => (await db.queue.orderBy('seq').toArray()).map((o) => o.type);

const make = (type: 'RESETTABLE' | 'CONTINUOUS' = 'RESETTABLE') =>
  createCounter({ name: 'Dias sem brigar', type, startDate: '2026-10-01', timezoneId: SP }, NOW);

describe('fila de operações', () => {
  it('cada mudança local entra na fila, na ordem', async () => {
    const c = await make();
    await resetCounter(c.id, NOW);
    await changeStartDate(c.id, '2026-09-01', NOW);
    expect(await types()).toEqual(['CREATE_COUNTER', 'RESET_EVENT', 'START_DATE_CHANGE']);

    const [, reset, start] = await db.queue.orderBy('seq').toArray();
    expect(reset.payload).toMatchObject({ clientEventAt: NOW.toISOString(), timezoneId: SP });
    expect(start.payload).toMatchObject({ newStartDate: '2026-09-01' });
  });

  it('a criação guarda o estado inicial; a troca de data vira operação própria', async () => {
    const c = await make();
    await changeStartDate(c.id, '2026-09-01', NOW);
    const [create] = await db.queue.orderBy('seq').toArray();
    expect(create.payload.startDate).toBe('2026-10-01');
  });

  it('edições antes do primeiro envio entram na criação', async () => {
    const c = await make();
    await updateCounter(c.id, { name: 'Novo nome', favorite: true }, NOW);
    expect(await types()).toEqual(['CREATE_COUNTER']);
    const [create] = await db.queue.toArray();
    expect(create.payload).toMatchObject({ name: 'Novo nome', favorite: true });
  });

  it('edições depois do envio colapsam numa só atualização', async () => {
    const c = await make();
    await db.queue.clear(); // como se a criação já tivesse sido enviada
    await updateCounter(c.id, { name: 'A' }, NOW);
    await updateCounter(c.id, { name: 'B', favorite: true }, NOW);
    expect(await types()).toEqual(['UPDATE_COUNTER']);
    expect((await db.queue.toArray())[0].payload).toMatchObject({ name: 'B', favorite: true });
  });

  it('excluir um contador que nunca foi enviado não deixa rastro', async () => {
    const c = await make();
    await resetCounter(c.id, NOW);
    await deleteCounter(c.id, NOW);
    expect(await db.queue.count()).toBe(0);
  });

  it('excluir um contador já enviado vira uma única exclusão', async () => {
    const c = await make();
    await db.queue.clear();
    await updateCounter(c.id, { name: 'X' }, NOW);
    await resetCounter(c.id, NOW);
    await deleteCounter(c.id, NOW);
    expect(await types()).toEqual(['DELETE_COUNTER']);
  });

  it('mudanças locais não alteram a versão do servidor', async () => {
    const c = await make();
    await changeStartDate(c.id, '2026-09-01', NOW);
    await updateCounter(c.id, { name: 'Y' }, NOW);
    expect((await db.counters.get(c.id))!.version).toBe(0);
  });
});

describe('RN016: refazer a fila a partir dos dados locais', () => {
  it('cada contador vira criação, cada reset vira evento e tudo volta a PENDING com versão 0', async () => {
    const a = await make();
    const b = await createCounter(
      { name: 'Dias sem fumar', type: 'CONTINUOUS', startDate: '2026-10-01', timezoneId: SP },
      new Date(NOW.getTime() + 1000),
    );
    await resetCounter(a.id, new Date('2026-11-01T15:00:00Z'));
    await resetCounter(a.id, NOW);
    // simula um estado já sincronizado, com versões do servidor
    await db.queue.clear();
    await db.counters.toCollection().modify({ version: 7, syncStatus: 'SYNCED' });
    await db.events.toCollection().modify({ syncStatus: 'SYNCED' });

    await rebuildQueueFromLocal(NOW);

    expect(await types()).toEqual(['CREATE_COUNTER', 'RESET_EVENT', 'RESET_EVENT', 'CREATE_COUNTER']);
    const resets = (await db.queue.toArray()).filter((o) => o.type === 'RESET_EVENT');
    expect(resets.map((o) => o.payload.clientEventAt)).toEqual(['2026-11-01T15:00:00.000Z', NOW.toISOString()]); // cronológico
    for (const c of await db.counters.toArray()) {
      expect(c.version).toBe(0);
      expect(c.syncStatus).toBe('PENDING');
    }
    expect((await db.events.toArray()).every((e) => e.syncStatus === 'PENDING')).toBe(true);
    expect(await db.counters.count()).toBe(2); // os dados locais continuam
    expect(b.id).toBeTruthy();
  });

  it('ao trocar de conta, os ids são regenerados e os vínculos preservados', async () => {
    const a = await make();
    await resetCounter(a.id, NOW);
    await changeStartDate(a.id, '2026-09-01', NOW);

    await rebuildQueueFromLocal(NOW, { reassignIds: true });

    const [counter] = await db.counters.toArray();
    expect(counter.id).not.toBe(a.id);
    expect(await db.counters.get(a.id)).toBeUndefined();
    const [event] = await db.events.toArray();
    expect(event.counterId).toBe(counter.id);
    const [audit] = await db.audit.toArray();
    expect(audit.counterId).toBe(counter.id);
    expect((await db.queue.toArray()).every((o) => o.counterId === counter.id)).toBe(true);
    expect(counter).toMatchObject({ startDate: '2026-09-01', syncStatus: 'PENDING', version: 0 });
  });
});
