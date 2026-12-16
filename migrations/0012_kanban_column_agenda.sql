-- Add show_in_agenda flag to kanban_columns for showing active column projects in Hoje and Calendar
ALTER TABLE kanban_columns ADD COLUMN show_in_agenda INTEGER NOT NULL DEFAULT 0;

-- Enable by default for "Em Andamento" column
UPDATE kanban_columns
SET show_in_agenda = 1
WHERE id = 'col_doing'
   OR lower(name) LIKE '%em andamento%';
