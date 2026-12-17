-- LP Agenda — Favorite (star) flag for calendar events
ALTER TABLE calendar_events ADD COLUMN starred INTEGER NOT NULL DEFAULT 0;
