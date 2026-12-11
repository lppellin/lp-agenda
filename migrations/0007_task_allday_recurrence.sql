-- LP Agenda — All-day reminders & task recurrence
ALTER TABLE items ADD COLUMN reminder_all_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE items ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none';
ALTER TABLE items ADD COLUMN recurrence_end TEXT NOT NULL DEFAULT '';
