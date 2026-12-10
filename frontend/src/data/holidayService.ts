import { api } from '../api/endpoints';
import { holidayCounterId, holidayName, isDefaultHolidayName, planHolidayCounters, todayInZone } from '../domain/holidays';
import { getLanguage, type Language } from '../i18n';
import { requestSync } from '../sync/engine';
import { getMeta, setMeta } from '../sync/meta';
import { getState } from '../sync/store';
import { db } from './db';
import { createCounter, deleteCounter, deviceTimezone, updateCounter } from './repo';

/** RN029: feriados nacionais como contadores. Atualização local e idempotente. */

export const META_HOLIDAYS_ENABLED = 'holidaysEnabled';
export const META_HOLIDAYS_DISMISSED = 'holidaysDismissed';
export const META_HOLIDAYS_MONTH = 'holidaysRefreshedMonth';
/** Escopo do id dos contadores de feriado do visitante (descartados ao criar conta). */
export const LOCAL_SCOPE = 'local';

export interface HolidayPrefs {
  enabled: boolean;
  dismissed: string[];
}

const currentUserId = (): string | undefined => {
  const s = getState().session;
  return s.status === 'authenticated' ? s.user?.id : undefined;
};

/** Mantém só as chaves do mês (`YYYY-MM`), sem repetição. */
export function pruneDismissed(keys: string[], month: string): string[] {
  return [...new Set(keys)].filter((k) => k.startsWith(month)).sort();
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

async function readLocalPrefs(): Promise<HolidayPrefs> {
  return {
    enabled: (await getMeta<boolean>(META_HOLIDAYS_ENABLED)) ?? false,
    dismissed: (await getMeta<string[]>(META_HOLIDAYS_DISMISSED)) ?? [],
  };
}

async function writeLocalPrefs(p: HolidayPrefs): Promise<void> {
  await setMeta(META_HOLIDAYS_ENABLED, p.enabled);
  await setMeta(META_HOLIDAYS_DISMISSED, p.dismissed);
}

/** Logado: o valor da conta vale (o local é só cache offline). Visitante: só local. */
export async function getHolidayPrefs(month?: string): Promise<HolidayPrefs> {
  const local = await readLocalPrefs();
  if (!currentUserId()) return local;
  try {
    const me = await api.me();
    const enabled = me.holidaysEnabled ?? false;
    const server = me.holidaysDismissed ?? [];
    // Dispensas feitas offline não se perdem: união com o cache local.
    const dismissed = month ? pruneDismissed([...server, ...local.dismissed], month) : server;
    if (enabled && !sameSet(dismissed, server)) void api.setHolidayPrefs({ holidaysDismissed: dismissed }).catch(() => {});
    const prefs = { enabled, dismissed: enabled ? dismissed : [] };
    await writeLocalPrefs(prefs);
    return prefs;
  } catch {
    return local;
  }
}

let chain: Promise<unknown> = Promise.resolve();
/** Serializa as atualizações (abertura, foco e toggle podem coincidir). */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn);
  chain = next.catch(() => {});
  return next;
}

async function holidayCounters() {
  return (await db.counters.toArray()).filter((c) => c.source === 'HOLIDAY' && c.holidayKey);
}

/** Atualização idempotente: remove os passados e cria os do mês corrente. */
export function refreshHolidays(now = new Date()): Promise<void> {
  return serial(() => doRefresh(now));
}

async function doRefresh(now: Date): Promise<void> {
  if (getState().session.status === 'loading') return;
  const userId = currentUserId();
  if (userId) await requestSync().catch(() => {}); // traz os contadores da conta antes de planejar
  const timeZone = deviceTimezone();
  const month = todayInZone(now, timeZone).slice(0, 7);
  const prefs = await getHolidayPrefs(month);
  const existing = await holidayCounters();

  const plan = planHolidayCounters({
    now,
    timeZone,
    enabled: prefs.enabled,
    lang: getLanguage(),
    dismissed: prefs.dismissed,
    existing: existing.map((c) => ({ holidayKey: c.holidayKey!, targetDate: c.targetDate ?? '' })),
  });

  const removeKeys = new Set(plan.toRemove);
  for (const c of existing) if (removeKeys.has(c.holidayKey!)) await deleteCounter(c.id, now);

  const scope = userId ?? LOCAL_SCOPE;
  const today = todayInZone(now, timeZone);
  for (const h of plan.toCreate) {
    const id = holidayCounterId(scope, h.key);
    if (await db.counters.get(id)) continue;
    await createCounter(
      { id, source: 'HOLIDAY', holidayKey: h.key, name: h.name, type: 'TARGET', startDate: today, targetDate: h.date, timezoneId: timeZone },
      now,
    );
  }

  const pruned = pruneDismissed(prefs.dismissed, month);
  await writeLocalPrefs({ enabled: prefs.enabled, dismissed: pruned });
  await setMeta(META_HOLIDAYS_MONTH, month);
  if (userId && !sameSet(pruned, prefs.dismissed)) void api.setHolidayPrefs({ holidaysDismissed: pruned }).catch(() => {});
}

/**
 * RN030: renomeia os contadores de feriado cujo nome ainda é o padrão (em qualquer idioma) para o idioma novo.
 * Nome editado pelo usuário é preservado. A edição sincroniza como qualquer outra.
 */
export function renameHolidayCounters(lang: Language, now = new Date()): Promise<void> {
  return serial(async () => {
    for (const c of await holidayCounters()) {
      const slug = c.holidayKey!.split(':')[1];
      const target = holidayName(slug, lang);
      if (c.name !== target && isDefaultHolidayName(slug, c.name)) await updateCounter(c.id, { name: target }, now);
    }
  });
}

/** Liga/desliga. Logado exige a conta (PATCH); falha propaga e nada muda. */
export function setHolidaysEnabled(enabled: boolean, now = new Date()): Promise<void> {
  return serial(async () => {
    if (currentUserId()) {
      await api.setHolidayPrefs(enabled ? { holidaysEnabled: true } : { holidaysEnabled: false, holidaysDismissed: [] });
    }
    await writeLocalPrefs({ enabled, dismissed: [] });
    if (!enabled) for (const c of await holidayCounters()) await deleteCounter(c.id, now);
    await doRefresh(now);
  });
}

/** Apagar um contador de feriado o dispensa (não volta até religar a opção). */
export async function deleteCounterAndDismiss(id: string, now = new Date()): Promise<void> {
  const c = await db.counters.get(id);
  await deleteCounter(id, now);
  if (c?.source !== 'HOLIDAY' || !c.holidayKey) return;
  const month = todayInZone(now, deviceTimezone()).slice(0, 7);
  const local = await readLocalPrefs();
  const dismissed = pruneDismissed([...local.dismissed, c.holidayKey], month);
  await writeLocalPrefs({ ...local, dismissed });
  if (currentUserId()) void api.setHolidayPrefs({ holidaysDismissed: dismissed }).catch(() => {});
}

/**
 * Ao entrar numa conta: descarta contadores de feriado do visitante/outra conta (ids de outro escopo), sem enfileirar.
 * `adoptLocal`: conta nova assume a preferência local (RN029).
 */
export async function adoptAccountScope(userId: string, opts: { adoptLocal?: boolean; resetCache?: boolean } = {}): Promise<void> {
  await serial(async () => {
    const stale = (await holidayCounters()).filter((c) => c.id !== holidayCounterId(userId, c.holidayKey!));
    await db.transaction('rw', db.counters, db.events, db.audit, db.queue, async () => {
      for (const c of stale) {
        await db.events.where('counterId').equals(c.id).delete();
        await db.audit.where('counterId').equals(c.id).delete();
        await db.queue.where('counterId').equals(c.id).delete();
        await db.counters.delete(c.id);
      }
    });
    if (opts.adoptLocal) {
      const local = await readLocalPrefs();
      if (local.enabled) {
        await api
          .setHolidayPrefs({ holidaysEnabled: true, holidaysDismissed: local.dismissed })
          .catch(() => {});
      }
    } else if (opts.resetCache) {
      await writeLocalPrefs({ enabled: false, dismissed: [] });
    }
  });
}

/** Conta excluída: os de feriado (com ids da conta) são descartados; a preferência local é mantida. */
export async function discardHolidayCounters(): Promise<void> {
  await db.transaction('rw', db.counters, db.events, db.audit, db.queue, async () => {
    for (const c of await holidayCounters()) {
      await db.events.where('counterId').equals(c.id).delete();
      await db.audit.where('counterId').equals(c.id).delete();
      await db.queue.where('counterId').equals(c.id).delete();
      await db.counters.delete(c.id);
    }
  });
}
