CREATE TABLE counters (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(500),
    type VARCHAR(20) NOT NULL,
    start_date DATE NOT NULL,
    target_date DATE,
    timezone_id VARCHAR(80) NOT NULL,
    icon VARCHAR(40),
    color VARCHAR(20),
    favorite BOOLEAN NOT NULL DEFAULT FALSE,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_counter_type CHECK (type IN ('CONTINUOUS', 'RESETTABLE', 'TARGET')),
    CONSTRAINT chk_counter_target CHECK (type <> 'TARGET' OR target_date IS NOT NULL),
    CONSTRAINT chk_counter_timezone CHECK (timezone_id IS NOT NULL AND length(timezone_id) > 0)
);
