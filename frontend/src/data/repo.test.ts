import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { calculate } from '../domain/calc';
import { ValidationError } from '../domain/validation';
import { changeStartDate, createCounter, deleteCounter, resetCounter, updateCounter } from './repo';

const SP = 'America/Sao_Paulo';
const NOW = new Date('2026-11-15T12:00:00Z');

beforeEach(async () => {
  await Promise.all([db.counters.clear(), db.events.clear(), db.audit.clear(), db.queue.clear()]);
});

const resettable = (extra = {}) =>
  createCounter({ name: 'Dias sem brigar', type: 'RESETTABLE', startDate: '2026-10-01', timezoneId: SP, ...extra }, NOW);

describe('criação', () => {
  it('guarda o fuso e começa pendente na versão 0', async () => {
    const c = await resettable();
    expect(c.timezoneId).toBe(SP);
    expect(c.version).toBe(0);
    expect(c.syncStatus).toBe('PENDING');
    expect(await db.counters.count()).toBe(1);
  });

  it('rejeita dados inválidos', async () => {
    await expect(createCounter({ name: '', type: 'CONTINUOUS', startDate: '2026-10-01', timezoneId: SP }, NOW)).rejects.toBeInstanceOf(ValidationError);
    await expect(createCounter({ name: 'X', type: 'CONTINUOUS', startDate: '2027-01-01', timezoneId: SP }, NOW)).rejects.toMatchObject({ codes: ['START_DATE_FUTURE'] });
  });
});

describe('TST-005/006: reset', () => {
  it('registra evento agora e zera a contagem', async () => {
    const c = await resettable();
    const ev = await resetCounter(c.id, NOW);
    expect(ev.eventDate).toBe(NOW.toISOString());
    expect(ev.origin).toBe('OFFLINE');
    const events = await db.events.toArray();
    expect(calculate(c, events, NOW).days).toBe(0);
  });

  it('só existe para contadores reiniciáveis', async () => {
    const c = await createCounter({ name: 'Aniversário', type: 'CONTINUOUS', startDate: '2026-10-01', timezoneId: SP }, NOW);
    await expect(resetCounter(c.id, NOW)).rejects.toMatchObject({ codes: ['RESET_NOT_ALLOWED'] });
  });
});

describe('RN013: alterar data inicial', () => {
  it('audita, marca como pendente e não cria reset', async () => {
    const c = await resettable();
    const saved = await changeStartDate(c.id, '2026-09-01', NOW);
    expect(saved.version).toBe(0); // a versão é a do servidor
    expect(saved.syncStatus).toBe('PENDING');
    expect(await db.events.count()).toBe(0);
    const [entry] = await db.audit.toArray();
    expect(entry).toMatchObject({
      action: 'START_DATE_CHANGED',
      oldValue: { startDate: '2026-10-01' },
      newValue: { startDate: '2026-09-01' },
    });
  });

  it('TST-003: preserva a contagem desde o último reset', async () => {
    const c = await resettable();
    await resetCounter(c.id, new Date('2026-11-01T15:00:00Z'));
    const saved = await changeStartDate(c.id, '2026-01-01', NOW);
    expect(calculate(saved, await db.events.toArray(), NOW).days).toBe(14);
  });

  it('TST-004: rejeita data futura e não altera nada', async () => {
    const c = await resettable();
    await expect(changeStartDate(c.id, '2026-12-01', NOW)).rejects.toMatchObject({ codes: ['START_DATE_FUTURE'] });
    expect((await db.counters.get(c.id))!.startDate).toBe('2026-10-01');
    expect(await db.audit.count()).toBe(0);
  });

  it('mesma data não gera versão nem auditoria', async () => {
    const c = await resettable();
    await changeStartDate(c.id, '2026-10-01', NOW);
    expect((await db.counters.get(c.id))!.version).toBe(0);
    expect(await db.audit.count()).toBe(0);
  });

  it('TARGET: a data inicial não altera a data-alvo', async () => {
    const c = await createCounter({ name: 'Viagem', type: 'TARGET', startDate: '2026-01-01', targetDate: '2026-12-25', timezoneId: SP }, NOW);
    const saved = await changeStartDate(c.id, '2026-06-01', NOW);
    expect(saved.targetDate).toBe('2026-12-25');
  });
});

describe('edição e exclusão', () => {
  it('não permite mudar o fuso por updateCounter', async () => {
    const c = await resettable();
    const saved = await updateCounter(c.id, { name: 'Novo nome', timezoneId: 'Asia/Tokyo' } as never, NOW);
    expect(saved.name).toBe('Novo nome');
    expect(saved.timezoneId).toBe(SP);
  });

  it('exclui contador, eventos e auditoria', async () => {
    const c = await resettable();
    await resetCounter(c.id, NOW);
    await changeStartDate(c.id, '2026-09-01', NOW);
    await deleteCounter(c.id);
    expect(await db.counters.count()).toBe(0);
    expect(await db.events.count()).toBe(0);
    expect(await db.audit.count()).toBe(0);
  });
});
