import { forwardRef, useMemo, useState } from 'react';
import { Calendar, Flag, Plus } from 'lucide-react';
import type { TaskItem } from '../../../shared/types';
import { useWorkspace } from '../../context/WorkspaceContext';
import { parseQuickAdd } from '../../utils/quickAdd';
import { toDateStr, uid } from '../../utils/dates';

interface QuickAddBarProps {
  placeholder?: string;
  showHint?: boolean;
  defaultListId?: string;
  defaultDateStr?: string;
  defaultIsProject?: boolean;
  defaultStarred?: boolean;
}

export const QuickAddBar = forwardRef<HTMLInputElement, QuickAddBarProps>(function QuickAddBar(
  {
    placeholder = 'Adicionar tarefa, ex.: Revisar PR amanhã 15h #Engenharia !alta',
    showHint = false,
    defaultListId,
    defaultDateStr,
    defaultIsProject = false,
    defaultStarred = false
  },
  ref
) {
  const { lists, kanbanColumns, saveItem } = useWorkspace();
  const [value, setValue] = useState('');

  const parsed = useMemo(() => parseQuickAdd(value, lists), [value, lists]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = (parsed.title || value).trim();
    if (!cleanTitle) return;

    const effectiveDate = parsed.dateStr || defaultDateStr || null;
    const hasReminder = Boolean(effectiveDate || parsed.time);
    const reminderDate = effectiveDate || toDateStr(new Date());
    const reminderTime = parsed.time || '12:00';
    const defaultTodoCol =
      kanbanColumns.find((c) => /a fazer|todo/i.test(c.name))?.id || kanbanColumns[0]?.id || '';

    const newItem: TaskItem = {
      id: uid('item'),
      title: cleanTitle,
      description: '',
      isProject: defaultIsProject,
      completed: false,
      starred: parsed.starred || defaultStarred,
      reminderEnabled: hasReminder,
      reminderAt: hasReminder ? `${reminderDate}T${reminderTime}` : '',
      reminderAllDay: hasReminder && !parsed.time,
      listId: parsed.list?.id || defaultListId || lists[0]?.id || '',
      kanbanColumnId: hasReminder ? defaultTodoCol : '',
      kanbanPosition: 0,
      checklists: [],
      comments: [],
      createdAt: new Date().toISOString()
    };

    setValue('');
    await saveItem(newItem, true);
  };

  return (
    <form className="qa-wrap" onSubmit={handleSubmit}>
      <label className="qa-box">
        <Plus size={17} color="var(--muted)" aria-hidden="true" style={{ flexShrink: 0 }} />
        <span className="sr-only">Adicionar tarefa</span>
        <input
          ref={ref}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          autoComplete="off"
        />
        {(parsed.dayLabel || parsed.time || parsed.list || parsed.priority) && (
          <span className="qa-chips">
            {(parsed.dayLabel || parsed.time) && (
              <span className="qa-chip">
                <Calendar size={12} aria-hidden="true" />
                {[parsed.dayLabel || 'Hoje', parsed.time].filter(Boolean).join(', ')}
              </span>
            )}
            {parsed.list && (
              <span className="qa-chip neutral">
                <span className="clean-list-dot" style={{ background: parsed.list.color }} />
                {parsed.list.name}
              </span>
            )}
            {parsed.priority && (
              <span className={`qa-chip ${parsed.priority === 'high' ? 'red' : 'neutral'}`}>
                <Flag size={12} aria-hidden="true" />
                {parsed.priority === 'high' ? 'Alta' : parsed.priority === 'med' ? 'Média' : 'Baixa'}
              </span>
            )}
          </span>
        )}
      </label>
      {showHint && (
        <p className="qa-hint">
          Entende <code>hoje</code>, <code>amanhã</code>, <code>sex</code>, <code>15h</code>, <code>#lista</code> e{' '}
          <code>!alta</code>. Pressione Enter para salvar.
        </p>
      )}
    </form>
  );
});
