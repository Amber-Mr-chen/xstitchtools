ALTER TABLE shipsite_events RENAME COLUMN created_at TO occurred_at;
CREATE INDEX events_time ON shipsite_events(occurred_at);
