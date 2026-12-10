import type { Counter } from '../domain/types';

export type OpType =
  | 'CREATE_COUNTER'
  | 'UPDATE_COUNTER'
  | 'START_DATE_CHANGE'
  | 'RESET_EVENT'
  | 'DELETE_COUNTER';

/** Contador como o servidor devolve (sem os campos só de exibição). */
export interface ServerCounter {
  id: string;
  name: string;
  description?: string;
  type: Counter['type'];
  startDate: string;
  targetDate?: string;
  timezoneId: string;
  icon?: string;
  color?: string;
  favorite: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  currentDays: number;
  resultKind: string;
  lastResetAt?: string;
  source?: 'USER' | 'HOLIDAY';
  holidayKey?: string | null;
}

export interface ServerEvent {
  id: string;
  counterId: string;
  eventType: 'RESET';
  eventDate: string;
  origin: 'SERVER' | 'OFFLINE';
  description?: string;
}

export interface ServerAudit {
  id: string;
  action: string;
  oldValue?: string;
  newValue?: string;
  createdAt: string;
}

export interface QueueOp {
  seq?: number;
  type: OpType;
  counterId: string;
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  /** CONFLICT: aguardando decisão do usuário; o motor não reenvia nem passa à frente das operações deste contador. */
  status: 'PENDING' | 'CONFLICT';
  conflict?: { reason: string; current?: ServerCounter };
}
