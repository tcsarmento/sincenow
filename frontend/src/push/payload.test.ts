import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../data/db';
import { notificationLanguage, readSavedLanguage } from '../i18n/savedLanguage';
import { parsePayload } from './payload';

describe('lang da notificação (TST-102)', () => {
  const o = 'https://x.test';
  it('lê lang válido do payload; ignora inválido', () => {
    expect(parsePayload('{"title":"a","lang":"nl"}', o, 'f').lang).toBe('nl');
    expect(parsePayload('{"title":"a","lang":"fr"}', o, 'f').lang).toBeUndefined();
    expect(parsePayload(undefined, o, 'f').lang).toBeUndefined();
  });
  it('payload > idioma salvo > en', async () => {
    expect(await notificationLanguage('nl', async () => 'pt-BR')).toBe('nl');
    expect(await notificationLanguage(undefined, async () => 'pt-BR')).toBe('pt-BR');
    expect(await notificationLanguage(undefined, async () => undefined)).toBe('en');
  });
  it('lê o idioma salvo do IndexedDB do app', async () => {
    await db.meta.clear();
    expect(await readSavedLanguage()).toBeUndefined();
    await db.meta.put({ key: 'language', value: 'nl' });
    expect(await readSavedLanguage()).toBe('nl');
  });
});
