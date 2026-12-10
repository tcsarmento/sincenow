export type CounterType = 'CONTINUOUS' | 'RESETTABLE' | 'TARGET';
export type SyncStatus = 'PENDING' | 'SYNCED' | 'CONFLICT';

export interface Counter {
  id: string;
  name: string;
  description?: string;
  type: CounterType;
  /** Data de calendário (YYYY-MM-DD). */
  startDate: string;
  /** Data de calendário (YYYY-MM-DD); obrigatória em TARGET. */
  targetDate?: string;
  /** Fuso IANA definido na criação; imutável no MVP. */
  timezoneId: string;
  icon?: string;
  color?: string;
  favorite: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
  /** RN029: ausente = USER. */
  source?: 'USER' | 'HOLIDAY';
  /** RN029: `YYYY-MM-DD:SLUG`, só em contadores HOLIDAY. */
  holidayKey?: string;
}

export interface CounterEvent {
  /** Também é a chave idempotente na sincronização. */
  id: string;
  counterId: string;
  eventType: 'RESET';
  /** Instante ISO-8601 (UTC). */
  eventDate: string;
  timezoneId: string;
  /** Eventos criados no dispositivo não têm horário validado pelo servidor. */
  origin: 'SERVER' | 'OFFLINE';
  description?: string;
  syncStatus: SyncStatus;
}

export interface AuditEntry {
  id: string;
  counterId: string;
  action: 'START_DATE_CHANGED';
  oldValue: Record<string, unknown>;
  newValue: Record<string, unknown>;
  createdAt: string;
}

export type ResultKind = 'ELAPSED' | 'REMAINING' | 'AFTER_TARGET';

export interface CounterResult {
  days: number;
  kind: ResultKind;
}
