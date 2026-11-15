import { useSyncExternalStore } from 'react';
import type { SessionUser } from '../api/endpoints';

export type SessionStatus = 'loading' | 'guest' | 'authenticated';

/**
 * - idle: em dia ou aguardando
 * - syncing: enviando/recebendo
 * - offline: sem rede; tenta de novo sozinho
 * - error: falha do servidor ou limite de requisições; tenta de novo depois
 * - needs-verification: e-mail ainda não confirmado (RN022)
 */
export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'error' | 'needs-verification';

export interface AppState {
  session: { status: SessionStatus; user?: SessionUser };
  /** needsConsent: há dados locais que ainda não pertencem a esta conta; falta o usuário aceitar enviá-los. */
  sync: { phase: SyncPhase; lastSyncAt?: string; error?: string; needsConsent?: boolean };
}

let state: AppState = { session: { status: 'loading' }, sync: { phase: 'idle' } };
const listeners = new Set<() => void>();

export const getState = (): AppState => state;

export function setState(patch: { session?: Partial<AppState['session']>; sync?: Partial<AppState['sync']> }): void {
  state = {
    session: patch.session ? { ...state.session, ...patch.session } : state.session,
    sync: patch.sync ? { ...state.sync, ...patch.sync } : state.sync,
  };
  listeners.forEach((l) => l());
}

/** Troca a sessão inteira (sem herdar `user` da anterior). */
export function replaceSession(session: AppState['session']): void {
  state = { ...state, session };
  listeners.forEach((l) => l());
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState);
}
