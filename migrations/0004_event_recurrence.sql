-- LP Agenda — Recurring calendar events support
ALTER TABLE calendar_events ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none';
ALTER TABLE calendar_events ADD COLUMN recurrence_end TEXT NOT NULL DEFAULT '';
ALTER TABLE calendar_events ADD COLUMN recurrence_exceptions_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE calendar_events ADD COLUMN recurrence_parent_id TEXT NOT NULL DEFAULT '';
