import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const setLang = vi.hoisted(() => vi.fn(async (_l: string) => {}));
vi.mock('../api/endpoints', () => ({ api: { setLanguage: setLang } }));
vi.mock('../sync/engine', () => ({ requestSync: async () => {} }));

import { getLanguage, setLanguage } from '../i18n';
import { getMeta, setMeta } from '../sync/meta';
import { replaceSession } from '../sync/store';
import { db } from './db';
import { createCounter } from './repo';
import {
  META_LANGUAGE,
  META_LANGUAGE_PENDING,
  adoptLanguageForNewAccount,
  applyAccountLanguage,
  chooseLanguage,
  initLanguage,
} from './languageService';

const SP = 'America/Sao_Paulo';
const hol = (name: string, slug = 'NATAL') =>
  createCounter({ id: `h-${slug}`, source: 'HOLIDAY', holidayKey: `2026-12-25:${slug}`, name, type: 'TARGET', startDate: '2026-12-10', targetDate: '2026-12-25', timezoneId: SP }, new Date('2026-12-10T15:00:00Z'));

beforeEach(async () => {
  await Promise.all([db.counters.clear(), db.events.clear(), db.audit.clear(), db.queue.clear(), db.meta.clear()]);
  replaceSession({ status: 'guest' });
  setLanguage('pt-BR');
  setLang.mockReset();
  setLang.mockResolvedValue(undefined);
});

describe('idioma (visitante)', () => {
  it('TST-091 escolha persiste localmente e vale na próxima abertura', async () => {
    await chooseLanguage('nl');
    expect(await getMeta(META_LANGUAGE)).toBe('nl');
    expect(setLang).not.toHaveBeenCalled();
    setLanguage('en');
    expect(await initLanguage()).toBe('nl');
    expect(getLanguage()).toBe('nl');
  });
  it('sem escolha salva, usa o do navegador', async () => {
    const lang = await initLanguage();
    expect(['pt-BR', 'en', 'nl']).toContain(lang);
    expect(await getMeta(META_LANGUAGE)).toBeUndefined();
  });
});

describe('idioma (conta)', () => {
  beforeEach(() => replaceSession({ status: 'authenticated', user: { id: 'u1', email: 'a@b.c', emailVerified: true } }));

  it('TST-092 logado grava na conta (PATCH language)', async () => {
    expect(await chooseLanguage('en')).toBe(true);
    expect(setLang).toHaveBeenCalledWith('en');
  });
  it('TST-092 outro dispositivo adota o idioma da conta', async () => {
    await applyAccountLanguage('nl');
    expect(getLanguage()).toBe('nl');
    expect(await getMeta(META_LANGUAGE)).toBe('nl');
  });
  it('TST-094 login em conta existente: vale o da conta, mesmo com pendência anterior', async () => {
    await chooseLanguage('en');
    await setMeta(META_LANGUAGE_PENDING, true);
    await applyAccountLanguage('nl', { discardPending: true });
    expect(getLanguage()).toBe('nl');
    expect(setLang).toHaveBeenCalledTimes(1); // só o da escolha
  });
  it('TST-093 conta nova fica com o idioma em uso do visitante', async () => {
    setLanguage('en');
    await adoptLanguageForNewAccount();
    expect(await getMeta(META_LANGUAGE)).toBe('en');
  });
  it('valor inválido da conta é ignorado', async () => {
    await applyAccountLanguage('fr');
    expect(getLanguage()).toBe('pt-BR');
  });
  it('offline: aplica local, fica pendente e é reenviado depois (sem ser sobrescrito)', async () => {
    setLang.mockRejectedValueOnce(new Error('NETWORK'));
    expect(await chooseLanguage('en')).toBe(false);
    expect(getLanguage()).toBe('en');
    expect(await getMeta(META_LANGUAGE_PENDING)).toBe(true);
    await applyAccountLanguage('pt-BR'); // GET /users/me ainda traz o antigo
    expect(getLanguage()).toBe('en');
    expect(setLang).toHaveBeenLastCalledWith('en');
    expect(await getMeta(META_LANGUAGE_PENDING)).toBeUndefined();
  });
});

describe('feriados ao trocar o idioma (TST-100)', () => {
  it('renomeia nomes padrão (de qualquer idioma) e preserva o editado', async () => {
    await hol('Natal');
    await hol('Christmas Day', 'X');
    await hol('Meu Natal especial', 'Y');
    await chooseLanguage('nl');
    const names = Object.fromEntries((await db.counters.toArray()).map((c) => [c.id, c.name]));
    expect(names['h-NATAL']).toBe('Eerste Kerstdag');
    expect(names['h-X']).toBe('Christmas Day'); // slug desconhecido: não é padrão
    expect(names['h-Y']).toBe('Meu Natal especial');
    await chooseLanguage('en');
    expect((await db.counters.get('h-NATAL'))?.name).toBe('Christmas Day');
    expect((await db.counters.get('h-NATAL'))?.syncStatus).toBe('PENDING'); // sincroniza como edição comum
  });
});
