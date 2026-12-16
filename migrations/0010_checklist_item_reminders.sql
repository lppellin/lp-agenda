-- LP Agenda — Per-checklist-item standalone reminders (Trello-style)
ALTER TABLE checklist_items ADD COLUMN reminder_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE checklist_items ADD COLUMN reminder_at TEXT;
ALTER TABLE checklist_items ADD COLUMN reminder_all_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE checklist_items ADD COLUMN reminder_sent INTEGER NOT NULL DEFAULT 0;
