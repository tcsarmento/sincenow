import type { ServerAudit, ServerCounter, ServerEvent } from '../sync/types';
import { request } from './client';

export interface SessionUser {
  id: string;
  email: string;
  emailVerified: boolean;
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
  register: (email: string, password: string) =>
    request<SessionUser>('POST', '/auth/register', { email, password }),
  login: (email: string, password: string) => request<SessionUser>('POST', '/auth/login', { email, password }),
  logout: () => request<void>('POST', '/auth/logout'),
  forgotPassword: (email: string) => request<void>('POST', '/auth/forgot-password', { email }),
  resetPassword: (token: string, newPassword: string) =>
    request<void>('POST', '/auth/reset-password', { token, newPassword }),
  verifyEmail: (token: string) => request<void>('POST', '/auth/verify-email', { token }),
  resendVerification: () => request<void>('POST', '/auth/resend-verification'),
  me: () => request<SessionUser & { createdAt: string }>('GET', '/users/me'),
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

  // --- sincronização ---
  sync: (body: { events?: unknown[]; startDateChanges?: unknown[] }) =>
    request<SyncResponse>('POST', '/sync/events', { events: [], startDateChanges: [], ...body }),
};
