import type { ServerAudit, ServerCounter, ServerEvent } from '../sync/types';
import type { ReminderRule } from '../domain/reminders';
import { request } from './client';

export interface SessionUser {
  id: string;
  email: string;
  emailVerified: boolean;
}

export interface PushDevice {
  id: string;
  userAgent?: string;
  createdAt: string;
  lastSeenAt?: string;
}

export type SyncStatusResult = 'ACCEPTED' | 'DUPLICATE' | 'CONFLICT' | 'REJECTED';

export interface SyncResult {
  ref: string;
  status: SyncStatusResult;
  reasons: string[];
  current?: ServerCounter;
}

export interface SyncResponse {
  events: SyncResult[];
  startDateChanges: SyncResult[];
}

export const api = {
  // --- conta ---
  register: (email: string, password: string, language?: string) =>
    request<SessionUser>('POST', '/auth/register', { email, password, ...(language && { language }) }),
  login: (email: string, password: string) => request<SessionUser>('POST', '/auth/login', { email, password }),
  logout: () => request<void>('POST', '/auth/logout'),
  forgotPassword: (email: string) => request<void>('POST', '/auth/forgot-password', { email }),
  resetPassword: (token: string, newPassword: string) =>
    request<void>('POST', '/auth/reset-password', { token, newPassword }),
  verifyEmail: (token: string) => request<void>('POST', '/auth/verify-email', { token }),
  resendVerification: () => request<void>('POST', '/auth/resend-verification'),
  me: () =>
    request<
      SessionUser & {
        createdAt: string;
        genericPushText?: boolean;
        holidaysEnabled?: boolean;
        holidaysDismissed?: string[];
        language?: string;
      }
    >('GET', '/users/me'),
  setHolidayPrefs: (prefs: { holidaysEnabled?: boolean; holidaysDismissed?: string[] }) =>
    request<unknown>('PATCH', '/users/me', prefs),
  setLanguage: (language: string) => request<unknown>('PATCH', '/users/me', { language }),
  setGenericPushText: (genericPushText: boolean) =>
    request<unknown>('PATCH', '/users/me', { genericPushText }),
  exportData: () => request<unknown>('GET', '/users/me/export'),
  deleteAccount: () => request<void>('DELETE', '/users/me'),

  // --- contadores ---
  listCounters: () => request<ServerCounter[]>('GET', '/counters'),
  getEvents: (id: string) => request<ServerEvent[]>('GET', `/counters/${id}/events`),
  getAudit: (id: string) => request<ServerAudit[]>('GET', `/counters/${id}/audit`),
  createCounter: (body: Record<string, unknown>) => request<ServerCounter>('POST', '/counters', body),
  patchCounter: (id: string, body: Record<string, unknown>) =>
    request<ServerCounter>('PATCH', `/counters/${id}`, body),
  deleteCounter: (id: string) => request<void>('DELETE', `/counters/${id}`),
  /** Reset online: o instante é do servidor; a chave idempotente vira o id do evento. */
  reset: (id: string, idempotencyKey: string) =>
    request<{ counterId: string }>('POST', `/counters/${id}/reset`, undefined, {
      headers: { 'Idempotency-Key': idempotencyKey },
    }),

  // --- lembretes e push (só online) ---
  listReminders: (counterId: string) => request<ReminderRule[]>('GET', `/counters/${counterId}/reminders`),
  createReminder: (counterId: string, body: Record<string, unknown>) =>
    request<ReminderRule>('POST', `/counters/${counterId}/reminders`, body),
  patchReminder: (counterId: string, ruleId: string, body: Record<string, unknown>) =>
    request<ReminderRule>('PATCH', `/counters/${counterId}/reminders/${ruleId}`, body),
  deleteReminder: (counterId: string, ruleId: string) =>
    request<void>('DELETE', `/counters/${counterId}/reminders/${ruleId}`),
  vapidPublicKey: () => request<{ publicKey: string }>('GET', '/push/vapid-public-key'),
  registerPush: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    request<PushDevice>('POST', '/push/subscriptions', sub),
  listPushDevices: () => request<PushDevice[]>('GET', '/push/subscriptions'),
  deletePushDevice: (id: string) => request<void>('DELETE', `/push/subscriptions/${id}`),

  // --- sincronização ---
  sync: (body: { events?: unknown[]; startDateChanges?: unknown[] }) =>
    request<SyncResponse>('POST', '/sync/events', { events: [], startDateChanges: [], ...body }),
};
