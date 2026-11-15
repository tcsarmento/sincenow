CREATE TABLE counter_audit_events (
    id UUID PRIMARY KEY,
    counter_id UUID NOT NULL REFERENCES counters(id) ON DELETE CASCADE,
    action VARCHAR(40) NOT NULL,
    old_value JSONB,
    new_value JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_counter_audit_counter ON counter_audit_events(counter_id, created_at DESC);
