-- Add show_in_tracking flag to kanban_columns for dynamic Acompanhamento sidebar blocks
ALTER TABLE kanban_columns ADD COLUMN show_in_tracking INTEGER NOT NULL DEFAULT 0;

-- Enable tracking by default for "A Fazer" and "Em Andamento" columns
UPDATE kanban_columns
SET show_in_tracking = 1
WHERE id IN ('col_todo', 'col_doing')
   OR lower(name) LIKE '%a fazer%'
   OR lower(name) LIKE '%em andamento%';
