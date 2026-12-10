import { api } from '../api/endpoints';
import { db } from '../data/db';
import { toRequestBody, type ReminderRule } from '../domain/reminders';
import { requestSync } from '../sync/engine';

/**
 * Contador recém-criado: os lembretes só existem no servidor, então esperamos a sincronização.
 * Devolve false se o contador não chegou à conta (visitante, offline) ou se a API recusou.
 */
export async function applyDraftReminders(counterId: string, drafts: ReminderRule[]): Promise<boolean> {
  if (drafts.length === 0) return true;
  try {
    await requestSync();
    if ((await db.counters.get(counterId))?.syncStatus !== 'SYNCED') return false;
    for (const d of drafts) await api.createReminder(counterId, toRequestBody(d));
    return true;
  } catch {
    return false;
  }
}
