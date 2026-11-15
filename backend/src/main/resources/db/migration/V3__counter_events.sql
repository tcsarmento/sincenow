CREATE TABLE counter_events (
    id UUID PRIMARY KEY,
    counter_id UUID NOT NULL REFERENCES counters(id) ON DELETE CASCADE,
    event_type VARCHAR(30) NOT NULL,
    event_date TIMESTAMPTZ NOT NULL,
    origin VARCHAR(10) NOT NULL,
    client_event_at TIMESTAMPTZ,
    description VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_event_type CHECK (event_type IN ('RESET')),
    CONSTRAINT chk_event_origin CHECK (origin IN ('SERVER', 'OFFLINE'))
);
