-- Feriados nacionais como contadores (RN029). Formato de holiday_key e regras de HOLIDAY validados na aplicação.
ALTER TABLE counters ADD COLUMN source VARCHAR(10) NOT NULL DEFAULT 'USER';
ALTER TABLE counters ADD COLUMN holiday_key VARCHAR(40);
ALTER TABLE counters ADD CONSTRAINT chk_counters_source CHECK (source IN ('USER', 'HOLIDAY'));
CREATE UNIQUE INDEX idx_counters_user_holiday_key ON counters(user_id, holiday_key) WHERE holiday_key IS NOT NULL;

ALTER TABLE users ADD COLUMN holidays_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN holidays_dismissed JSONB NOT NULL DEFAULT '[]';
