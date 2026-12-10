# 02 — Modelo de dados

Proposta de especificação; nada foi aplicado. Colunas além das citadas no backlog original (nome, ícone etc.) vêm do modelo do frontend.

## PostgreSQL

### users
| Campo | Tipo | Regra |
|---|---|---|
| id | UUID | PK |
| email | VARCHAR(255) | Único |
| password_hash | VARCHAR(255) | Argon2id |
| email_verified_at | TIMESTAMPTZ | Nulo até confirmar |
| created_at, updated_at | TIMESTAMPTZ | |

### counters
| Campo | Tipo | Regra |
|---|---|---|
| id | UUID | PK (gerado no cliente) |
| user_id | UUID | FK users, ON DELETE CASCADE |
| name | VARCHAR(120) | Obrigatório |
| description | VARCHAR(500) | |
| type | VARCHAR(20) | CONTINUOUS, RESETTABLE, TARGET |
| start_date | DATE | Editável |
| target_date | DATE | Obrigatório se TARGET |
| timezone_id | VARCHAR(80) | NOT NULL, imutável no MVP |
| icon, color | VARCHAR | |
| favorite | BOOLEAN | |
| version | BIGINT | Controle de concorrência |
| created_at, updated_at | TIMESTAMPTZ | |

```sql
ALTER TABLE counters ADD CONSTRAINT chk_counter_target
  CHECK (type <> 'TARGET' OR target_date IS NOT NULL);
ALTER TABLE counters ADD CONSTRAINT chk_counter_timezone
  CHECK (timezone_id IS NOT NULL AND length(timezone_id) > 0);
```
A validação de data futura e do fuso IANA (`ZoneId.of()`) é feita na aplicação.

### counter_events
| Campo | Tipo | Descrição |
|---|---|---|
| id | UUID | PK; também a chave idempotente |
| counter_id | UUID | FK counters, CASCADE |
| event_type | VARCHAR(30) | RESET |
| event_date | TIMESTAMPTZ | Instante da reinicialização |
| origin | VARCHAR(10) | SERVER ou OFFLINE |
| client_event_at | TIMESTAMPTZ | Nulo quando online |
| description | VARCHAR(500) | Opcional |
| created_at | TIMESTAMPTZ | |

Índice: `(counter_id, event_date DESC)`. O último reset é o evento mais recente.

### counter_audit_events
```sql
CREATE TABLE counter_audit_events (
    id UUID PRIMARY KEY,
    counter_id UUID NOT NULL REFERENCES counters(id) ON DELETE CASCADE,
    action VARCHAR(40) NOT NULL,
    old_value JSONB,
    new_value JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_counter_audit_counter
    ON counter_audit_events(counter_id, created_at DESC);
```
Exemplo: `START_DATE_CHANGED`, com `old_value {"startDate":"2025-01-01"}` e `new_value {"startDate":"2025-03-01","source":"OFFLINE","clientChangedAt":"..."}`.

### Idioma (RN030)
- `users.language` (VARCHAR(5) NOT NULL DEFAULT 'pt-BR', valores `pt-BR`, `en`, `nl`, validado na aplicação). Contas existentes ficam `pt-BR`; cadastro novo grava o idioma enviado.
- IndexedDB: configuração local `language` na store de configurações (visitante e cache offline da conta).

### Feriados (RN029)
- `counters`: `source` (VARCHAR(10) NOT NULL DEFAULT 'USER'; `USER` ou `HOLIDAY`) e `holiday_key` (VARCHAR(40), nulo para USER). Índice único parcial (`user_id`, `holiday_key`) WHERE `holiday_key` IS NOT NULL.
- `users`: `holidays_enabled` (boolean NOT NULL DEFAULT false) e `holidays_dismissed` (JSONB NOT NULL DEFAULT '[]', lista de `holidayKey` do mês corrente; o cliente remove as antigas).
- IndexedDB: `Counter` ganha `source?: 'USER' | 'HOLIDAY'` e `holidayKey?: string`; configurações locais do visitante guardam `holidaysEnabled`, `holidaysDismissed` e `holidaysRefreshedMonth` (`YYYY-MM`).

### Lembretes (RN028)
- `reminder_rules`: `id`, `counter_id` (FK CASCADE), `kind` (`DAYS_BEFORE`, `ON_TARGET`, `FINAL_COUNTDOWN`, `MILESTONE`, `ANNIVERSARY`), `value` (INT, nulo quando não se aplica; em `ANNIVERSARY` é o intervalo em meses), `time_of_day` (TIME, padrão 09:00), `enabled`, `created_at`. Máximo de 5 por contador (aplicação).
- `reminder_deliveries`: `id`, `rule_id` (FK CASCADE), `due_date` (DATE), `sent_at`; UNIQUE(`rule_id`, `due_date`) garante idempotência.
- `push_subscriptions`: `id`, `user_id` (FK CASCADE), `endpoint` (UNIQUE), `p256dh`, `auth`, `user_agent` (curto), `created_at`, `last_seen_at`. Chaves só no servidor; sem PII em logs.
- `users`: preferência `generic_push_text` (boolean, padrão false).

### Tokens
`refresh_tokens`, `password_reset_tokens`, `email_verification_tokens`: cada uma com `id`, `user_id` (FK CASCADE), `token_hash`, `expires_at` e `used_at` ou `revoked_at`. Tokens só existem como hash.

## Migrations Flyway (consolidadas, pois não há produção)
| Versão | Conteúdo | Prioridade |
|---|---|---|
| V1 | users (com email_verified_at) | P0 |
| V2 | counters (com timezone_id, version, updated_at e CHECKs) | P0 |
| V3 | counter_events (com origin e client_event_at) | P0 |
| V4 | Índices | P0 |
| V5 | counter_audit_events | P1 |
| V6 | refresh_tokens, password_reset_tokens, email_verification_tokens | P1 |
| V7 | reminder_rules, reminder_deliveries, push_subscriptions, users.generic_push_text | P2 |
| V8 | counters.source, counters.holiday_key (+ índice único), users.holidays_enabled, users.holidays_dismissed | P2 |
| V9 | users.language | P2 |

Depois de aplicada em qualquer ambiente real, uma migration não é modificada; mudanças viram migrations novas.

## IndexedDB (frontend)
```ts
export interface Counter {
  id: string;
  name: string;
  description?: string;
  type: 'CONTINUOUS' | 'RESETTABLE' | 'TARGET';
  startDate: string;
  targetDate?: string;
  timezoneId: string;
  icon?: string;
  color?: string;
  favorite: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  syncStatus: 'PENDING' | 'SYNCED' | 'CONFLICT';
}

export interface CounterEvent {
  id: string;
  counterId: string;
  eventType: 'RESET';
  eventDate: string;
  timezoneId: string;
  origin: 'SERVER' | 'OFFLINE';
  description?: string;
  syncStatus: 'PENDING' | 'SYNCED' | 'CONFLICT';
}
```
A fila de sincronização é uma store separada, independente de contadores e eventos.
