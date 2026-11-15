import { describe, expect, it } from 'vitest';
import { calculate, daysBetween, isValidTimezone, localDate } from './calc';
import { validateDraft, validateStartDate } from './validation';

const SP = 'America/Sao_Paulo';
const AUCKLAND = 'Pacific/Auckland';
const NOW = new Date('2026-11-15T12:00:00Z'); // 15/11/2026 09:00 em São Paulo

const reset = (iso: string) => ({ eventType: 'RESET' as const, eventDate: iso });

describe('datas e fusos', () => {
  it('converte o instante para a data do fuso', () => {
    const instant = new Date('2026-11-15T02:00:00Z');
    expect(localDate(instant, SP)).toBe('2026-11-14');
    expect(localDate(instant, AUCKLAND)).toBe('2026-11-15');
  });

  it('conta dias de calendário', () => {
    expect(daysBetween('2025-01-01', '2026-11-15')).toBe(683);
    expect(daysBetween('2026-11-15', '2026-11-14')).toBe(-1);
  });

  it('valida fuso IANA', () => {
    expect(isValidTimezone('America/Belem')).toBe(true);
    expect(isValidTimezone('Marte/Olimpo')).toBe(false);
    expect(isValidTimezone('')).toBe(false);
  });
});

describe('TST-001/002: alterar data inicial recalcula', () => {
  const base = { type: 'CONTINUOUS' as const, timezoneId: SP };
  it('contínuo', () => {
    expect(calculate({ ...base, startDate: '2025-01-01' }, [], NOW).days).toBe(683);
    expect(calculate({ ...base, startDate: '2025-03-01' }, [], NOW).days).toBe(624);
  });
  it('reiniciável sem reset', () => {
    const c = { type: 'RESETTABLE' as const, timezoneId: SP };
    expect(calculate({ ...c, startDate: '2025-01-01' }, [], NOW).days).toBe(683);
    expect(calculate({ ...c, startDate: '2025-03-01' }, [], NOW).days).toBe(624);
  });
});

describe('TST-003/005: reset', () => {
  const c = { type: 'RESETTABLE' as const, timezoneId: SP };
  const events = [reset('2026-11-01T15:00:00Z')];

  it('conta desde o último reset e ignora a data inicial', () => {
    expect(calculate({ ...c, startDate: '2025-01-01' }, events, NOW).days).toBe(14);
    expect(calculate({ ...c, startDate: '2025-03-01' }, events, NOW).days).toBe(14);
  });

  it('usa o reset mais recente', () => {
    const many = [reset('2026-10-01T15:00:00Z'), reset('2026-11-10T15:00:00Z'), reset('2026-11-01T15:00:00Z')];
    expect(calculate({ ...c, startDate: '2025-01-01' }, many, NOW).days).toBe(5);
  });

  it('reset hoje zera', () => {
    expect(calculate({ ...c, startDate: '2025-01-01' }, [reset(NOW.toISOString())], NOW).days).toBe(0);
  });

  it('contínuo ignora eventos', () => {
    const cont = { type: 'CONTINUOUS' as const, timezoneId: SP, startDate: '2025-01-01' };
    expect(calculate(cont, events, NOW).days).toBe(683);
  });
});

describe('TST-007/008/009: fuso do contador manda', () => {
  const counter = { type: 'CONTINUOUS' as const, startDate: '2026-11-14' };
  const instant = new Date('2026-11-15T02:00:00Z');

  it('mesmo instante, resultado depende só do fuso do contador', () => {
    expect(calculate({ ...counter, timezoneId: SP }, [], instant).days).toBe(0);
    expect(calculate({ ...counter, timezoneId: AUCKLAND }, [], instant).days).toBe(1);
  });

  it('reset perto da meia-noite usa o fuso original', () => {
    const c = { type: 'RESETTABLE' as const, startDate: '2026-01-01', timezoneId: SP };
    // 02:00Z de 15/11 ainda é 14/11 em São Paulo
    const res = calculate(c, [reset('2026-11-15T02:00:00Z')], new Date('2026-11-15T12:00:00Z'));
    expect(res.days).toBe(1);
  });
});

describe('TST-010: TARGET', () => {
  const t = { type: 'TARGET' as const, startDate: '2026-01-01', timezoneId: SP };
  it('dias restantes', () => {
    expect(calculate({ ...t, targetDate: '2026-12-25' }, [], NOW)).toEqual({ days: 40, kind: 'REMAINING' });
  });
  it('no dia da meta', () => {
    expect(calculate({ ...t, targetDate: '2026-11-15' }, [], NOW)).toEqual({ days: 0, kind: 'AFTER_TARGET' });
  });
  it('dias após a meta', () => {
    expect(calculate({ ...t, targetDate: '2026-11-10' }, [], NOW)).toEqual({ days: 5, kind: 'AFTER_TARGET' });
  });
  it('alterar a data inicial não muda a contagem regressiva', () => {
    const a = calculate({ ...t, startDate: '2026-01-01', targetDate: '2026-12-25' }, [], NOW);
    const b = calculate({ ...t, startDate: '2026-06-01', targetDate: '2026-12-25' }, [], NOW);
    expect(a).toEqual(b);
  });
});

describe('TST-004/025: data inicial futura', () => {
  it('rejeita futuro em contínuo e reiniciável', () => {
    expect(validateStartDate('CONTINUOUS', '2026-11-16', SP, NOW)).toEqual(['START_DATE_FUTURE']);
    expect(validateStartDate('RESETTABLE', '2026-11-16', SP, NOW)).toEqual(['START_DATE_FUTURE']);
  });
  it('aceita hoje e passado', () => {
    expect(validateStartDate('CONTINUOUS', '2026-11-15', SP, NOW)).toEqual([]);
    expect(validateStartDate('CONTINUOUS', '2020-02-29', SP, NOW)).toEqual([]);
  });
  it('TARGET pode ter data inicial futura', () => {
    expect(validateStartDate('TARGET', '2027-01-01', SP, NOW)).toEqual([]);
  });
  it('rejeita data inexistente', () => {
    expect(validateStartDate('CONTINUOUS', '2026-02-30', SP, NOW)).toEqual(['INVALID_START_DATE']);
  });
  it('avalia "hoje" no fuso do contador', () => {
    const instant = new Date('2026-11-15T20:00:00Z'); // 15/11 em SP, 16/11 em Auckland
    expect(validateStartDate('CONTINUOUS', '2026-11-16', SP, instant)).toEqual(['START_DATE_FUTURE']);
    expect(validateStartDate('CONTINUOUS', '2026-11-16', AUCKLAND, instant)).toEqual([]);
  });
});

describe('validação do rascunho', () => {
  const ok = { name: 'Dias sem brigar', type: 'RESETTABLE' as const, startDate: '2026-11-01', timezoneId: SP };
  it('aceita um rascunho válido', () => {
    expect(validateDraft(ok, NOW)).toEqual([]);
  });
  it('exige nome, fuso válido e meta em TARGET', () => {
    expect(validateDraft({ ...ok, name: '  ' }, NOW)).toContain('NAME_REQUIRED');
    expect(validateDraft({ ...ok, timezoneId: 'X/Y' }, NOW)).toContain('INVALID_TIMEZONE');
    expect(validateDraft({ ...ok, type: 'TARGET' }, NOW)).toContain('TARGET_REQUIRED');
  });
});
