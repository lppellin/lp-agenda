import { useState } from 'react';
import { flushSync } from 'react-dom';
import { Plus } from 'lucide-react';
import type { ItemModalDefaults } from '../../context/WorkspaceContext';
import { MobileCreateSheet, type CreateSheetMode } from '../modals/MobileCreateSheet';

interface NewItemMenuButtonProps {
  defaultDateStr?: string;
  defaultMode?: CreateSheetMode;
  taskDefaults?: Omit<ItemModalDefaults, 'isProject'>;
  className?: string;
}

export function NewItemMenuButton({
  defaultDateStr,
  defaultMode = 'task',
  taskDefaults,
  className = 'desktop-only'
}: NewItemMenuButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className={className}>
        <button
          type="button"
          className="clean-btn primary"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => flushSync(() => setOpen(true))}
        >
          <Plus size={15} aria-hidden="true" />
          <span>Novo</span>
        </button>
      </div>

      <MobileCreateSheet
        open={open}
        onClose={() => setOpen(false)}
        defaultMode={defaultMode}
        defaultDateStr={defaultDateStr}
        taskDefaults={taskDefaults}
      />
    </>
  );
}
