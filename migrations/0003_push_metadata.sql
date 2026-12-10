-- LP Agenda — Metadata for Web Push subscriptions (platform, user-agent & timezone offset)
ALTER TABLE push_subscriptions ADD COLUMN platform TEXT NOT NULL DEFAULT '';
ALTER TABLE push_subscriptions ADD COLUMN user_agent TEXT NOT NULL DEFAULT '';
ALTER TABLE push_subscriptions ADD COLUMN tz_offset_minutes INTEGER NOT NULL DEFAULT -180;
ALTER TABLE push_subscriptions ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';
