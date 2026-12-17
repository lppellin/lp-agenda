-- LP Agenda — Add created_at to checklist_items for sorting by creation order
-- SQLite nao aceita DEFAULT nao constante (datetime('now')) em ADD COLUMN,
-- entao usamos DEFAULT '' e fazemos backfill com UPDATE.
ALTER TABLE checklist_items ADD COLUMN created_at TEXT NOT NULL DEFAULT '';

-- Backfill dos itens existentes com o timestamp atual
UPDATE checklist_items SET created_at = datetime('now') WHERE created_at = '';
