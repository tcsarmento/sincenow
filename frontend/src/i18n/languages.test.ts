import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from './dictionaries';
import { LANGUAGES, LANGUAGE_NAMES, detectLanguage, isLanguage, localeOf } from './languages';
import { getLanguage, i18nFor, setLanguage } from './index';

describe('detectLanguage (TST-090)', () => {
  it('pt* → pt-BR, en* → en, nl* → nl, outro → en', () => {
    expect(detectLanguage(['pt-PT'])).toBe('pt-BR');
    expect(detectLanguage(['pt-BR'])).toBe('pt-BR');
    expect(detectLanguage(['en-US'])).toBe('en');
    expect(detectLanguage(['nl-BE'])).toBe('nl');
    expect(detectLanguage(['es'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
    expect(detectLanguage(undefined)).toBe('en');
  });
  it('o primeiro idioma reconhecido da lista vence', () => {
    expect(detectLanguage(['es-ES', 'nl', 'en'])).toBe('nl');
    expect(detectLanguage(['de', 'fr'])).toBe('en');
  });
  it('valida idiomas e nomes próprios', () => {
    expect(isLanguage('nl')).toBe(true);
    expect(isLanguage('pt')).toBe(false);
    expect(LANGUAGE_NAMES).toEqual({ 'pt-BR': 'Português', en: 'English', nl: 'Nederlands' });
  });
});

describe('locale de Intl (TST-101)', () => {
  it('mapeia idioma → locale', () => {
    expect([localeOf('pt-BR'), localeOf('en'), localeOf('nl')]).toEqual(['pt-BR', 'en-GB', 'nl-NL']);
  });
  it('formata datas e números pelo locale do idioma', () => {
    expect(i18nFor('pt-BR').formatDate('2026-12-25')).toBe('25/12/2026');
    expect(i18nFor('en').formatDate('2026-12-25')).toBe('25/12/2026');
    expect(i18nFor('nl').formatDate('2026-12-05')).toBe('05-12-2026');
    expect(i18nFor('pt-BR').formatNumber(1234)).toBe('1.234');
    expect(i18nFor('en').formatNumber(1234)).toBe('1,234');
    expect(i18nFor('nl').formatNumber(1234)).toBe('1.234');
    expect(i18nFor('en').formatDate('lixo')).toBe('lixo');
  });
});

describe('paridade de chaves (TST-096)', () => {
  const shape = (v: unknown, path = ''): string[] => {
    if (v && typeof v === 'object') {
      return Object.keys(v as object)
        .sort()
        .flatMap((k) => shape((v as Record<string, unknown>)[k], `${path}.${k}`));
    }
    return [`${path}:${typeof v}`];
  };
  const base = shape(DICTIONARIES['pt-BR']);
  for (const lang of LANGUAGES) {
    it(`${lang} tem as mesmas chaves (e tipos) de pt-BR`, () => {
      expect(shape(DICTIONARIES[lang])).toEqual(base);
    });
    it(`${lang} não tem textos vazios`, () => {
      const empties = (v: unknown, path = ''): string[] =>
        typeof v === 'string'
          ? v.trim() ? [] : [path]
          : v && typeof v === 'object'
            ? Object.entries(v).flatMap(([k, x]) => empties(x, `${path}.${k}`))
            : [];
      expect(empties(DICTIONARIES[lang])).toEqual([]);
    });
  }
});

describe('troca ao vivo (TST-095, TST-102)', () => {
  it('setLanguage atualiza o estado e <html lang>', () => {
    const doc = { documentElement: { lang: '' } };
    (globalThis as { document?: unknown }).document = doc;
    setLanguage('nl');
    expect(getLanguage()).toBe('nl');
    expect(doc.documentElement.lang).toBe('nl');
    setLanguage('pt-BR');
    expect(doc.documentElement.lang).toBe('pt-BR');
    delete (globalThis as { document?: unknown }).document;
  });
  it('textos dependem do idioma e os plurais funcionam', () => {
    expect(i18nFor('pt-BR').resultLabel({ days: 1, kind: 'ELAPSED' } as never)).toBe('dia');
    expect(i18nFor('en').resultLabel({ days: 3, kind: 'REMAINING' } as never)).toBe('days left');
    expect(i18nFor('nl').ruleLabel({ kind: 'MILESTONE', value: 1 })).toBe('Na 1 dag');
    expect(i18nFor('pt-BR').ruleLabel({ kind: 'DAYS_BEFORE', value: 1 })).toBe('Falta 1 dia para a meta');
  });
  it('mensagens de erro da API por idioma, com fallback', () => {
    const e = Object.assign(new Error('x'), { codes: ['EMAIL_TAKEN'] });
    expect(i18nFor('en').apiErrorMessage(e)).toMatch(/already exists/);
    expect(i18nFor('nl').apiErrorMessage(new Error('???'))).toBe(DICTIONARIES.nl.apiErrors.UNKNOWN);
  });
});
