import { describe, expect, it } from 'vitest';
import { holidayCounterId, holidaysOfYear, planHolidayCounters, sha1Hex, todayInZone, uuidV5 } from './holidays';

const SP = 'America/Sao_Paulo';
const at = (iso: string) => new Date(iso);

describe('holidaysOfYear', () => {
  it('TST-070 Sexta-feira Santa', () => {
    const sx = (y: number) => holidaysOfYear(y).find((h) => h.slug === 'SEXTA_SANTA')!.date;
    expect(sx(2026)).toBe('2026-04-03');
    expect(sx(2027)).toBe('2027-03-26');
  });
  it('tem 10 feriados em 2026, com key e ordem por data', () => {
    const l = holidaysOfYear(2026);
    expect(l).toHaveLength(10);
    expect(l.map((h) => h.date)).toEqual([...l.map((h) => h.date)].sort());
    expect(l[0]).toEqual({ key: '2026-01-01:CONFRATERNIZACAO', slug: 'CONFRATERNIZACAO', name: 'Confraternização Universal', date: '2026-01-01' });
    expect(l.some((h) => /carnaval|corpus/i.test(h.name))).toBe(false);
  });
  it('TST-082 Consciência Negra só a partir de 2024', () => {
    expect(holidaysOfYear(2023)).toHaveLength(9);
    expect(holidaysOfYear(2023).some((h) => h.slug === 'CONSCIENCIA_NEGRA')).toBe(false);
    expect(holidaysOfYear(2024).some((h) => h.slug === 'CONSCIENCIA_NEGRA')).toBe(true);
  });
});

describe('todayInZone', () => {
  it('TST-080 usa o fuso informado, não UTC', () => {
    const now = at('2026-12-01T02:00:00Z');
    expect(todayInZone(now, SP)).toBe('2026-11-30');
    expect(todayInZone(now, 'Asia/Tokyo')).toBe('2026-12-01');
  });
});

describe('planHolidayCounters', () => {
  const base = { timeZone: SP, existing: [], dismissed: [], enabled: true };
  it('TST-072 em 10/12/2026 só o Natal', () => {
    const p = planHolidayCounters({ ...base, now: at('2026-12-10T15:00:00Z') });
    expect(p.toCreate.map((h) => h.slug)).toEqual(['NATAL']);
    expect(p.toRemove).toEqual([]);
  });
  it('TST-071 mês sem feriado', () => {
    expect(planHolidayCounters({ ...base, now: at('2026-08-10T15:00:00Z') }).toCreate).toEqual([]);
  });
  it('TST-073 feriado hoje entra; passado do mês não', () => {
    const p = planHolidayCounters({ ...base, now: at('2026-11-15T15:00:00Z') });
    expect(p.toCreate.map((h) => h.slug)).toEqual(['REPUBLICA', 'CONSCIENCIA_NEGRA']);
    const q = planHolidayCounters({ ...base, now: at('2026-11-16T15:00:00Z') });
    expect(q.toCreate.map((h) => h.slug)).toEqual(['CONSCIENCIA_NEGRA']);
  });
  it('TST-074 dia seguinte remove', () => {
    const existing = [{ holidayKey: '2026-11-15:REPUBLICA', targetDate: '2026-11-15' }];
    expect(planHolidayCounters({ ...base, existing, now: at('2026-11-15T23:00:00-03:00') }).toRemove).toEqual([]);
    expect(planHolidayCounters({ ...base, existing, now: at('2026-11-16T00:00:00-03:00') }).toRemove).toEqual(['2026-11-15:REPUBLICA']);
  });
  it('TST-075 virada de mês', () => {
    const existing = [{ holidayKey: '2026-11-20:CONSCIENCIA_NEGRA', targetDate: '2026-11-20' }];
    const p = planHolidayCounters({ ...base, existing, now: at('2026-12-01T12:00:00Z') });
    expect(p.toRemove).toEqual(['2026-11-20:CONSCIENCIA_NEGRA']);
    expect(p.toCreate.map((h) => h.slug)).toEqual(['NATAL']);
  });
  it('TST-076 idempotente', () => {
    const existing = [{ holidayKey: '2026-12-25:NATAL', targetDate: '2026-12-25' }];
    const p = planHolidayCounters({ ...base, existing, now: at('2026-12-10T15:00:00Z') });
    expect(p).toEqual({ toCreate: [], toRemove: [] });
  });
  it('TST-077 dispensado não volta', () => {
    const p = planHolidayCounters({ ...base, dismissed: ['2026-12-25:NATAL'], now: at('2026-12-10T15:00:00Z') });
    expect(p.toCreate).toEqual([]);
  });
  it('TST-078 desligado remove todos e não cria', () => {
    const existing = [{ holidayKey: '2026-12-25:NATAL', targetDate: '2026-12-25' }];
    const p = planHolidayCounters({ ...base, enabled: false, existing, now: at('2026-12-10T15:00:00Z') });
    expect(p).toEqual({ toCreate: [], toRemove: ['2026-12-25:NATAL'] });
  });
  it('TST-080 mês no fuso do usuário (virada UTC)', () => {
    // 01/01 02:00Z ainda é 31/12 em São Paulo: só Natal já passou -> nada; em UTC criaria Confraternização
    const p = planHolidayCounters({ ...base, now: at('2027-01-01T02:00:00Z') });
    expect(p.toCreate).toEqual([]);
    const q = planHolidayCounters({ ...base, timeZone: 'Asia/Tokyo', now: at('2027-01-01T02:00:00Z') });
    expect(q.toCreate.map((h) => h.slug)).toEqual(['CONFRATERNIZACAO']);
  });
});

describe('holidayCounterId (UUIDv5)', () => {
  it('SHA-1 vetor conhecido', () => {
    expect(sha1Hex(new TextEncoder().encode('abc'))).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
  });
  it('UUIDv5 vetor conhecido (DNS, python.org)', () => {
    expect(uuidV5('6ba7b810-9dad-11d1-80b4-00c04fd430c8', 'python.org')).toBe('886313e1-3b8a-5372-9b90-0c9aee199e5d');
  });
  it('determinístico e dependente do escopo', () => {
    const a = holidayCounterId('u1', '2026-12-25:NATAL');
    expect(a).toBe(holidayCounterId('u1', '2026-12-25:NATAL'));
    expect(a).not.toBe(holidayCounterId('u2', '2026-12-25:NATAL'));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('nomes por idioma (RN030)', () => {
  it('os 10 feriados têm nome em pt-BR, en e nl, todos distintos entre si por idioma', () => {
    for (const lang of ['pt-BR', 'en', 'nl'] as const) {
      const names = holidaysOfYear(2026, lang).map((h) => h.name);
      expect(names).toHaveLength(10);
      expect(new Set(names).size).toBe(10);
    }
    expect(holidaysOfYear(2026, 'nl').find((h) => h.slug === 'NATAL')!.name).toBe('Eerste Kerstdag');
    expect(holidaysOfYear(2026, 'en').find((h) => h.slug === 'NATAL')!.name).toBe('Christmas Day');
  });
  it('a atualização mensal cria com o idioma pedido, sem mudar a key', () => {
    const p = planHolidayCounters({ now: at('2026-12-10T15:00:00Z'), timeZone: SP, existing: [], dismissed: [], enabled: true, lang: 'en' });
    expect(p.toCreate.map((h) => [h.key, h.name])).toEqual([['2026-12-25:NATAL', 'Christmas Day']]);
  });
});
