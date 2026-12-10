-- LP Agenda — Multi-day calendar events support
ALTER TABLE calendar_events ADD COLUMN end_date TEXT NOT NULL DEFAULT '';
