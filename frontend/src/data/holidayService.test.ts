import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const me = vi.hoisted(() => ({ value: { holidaysEnabled: false, holidaysDismissed: [] as string[] } }));
const patch = vi.hoisted(() => vi.fn(async (p: Record<string, unknown>) => {
  Object.assign(me.value, p);
}));
vi.mock('../api/endpoints', () => ({
  api: { me: async () => ({ id: 'u1', ...me.value }), setHolidayPrefs: patch },
}));
vi.mock('../sync/engine', () => ({ requestSync: async () => {} }));

import { holidayCounterId } from '../domain/holidays';
import { setLanguage } from '../i18n';
import { replaceSession } from '../sync/store';
import { db } from './db';
import {
  adoptAccountScope,
  deleteCounterAndDismiss,
  LOCAL_SCOPE,
  refreshHolidays,
  setHolidaysEnabled,
} from './holidayService';
import { createCounter, updateCounter } from './repo';

const SP = 'America/Sao_Paulo';
const DEC10 = new Date('2026-12-10T15:00:00Z');

beforeEach(async () => {
  vi.stubEnv('TZ', SP);
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: SP } as Intl.ResolvedDateTimeFormatOptions);
  await Promise.all([db.counters.clear(), db.events.clear(), db.audit.clear(), db.queue.clear(), db.meta.clear()]);
  replaceSession({ status: 'guest' });
  setLanguage('pt-BR');
  me.value = { holidaysEnabled: false, holidaysDismissed: [] };
  patch.mockClear();
});

const holidays = async () => (await db.counters.toArray()).filter((c) => c.source === 'HOLIDAY');

describe('feriados (visitante)', () => {
  it('desligado não cria nada; ligar em 10/12/2026 cria só o Natal (TST-072)', async () => {
    await refreshHolidays(DEC10);
    expect(await holidays()).toHaveLength(0);
    await setHolidaysEnabled(true, DEC10);
    const [natal, ...rest] = await holidays();
    expect(rest).toHaveLength(0);
    expect(natal).toMatchObject({
      name: 'Natal', type: 'TARGET', startDate: '2026-12-10', targetDate: '2026-12-25',
      holidayKey: '2026-12-25:NATAL', timezoneId: SP, id: holidayCounterId(LOCAL_SCOPE, '2026-12-25:NATAL'),
    });
  });

  it('rodar duas vezes não duplica (TST-076)', async () => {
    await setHolidaysEnabled(true, DEC10);
    await refreshHolidays(DEC10);
    await refreshHolidays(DEC10);
    expect(await holidays()).toHaveLength(1);
  });

  it('dia seguinte remove; virada de mês cria os novos (TST-074/075)', async () => {
    await setHolidaysEnabled(true, DEC10);
    await refreshHolidays(new Date('2026-12-25T15:00:00Z'));
    expect(await holidays()).toHaveLength(1); // dia do feriado fica
    await refreshHolidays(new Date('2026-12-26T15:00:00Z'));
    expect(await holidays()).toHaveLength(0);
    await refreshHolidays(new Date('2027-01-01T15:00:00Z'));
    expect((await holidays()).map((c) => c.holidayKey)).toEqual(['2027-01-01:CONFRATERNIZACAO']);
  });

  it('apagar dispensa; desligar e ligar restaura (TST-077)', async () => {
    await setHolidaysEnabled(true, DEC10);
    const [c] = await holidays();
    await deleteCounterAndDismiss(c.id, DEC10);
    await refreshHolidays(DEC10);
    expect(await holidays()).toHaveLength(0);
    await setHolidaysEnabled(false, DEC10);
    await setHolidaysEnabled(true, DEC10);
    expect(await holidays()).toHaveLength(1);
  });

  it('desligar remove só HOLIDAY (TST-078) e nome editado é preservado (TST-079)', async () => {
    const mine = await createCounter({ name: 'Meu', type: 'CONTINUOUS', startDate: '2026-01-01', timezoneId: SP }, DEC10);
    await setHolidaysEnabled(true, DEC10);
    const [c] = await holidays();
    await updateCounter(c.id, { name: 'Natal da família', color: '#ff0000' }, DEC10);
    await refreshHolidays(DEC10);
    expect((await db.counters.get(c.id))?.name).toBe('Natal da família');
    await setHolidaysEnabled(false, DEC10);
    expect(await holidays()).toHaveLength(0);
    expect(await db.counters.get(mine.id)).toBeDefined();
  });

  it('usa o fuso, não UTC (TST-080)', async () => {
    // 01/01/2027 01:00 UTC ainda é 31/12/2026 em São Paulo: sem Confraternização, só o Natal já passou.
    await setHolidaysEnabled(true, new Date('2027-01-01T01:00:00Z'));
    expect(await holidays()).toHaveLength(0);
  });
});

describe('feriados (conta)', () => {
  const login = () => replaceSession({ status: 'authenticated', user: { id: 'u1', email: 'a@b.c', emailVerified: true } });

  it('valor da conta vale; ids usam o escopo da conta e entram na fila', async () => {
    login();
    me.value.holidaysEnabled = true;
    await refreshHolidays(DEC10);
    const [c] = await holidays();
    expect(c.id).toBe(holidayCounterId('u1', '2026-12-25:NATAL'));
    const ops = await db.queue.toArray();
    expect(ops[0]).toMatchObject({ type: 'CREATE_COUNTER', payload: { source: 'HOLIDAY', holidayKey: '2026-12-25:NATAL' } });
  });

  it('desligar envia PATCH e limpa dispensados; exclusão enfileira DELETE', async () => {
    login();
    me.value.holidaysEnabled = true;
    await refreshHolidays(DEC10);
    await db.queue.clear();
    await setHolidaysEnabled(false, DEC10);
    expect(patch).toHaveBeenCalledWith({ holidaysEnabled: false, holidaysDismissed: [] });
    expect((await db.queue.toArray())[0].type).toBe('DELETE_COUNTER');
  });

  it('visitante que cria conta: descarta os locais e recria com o escopo da conta (TST-083)', async () => {
    await setHolidaysEnabled(true, DEC10);
    const guestId = (await holidays())[0].id;
    login();
    await adoptAccountScope('u1', { adoptLocal: true });
    expect(patch).toHaveBeenCalledWith({ holidaysEnabled: true, holidaysDismissed: [] });
    expect(await db.counters.get(guestId)).toBeUndefined();
    await refreshHolidays(DEC10);
    expect((await holidays())[0].id).toBe(holidayCounterId('u1', '2026-12-25:NATAL'));
  });
});
