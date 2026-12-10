import { describe, expect, it } from 'vitest';
import {
  MAX_RULES,
  isMuted,
  isValidTime,
  parsePositiveInt,
  presetRules,
  sortRules,
  toRequestBody,
  validateRule,
  type ReminderRule,
} from './reminders';
import { counterIdFromPath, parsePayload, safeUrl, urlBase64ToBytes } from '../push/payload';

const rule = (kind: ReminderRule['kind'], value?: number): ReminderRule => ({ kind, value, timeOfDay: '09:00', enabled: true });

describe('validateRule', () => {
  it('aceita regras válidas por tipo', () => {
    expect(validateRule('TARGET', rule('DAYS_BEFORE', 7), [])).toEqual([]);
    expect(validateRule('TARGET', rule('ON_TARGET'), [])).toEqual([]);
    expect(validateRule('RESETTABLE', rule('MILESTONE', 100), [])).toEqual([]);
    expect(validateRule('CONTINUOUS', rule('ANNIVERSARY', 12), [])).toEqual([]);
  });
  it('recusa tipo incompatível, valor inválido e horário inválido', () => {
    expect(validateRule('TARGET', rule('MILESTONE', 7), [])).toEqual(['KIND_INVALID']);
    expect(validateRule('RESETTABLE', rule('ON_TARGET'), [])).toEqual(['KIND_INVALID']);
    expect(validateRule('TARGET', rule('DAYS_BEFORE', 0), [])).toEqual(['VALUE_INVALID']);
    expect(validateRule('TARGET', rule('DAYS_BEFORE', 1.5), [])).toEqual(['VALUE_INVALID']);
    expect(validateRule('TARGET', rule('ON_TARGET', 3), [])).toEqual(['VALUE_INVALID']);
    expect(validateRule('CONTINUOUS', rule('ANNIVERSARY', 121), [])).toEqual(['VALUE_INVALID']);
    expect(validateRule('TARGET', { ...rule('ON_TARGET'), timeOfDay: '24:00' }, [])).toEqual(['TIME_INVALID']);
  });
  it('recusa duplicada e acima do limite', () => {
    expect(validateRule('TARGET', rule('DAYS_BEFORE', 7), [rule('DAYS_BEFORE', 7)])).toEqual(['DUPLICATE']);
    const five = [1, 2, 3, 4, 5].map((n) => rule('DAYS_BEFORE', n));
    expect(validateRule('TARGET', rule('DAYS_BEFORE', 9), five)).toEqual(['LIMIT']);
  });
});

describe('presets', () => {
  it('Básico e Intenso por tipo', () => {
    expect(presetRules('TARGET', 'BASIC', [], '08:30').toAdd.map((r) => [r.kind, r.value, r.timeOfDay])).toEqual([
      ['DAYS_BEFORE', 7, '08:30'],
      ['ON_TARGET', undefined, '08:30'],
    ]);
    const open = presetRules('RESETTABLE', 'INTENSE', [], '09:00');
    expect(open.toAdd).toHaveLength(MAX_RULES);
    expect(open.toAdd.map((r) => r.kind)).toContain('ANNIVERSARY');
  });
  it('ignora existentes e respeita o limite', () => {
    const r = presetRules('TARGET', 'INTENSE', [rule('ON_TARGET'), rule('DAYS_BEFORE', 30), rule('MILESTONE_X' as never)], '09:00');
    expect(r.toAdd).toHaveLength(2);
    expect(r.skipped).toBe(1);
  });
  it('mantém silenciado ao adicionar', () => {
    expect(presetRules('TARGET', 'BASIC', [], '09:00', false).toAdd.every((x) => !x.enabled)).toBe(true);
  });
});

describe('utilitários', () => {
  it('horário e inteiros', () => {
    expect(isValidTime('09:00')).toBe(true);
    expect(isValidTime('9:00')).toBe(false);
    expect(parsePositiveInt('45')).toBe(45);
    expect(parsePositiveInt('0')).toBeUndefined();
    expect(parsePositiveInt('')).toBeUndefined();
  });
  it('corpo da API: ON_TARGET sem value', () => {
    expect(toRequestBody(rule('ON_TARGET'))).toEqual({ kind: 'ON_TARGET', timeOfDay: '09:00', enabled: true });
    expect(toRequestBody(rule('MILESTONE', 30))).toMatchObject({ value: 30 });
  });
  it('ordenação e silenciado', () => {
    expect(sortRules([rule('DAYS_BEFORE', 1), rule('DAYS_BEFORE', 7), rule('ON_TARGET')]).map((r) => r.value)).toEqual([7, 1, undefined]);
    expect(isMuted([])).toBe(false);
    expect(isMuted([{ ...rule('ON_TARGET'), enabled: false }])).toBe(true);
  });
});

describe('payload do push', () => {
  const origin = 'https://app.exemplo';
  const id = '123e4567-e89b-12d3-a456-426614174000';
  it('lê título, corpo e url', () => {
    expect(parsePayload(JSON.stringify({ title: 'T', body: 'B', url: `/counters/${id}` }), origin, 'x')).toMatchObject({
      title: 'T',
      url: `/counters/${id}`,
    });
  });
  it('payload inválido vira aviso genérico e abre a raiz', () => {
    expect(parsePayload('lixo', origin, 'Lembrete')).toEqual({ title: 'Lembrete', body: '', url: '/', tag: undefined });
    expect(parsePayload(undefined, origin, 'Lembrete').url).toBe('/');
  });
  it('só aceita URLs da própria origem', () => {
    expect(safeUrl('https://evil.example/x', origin)).toBe('/');
    expect(safeUrl('/counters/abc', origin)).toBe('/counters/abc');
    expect(safeUrl(42, origin)).toBe('/');
  });
  it('rota do contador e chave VAPID', () => {
    expect(counterIdFromPath(`/counters/${id}`)).toBe(id);
    expect(counterIdFromPath('/')).toBeUndefined();
    expect(Array.from(urlBase64ToBytes('AQID'))).toEqual([1, 2, 3]);
  });
});
