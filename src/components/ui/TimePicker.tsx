import { forwardRef, useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { usePresence } from '../../utils/usePresence';

interface TimePickerProps {
  id?: string;
  value: string; // HH:MM
  onChange: (next: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

export const TimePicker = forwardRef<HTMLButtonElement, TimePickerProps>(function TimePicker(
  {
    id,
    value,
    onChange,
    disabled = false,
    ariaLabel,
    ariaInvalid,
    ariaDescribedBy
  },
  forwardedRef
) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const internalTriggerRef = useRef<HTMLButtonElement>(null);
  const hoursColRef = useRef<HTMLDivElement>(null);
  const minsColRef = useRef<HTMLDivElement>(null);
  const { mounted, state } = usePresence(open, 150);

  const [hh, mm] = /^\d{2}:\d{2}$/.test(value) ? value.split(':') : ['09', '00'];

  const setTriggerRef = (node: HTMLButtonElement | null) => {
    internalTriggerRef.current = node;
    if (typeof forwardedRef === 'function') {
      forwardedRef(node);
    } else if (forwardedRef) {
      forwardedRef.current = node;
    }
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        internalTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      const hEl = hoursColRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
      const mEl = minsColRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
      hEl?.scrollIntoView({ block: 'center' });
      mEl?.scrollIntoView({ block: 'center' });
    });
  }, [open]);

  const toggleOpen = () => {
    if (disabled) return;
    if (!open) {
      const rect = wrapRef.current?.getBoundingClientRect();
      if (rect) {
        const estHeight = 236;
        setOpenUp(rect.bottom + estHeight > window.innerHeight - 16 && rect.top > estHeight);
      }
    }
    setOpen((o) => !o);
  };

  return (
    <div ref={wrapRef} className="ui-picker-wrap">
      <button
        id={id}
        ref={setTriggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`ui-picker-trigger mono ${open ? 'open' : ''} ${ariaInvalid ? 'invalid' : ''}`}
        onClick={toggleOpen}
      >
        <span>{value || '09:00'}</span>
        <Clock
          size={14}
          strokeWidth={1.75}
          absoluteStrokeWidth
          aria-hidden="true"
          className="ui-picker-icon"
        />
      </button>

      {mounted && (
        <div
          role="dialog"
          aria-label="Selecionar horário"
          data-state={state}
          className={`ui-popover ui-time-popover ${openUp ? 'up' : ''}`}
        >
          <div className="ui-time-cols">
            <div className="ui-time-col" ref={hoursColRef} role="group" aria-label="Horas">
              <div className="ui-time-col-head">Hora</div>
              {HOURS.map((h) => {
                const selected = h === hh;
                return (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={selected}
                    className={`ui-time-opt mono ${selected ? 'selected' : ''}`}
                    onClick={() => onChange(`${h}:${mm}`)}
                  >
                    {h}
                  </button>
                );
              })}
            </div>
            <div className="ui-time-divider" aria-hidden="true" />
            <div className="ui-time-col" ref={minsColRef} role="group" aria-label="Minutos">
              <div className="ui-time-col-head">Min</div>
              {MINUTES.map((m) => {
                const selected = m === mm;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={selected}
                    className={`ui-time-opt mono ${selected ? 'selected' : ''}`}
                    onClick={() => {
                      onChange(`${hh}:${m}`);
                      setOpen(false);
                      internalTriggerRef.current?.focus();
                    }}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
