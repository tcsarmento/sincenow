CREATE INDEX idx_counters_user ON counters(user_id);
CREATE INDEX idx_counter_events_counter ON counter_events(counter_id, event_date DESC);
