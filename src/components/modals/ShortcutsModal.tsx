import { Keyboard, X } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

interface ShortcutRow {
  keys: string[];
  description: string;
}

const GLOBAL_SHORTCUTS: ShortcutRow[] = [
  { keys: ['X'], description: 'Abrir Hoje' },
  { keys: ['T'], description: 'Abrir todas as tarefas' },
  { keys: ['C'], description: 'Abrir Calendário' },
  { keys: ['Q'], description: 'Abrir Quadro' },
  { keys: ['H'], description: 'Ir para hoje (no Calendário e na aba Hoje)' },
  { keys: ['P'], description: 'Abrir busca' },
  { keys: ['N'], description: 'Criar nova tarefa' },
  { keys: ['J'], description: 'Abrir Favoritos' },
  { keys: ['Ctrl B'], description: 'Abrir / fechar menu esquerdo' },
  { keys: ['Ctrl K'], description: 'Abrir / fechar menu direito' },
  { keys: ['Ctrl Enter'], description: 'Salvar (em qualquer tela)' },
  { keys: ['Ctrl Delete'], description: 'Excluir o item aberto no modal' },
  { keys: ['Ctrl Z', 'Ctrl Y'], description: 'Desfazer / Refazer' }
];

const CALENDAR_SHORTCUTS: ShortcutRow[] = [
  { keys: ['M'], description: 'Visão Mês' },
  { keys: ['W'], description: 'Visão Semana' },
  { keys: ['D'], description: 'Visão Dia' },
  { keys: ['A'], description: 'Visão Agenda' },
  { keys: [','], description: 'Voltar período (mês, semana ou dia)' },
  { keys: ['.'], description: 'Avançar período (mês, semana ou dia)' }
];

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

function ShortcutSection({ title, items }: { title: string; items: ShortcutRow[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          color: 'var(--muted)'
        }}
      >
        {title}
      </div>
      <div
        style={{
          borderRadius: 12,
          border: '1px solid var(--border)',
          background: 'var(--bg)',
          overflow: 'hidden'
        }}
      >
        {items.map((item, idx) => (
          <div
            key={`${title}_${item.description}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '8px 12px',
              borderTop: idx > 0 ? '1px solid var(--border)' : undefined,
              fontSize: 13
            }}
          >
            <span style={{ color: 'var(--fg)' }}>{item.description}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
              {item.keys.map((key) => (
                <kbd
                  key={key}
                  className="kbd"
                  style={{
                    minWidth: 24,
                    textAlign: 'center',
                    padding: '2px 6px',
                    fontWeight: 600,
                    color: 'var(--fg)'
                  }}
                >
                  {key}
                </kbd>
              ))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      ariaLabelledBy="shortcuts-modal-title"
      boxClassName="modal-box"
      boxStyle={{ maxWidth: 480 }}
    >
      <div className="modal-header">
        <h2 id="shortcuts-modal-title" className="modal-title">
          <Keyboard size={16} color="var(--primary-text)" aria-hidden="true" />
          <span>Atalhos de teclado</span>
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Fechar modal"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <ShortcutSection title="Globais" items={GLOBAL_SHORTCUTS} />
        <ShortcutSection title="Visão de Calendário" items={CALENDAR_SHORTCUTS} />
        <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', lineHeight: 1.45 }}>
          Atalhos de tecla única são ignorados automaticamente quando você está digitando em um campo de texto ou com um modal aberto.
        </p>
      </div>

      <div className="modal-footer" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
          Fechar
        </button>
      </div>
    </ModalDialog>
  );
}
