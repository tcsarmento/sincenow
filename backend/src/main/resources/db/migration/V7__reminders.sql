-- Lembretes (RN028). O limite de 5 regras por contador é validado na aplicação.
CREATE TABLE reminder_rules (
    id UUID PRIMARY KEY,
    counter_id UUID NOT NULL REFERENCES counters(id) ON DELETE CASCADE,
    kind VARCHAR(20) NOT NULL,
    value INT,
    time_of_day TIME NOT NULL DEFAULT '09:00',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_reminder_kind CHECK (kind IN ('DAYS_BEFORE', 'ON_TARGET', 'FINAL_COUNTDOWN', 'MILESTONE', 'ANNIVERSARY'))
);

CREATE TABLE reminder_deliveries (
    id UUID PRIMARY KEY,
    rule_id UUID NOT NULL REFERENCES reminder_rules(id) ON DELETE CASCADE,
    due_date DATE NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_reminder_delivery UNIQUE (rule_id, due_date)
);

CREATE TABLE push_subscriptions (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint VARCHAR(2048) NOT NULL,
    p256dh VARCHAR(255) NOT NULL,
    auth VARCHAR(255) NOT NULL,
    user_agent VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_push_subscriptions_endpoint UNIQUE (endpoint)
);

ALTER TABLE users ADD COLUMN generic_push_text BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX idx_reminder_rules_counter ON reminder_rules(counter_id);
CREATE INDEX idx_push_subscriptions_user ON push_subscriptions(user_id);
