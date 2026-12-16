-- LP Agenda — Per-item individual color override (empty = inherit default type color)
ALTER TABLE items ADD COLUMN color TEXT NOT NULL DEFAULT '';
