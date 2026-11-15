/**
 * Contrato real entre o cliente de sincronização e o backend.
 * Só roda com o backend no ar:
 *   E2E_API=http://localhost:8080 E2E_MAIL_LOG=/caminho/do/log-do-backend npx vitest run src/sync/sync.e2e.test.ts
 * O backend em modo dev escreve os links de e-mail no log (`[DEV MAIL]`).
 */
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiError, configureApi } from '../api/client';
import { api } from '../api/endpoints';
import { db } from '../data/db';
import { calculate } from '../domain/calc';
import { changeStartDate, createCounter, deleteCounter, resetCounter, updateCounter } from '../data/repo';
import { requestSync } from './engine';
import { resolveConflict } from './conflicts';
import { getMeta } from './meta';
import { acceptSyncConsent, deleteAccount, initSession, login, logout, refreshUser, register } from './session';
import { getState, replaceSession, setState } from './store';

const API = process.env.E2E_API;
const MAIL_LOG = process.env.E2E_MAIL_LOG;
const PASSWORD = 'uma-senha-bem-longa-123';
const SP = 'America/Sao_Paulo';

// localStorage mínimo (ambiente node)
const storage = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, v),
  removeItem: (k: string) => void storage.delete(k),
  clear: () => storage.clear(),
  key: () => null,
  length: 0,
};

/** fetch com "cookie jar", como um navegador. */
function browserFetch() {
  const jar = new Map<string, string>();
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (jar.size) headers.set('Cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = await fetch(input, { ...init, headers });
    for (const c of res.headers.getSetCookie()) {
      const [nv] = c.split(';');
      const [name, value] = [nv.slice(0, nv.indexOf('=')), nv.slice(nv.indexOf('=') + 1)];
      if (!value || /Max-Age=0/i.test(c)) jar.delete(name);
      else jar.set(name, value);
    }
    return res;
  }) as typeof fetch;
  return { fetch: f, jar };
}

function lastMailToken(kind: 'verify-email' | 'reset-password'): string {
  const log = readFileSync(MAIL_LOG!, 'utf8');
  const all = [...log.matchAll(new RegExp(`${kind}\\?token=(\\S+)`, 'g'))];
  return all[all.length - 1][1];
}

const newEmail = () => `e2e-${crypto.randomUUID()}@example.com`;

async function resetLocal() {
  await Promise.all([db.counters.clear(), db.events.clear(), db.audit.clear(), db.queue.clear(), db.meta.clear()]);
  storage.clear();
  replaceSession({ status: 'guest' });
  setState({ sync: { phase: 'idle', needsConsent: false, error: undefined } });
}

async function verifiedAccount(email = newEmail()) {
  await register(email, PASSWORD);
  await api.verifyEmail(lastMailToken('verify-email'));
  await refreshUser();
  return email;
}

describe.skipIf(!API || !MAIL_LOG)('sincronização contra o backend real', () => {
  let device = browserFetch();

  beforeEach(async () => {
    device = browserFetch();
    configureApi({ fetch: device.fetch, baseUrl: API });
    await resetLocal();
  });
  afterEach(() => configureApi({ fetch: (...a) => globalThis.fetch(...a) }));

  it('visitante cria dados, cadastra, aceita enviar, e o outro dispositivo recebe tudo (TST-018, TST-020)', async () => {
    // ---- como visitante: tudo local ----
    const resettable = await createCounter({ name: 'Dias sem brigar', type: 'RESETTABLE', startDate: '2026-10-01', timezoneId: SP });
    const continuous = await createCounter({ name: 'Na empresa', type: 'CONTINUOUS', startDate: '2025-01-01', timezoneId: SP });
    await resetCounter(resettable.id);
    await changeStartDate(continuous.id, '2025-03-01');
    await updateCounter(continuous.id, { name: 'Dias na empresa', favorite: true });
    expect(await db.queue.count()).toBe(4); // create, reset, create, start-date (a edição entrou na criação)

    // ---- cadastro: sem confirmar o e-mail e sem consentir, nada é enviado ----
    const email = newEmail();
    await register(email, PASSWORD);
    expect(getState().session.status).toBe('authenticated');
    expect(getState().sync.needsConsent).toBe(true);
    await requestSync();
    expect(getState().sync.phase).toBe('needs-verification');
    expect(await db.queue.count()).toBe(4);

    await api.verifyEmail(lastMailToken('verify-email'));
    await refreshUser();
    await requestSync();
    expect(await db.queue.count()).toBe(4); // verificado, mas ainda sem consentimento

    // ---- consentimento: envia ----
    await acceptSyncConsent();
    expect(getState().sync.phase).toBe('idle');
    expect(await db.queue.count()).toBe(0);
    expect((await db.counters.toArray()).every((c) => c.syncStatus === 'SYNCED')).toBe(true);

    const server = await api.listCounters();
    expect(server).toHaveLength(2);
    const sRes = server.find((c) => c.id === resettable.id)!;
    const sCont = server.find((c) => c.id === continuous.id)!;
    expect(sRes.currentDays).toBe(0);
    expect(sCont).toMatchObject({ name: 'Dias na empresa', favorite: true, startDate: '2025-03-01', version: 1 });
    const events = await api.getEvents(resettable.id);
    expect(events).toHaveLength(1);
    expect(events[0].origin).toBe('OFFLINE');
    const audit = await api.getAudit(continuous.id);
    expect(audit[0].newValue).toContain('OFFLINE');
    expect((await db.counters.get(continuous.id))!.version).toBe(1); // versão do servidor aprendida

    // ---- outro dispositivo: sem dados locais, mesma conta ----
    const sessionCookies = new Map(device.jar);
    device = browserFetch();
    sessionCookies.forEach((v, k) => device.jar.set(k, v));
    configureApi({ fetch: device.fetch });
    const hint = storage.get('contador.session')!;
    await resetLocal();
    storage.set('contador.session', hint);

    await initSession();
    await requestSync();
    const locals = await db.counters.toArray();
    expect(locals.map((c) => c.id).sort()).toEqual([resettable.id, continuous.id].sort());
    const now = new Date();
    for (const s of server) {
      const local = locals.find((c) => c.id === s.id)!;
      const localEvents = await db.events.where('counterId').equals(s.id).toArray();
      expect(calculate(local, localEvents, now).days).toBe(s.currentDays);
      expect(local).toMatchObject({ syncStatus: 'SYNCED', version: s.version });
    }
    expect(await db.events.count()).toBe(1);
    expect(await db.audit.count()).toBe(1);
    expect(await db.queue.count()).toBe(0);
  });

  it('sem rede as operações esperam e seguem quando a rede volta (TST-019)', async () => {
    await verifiedAccount();
    await acceptSyncConsent();

    const c = await createCounter({ name: 'Offline', type: 'RESETTABLE', startDate: '2026-10-01', timezoneId: SP });
    await resetCounter(c.id);
    configureApi({ fetch: (async () => { throw new TypeError('fail'); }) as typeof fetch });
    await requestSync();
    expect(getState().sync.phase).toBe('offline');
    expect(await db.queue.count()).toBe(2);

    configureApi({ fetch: device.fetch });
    await requestSync();
    expect(getState().sync.phase).toBe('idle');
    expect(await db.queue.count()).toBe(0);
    expect(await api.getEvents(c.id)).toHaveLength(1);
  });

  it('repetir o envio não duplica eventos (TST-021)', async () => {
    await verifiedAccount();
    await acceptSyncConsent();
    const c = await createCounter({ name: 'Idempotência', type: 'RESETTABLE', startDate: '2026-10-01', timezoneId: SP });
    const ev = await resetCounter(c.id);
    await requestSync();
    // o mesmo lote reenviado (ex.: a resposta se perdeu antes de limpar a fila)
    const res = await api.sync({ events: [{ eventId: ev.id, counterId: c.id, clientEventAt: ev.eventDate, timezoneId: SP }] });
    expect(res.events[0].status).toBe('DUPLICATE');
    expect(await api.getEvents(c.id)).toHaveLength(1);
  });

  it('alteração concorrente gera conflito e o usuário escolhe (TST-022)', async () => {
    await verifiedAccount();
    await acceptSyncConsent();
    const c = await createCounter({ name: 'Concorrência', type: 'CONTINUOUS', startDate: '2025-01-01', timezoneId: SP });
    await requestSync();
    expect((await db.counters.get(c.id))!.version).toBe(0);

    // este dispositivo muda a data; antes de enviar, "outro aparelho" renomeia no servidor
    await changeStartDate(c.id, '2025-04-01');
    await api.patchCounter(c.id, { expectedVersion: 0, name: 'Renomeado no outro aparelho' });
    await requestSync();

    const op = (await db.queue.toArray())[0];
    expect(op).toMatchObject({ type: 'START_DATE_CHANGE', status: 'CONFLICT' });
    expect(op.conflict?.reason).toBe('VERSION_CONFLICT');
    expect(op.conflict?.current).toMatchObject({ version: 1, name: 'Renomeado no outro aparelho' });
    expect((await db.counters.get(c.id))!.syncStatus).toBe('CONFLICT');

    // "manter a minha": reenvia por cima, sem perder o nome do outro aparelho
    await resolveConflict(op, 'mine');
    await requestSync();
    expect(await db.queue.count()).toBe(0);
    const server = (await api.listCounters()).find((x) => x.id === c.id)!;
    expect(server).toMatchObject({ startDate: '2025-04-01', name: 'Renomeado no outro aparelho', version: 2 });

    // segundo conflito, agora "usar o do servidor"
    await changeStartDate(c.id, '2025-05-01');
    await api.patchCounter(c.id, { expectedVersion: 2, favorite: true });
    await requestSync();
    const op2 = (await db.queue.toArray())[0];
    expect(op2.status).toBe('CONFLICT');
    await resolveConflict(op2, 'server');
    expect(await db.queue.count()).toBe(0);
    expect(await db.counters.get(c.id)).toMatchObject({ startDate: '2025-04-01', favorite: true, syncStatus: 'SYNCED', version: 3 });
  });

  it('reset offline rejeitado pelo servidor fica preservado para o usuário decidir', async () => {
    await verifiedAccount();
    await acceptSyncConsent();
    const c = await createCounter({ name: 'Reset rejeitado', type: 'RESETTABLE', startDate: '2026-10-01', timezoneId: SP });
    await requestSync();
    // reset "feito" no futuro (relógio do aparelho adiantado)
    const future = new Date(Date.now() + 3 * 3600_000);
    const ev = await resetCounter(c.id, future);
    await requestSync();

    const op = (await db.queue.toArray())[0];
    expect(op).toMatchObject({ type: 'RESET_EVENT', status: 'CONFLICT' });
    expect(op.conflict?.reason).toBe('FUTURE_EVENT');
    expect((await db.events.get(ev.id))!.syncStatus).toBe('CONFLICT'); // o evento não é apagado
    expect(await api.getEvents(c.id)).toHaveLength(0);

    await resolveConflict(op, 'now'); // registra agora, no horário do servidor
    await requestSync();
    const serverEvents = await api.getEvents(c.id);
    expect(serverEvents).toHaveLength(1);
    expect(serverEvents[0]).toMatchObject({ id: ev.id, origin: 'SERVER' });
    expect(await db.queue.count()).toBe(0);
    expect((await db.events.get(ev.id))!.eventDate).toBe(new Date(serverEvents[0].eventDate).toISOString());
  });

  it('exclusões sincronizam nos dois sentidos', async () => {
    await verifiedAccount();
    await acceptSyncConsent();
    const a = await createCounter({ name: 'A', type: 'CONTINUOUS', startDate: '2026-01-01', timezoneId: SP });
    const b = await createCounter({ name: 'B', type: 'CONTINUOUS', startDate: '2026-01-01', timezoneId: SP });
    await requestSync();
    expect(await api.listCounters()).toHaveLength(2);

    await deleteCounter(a.id);
    await requestSync();
    expect((await api.listCounters()).map((c) => c.id)).toEqual([b.id]);

    // excluído em outro aparelho: some aqui no próximo recebimento
    await api.deleteCounter(b.id);
    await requestSync();
    expect(await db.counters.count()).toBe(0);
  });

  it('TST-015/016/017: excluir a conta apaga o servidor, mantém o IndexedDB e volta a visitante', async () => {
    const email = await verifiedAccount();
    await acceptSyncConsent();
    const c = await createCounter({ name: 'Fica no aparelho', type: 'RESETTABLE', startDate: '2026-10-01', timezoneId: SP });
    await resetCounter(c.id);
    await requestSync();
    expect(await db.queue.count()).toBe(0);

    await deleteAccount();

    expect(getState().session.status).toBe('guest');
    expect(await getMeta('syncUserId')).toBeUndefined();
    expect(await db.counters.count()).toBe(1); // dados locais preservados
    expect(await db.events.count()).toBe(1);
    const local = (await db.counters.get(c.id))!;
    expect(local).toMatchObject({ syncStatus: 'PENDING', version: 0 });
    expect((await db.queue.toArray()).map((o) => o.type)).toEqual(['CREATE_COUNTER', 'RESET_EVENT']);

    // visitante continua usando, sem enviar nada
    await createCounter({ name: 'Depois da exclusão', type: 'CONTINUOUS', startDate: '2026-01-01', timezoneId: SP });
    await requestSync();
    expect(await db.queue.count()).toBe(3);
    await expect(api.login(email, PASSWORD)).rejects.toMatchObject({ status: 401 });

    // TST-023: nova conta como novo usuário; importa o que está no aparelho
    await verifiedAccount();
    expect(getState().sync.needsConsent).toBe(true);
    await acceptSyncConsent();
    expect(await db.queue.count()).toBe(0);
    const server = await api.listCounters();
    expect(server).toHaveLength(2);
    expect(await api.getEvents(c.id)).toHaveLength(1);
  });

  it('logout mantém os dados e o login na mesma conta retoma sem pedir consentimento', async () => {
    const email = await verifiedAccount();
    await acceptSyncConsent();
    const c = await createCounter({ name: 'Persiste', type: 'CONTINUOUS', startDate: '2026-01-01', timezoneId: SP });
    await requestSync();

    await logout();
    expect(getState().session.status).toBe('guest');
    expect(await db.counters.count()).toBe(1);
    await expect(api.listCounters()).rejects.toBeInstanceOf(ApiError);

    await createCounter({ name: 'Criado deslogado', type: 'CONTINUOUS', startDate: '2026-02-01', timezoneId: SP });
    await login(email, PASSWORD);
    expect(getState().sync.needsConsent).toBe(false);
    await requestSync();
    expect(await db.queue.count()).toBe(0);
    expect((await api.listCounters()).map((x) => x.name).sort()).toEqual(['Criado deslogado', 'Persiste']);
    expect(c.id).toBeTruthy();
  });

  it('entrar com outra conta trata os dados locais como novos e pede consentimento', async () => {
    await verifiedAccount();
    await acceptSyncConsent();
    await createCounter({ name: 'Da conta A', type: 'CONTINUOUS', startDate: '2026-01-01', timezoneId: SP });
    await requestSync();
    await logout();

    device = browserFetch();
    configureApi({ fetch: device.fetch });
    await verifiedAccount(); // conta B
    expect(getState().sync.needsConsent).toBe(true);
    await requestSync();
    expect(await api.listCounters()).toHaveLength(0); // nada foi enviado sem consentir
    await acceptSyncConsent();
    expect(await api.listCounters()).toHaveLength(1);
  });
});
