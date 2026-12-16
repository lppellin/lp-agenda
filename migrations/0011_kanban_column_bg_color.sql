-- Add optional background color for kanban columns (empty = theme default)
ALTER TABLE kanban_columns ADD COLUMN bg_color TEXT NOT NULL DEFAULT '';
