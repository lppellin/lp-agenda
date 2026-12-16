import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { usePresence } from '../../utils/usePresence';

export interface SelectOption {
  value: string;
  label: string;
  dotColor?: string;
}

interface CustomSelectProps {
  id?: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  disabled?: boolean;
  size?: 'md' | 'sm';
  placeholder?: string;
  style?: React.CSSProperties;
  className?: string;
}

export function CustomSelect({
  id,
  value,
  options,
  onChange,
  ariaLabel,
  disabled = false,
  size = 'md',
  placeholder = 'Selecionar…',
  style,
  className = ''
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 959px)').matches : false
  );
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const { mounted, state } = usePresence(open && !isMobile, 150);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 959px)');
    const sync = () => {
      setIsMobile(mq.matches);
      if (mq.matches) setOpen(false);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const selectedIdx = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options.find((o) => o.value === value);

  const openMenu = () => {
    if (disabled) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (rect) {
      const estHeight = Math.min(248, options.length * 34 + 12);
      setOpenUp(rect.bottom + estHeight > window.innerHeight - 16 && rect.top > estHeight);
    }
    setActiveIdx(selectedIdx);
    setOpen(true);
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
        triggerRef.current?.focus();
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
    if (!open || !listRef.current) return;
    const el = listRef.current.children[activeIdx] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIdx]);

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % Math.max(1, options.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + options.length) % Math.max(1, options.length));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIdx(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIdx(Math.max(0, options.length - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const chosen = options[activeIdx];
      if (chosen) {
        onChange(chosen.value);
      }
      setOpen(false);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const triggerContent = (
    <>
      <span className="ui-select-value">
        {selected?.dotColor && (
          <span className="dot" aria-hidden="true" style={{ background: selected.dotColor }} />
        )}
        <span className="ui-select-label">{selected ? selected.label : placeholder}</span>
      </span>
      <ChevronDown
        size={14}
        strokeWidth={1.75}
        absoluteStrokeWidth
        aria-hidden="true"
        className={`ui-select-chevron ${open && !isMobile ? 'open' : ''}`}
      />
    </>
  );

  if (isMobile) {
    const hasSelectedOption = options.some((o) => o.value === value);
    return (
      <div
        ref={wrapRef}
        className={`ui-select-wrap ${size === 'sm' ? 'sm' : ''} ${className}`}
        style={style}
      >
        <div
          aria-hidden="true"
          className={`ui-select-trigger ${size === 'sm' ? 'sm' : ''} ${disabled ? 'disabled' : ''}`}
        >
          {triggerContent}
        </div>
        <select
          id={id}
          className="ui-select-native"
          aria-label={ariaLabel}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {!hasSelectedOption && (
            <option value={value} disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className={`ui-select-wrap ${size === 'sm' ? 'sm' : ''} ${className}`}
      style={style}
    >
      <button
        id={id}
        ref={triggerRef}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-activedescendant={open && options[activeIdx] ? `${listboxId}-opt-${activeIdx}` : undefined}
        className={`ui-select-trigger ${size === 'sm' ? 'sm' : ''} ${open ? 'open' : ''}`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        {triggerContent}
      </button>

      {mounted && (
        <div
          id={listboxId}
          ref={listRef}
          role="listbox"
          aria-label={ariaLabel}
          data-state={state}
          className={`ui-popover ui-select-menu ${openUp ? 'up' : ''}`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isActive = idx === activeIdx;
            return (
              <button
                key={opt.value}
                id={`${listboxId}-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                className={`ui-select-option ${isSelected ? 'selected' : ''} ${isActive ? 'active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <span className="ui-select-option-left">
                  {opt.dotColor && (
                    <span className="dot" aria-hidden="true" style={{ background: opt.dotColor }} />
                  )}
                  <span className="ui-select-label">{opt.label}</span>
                </span>
                {isSelected && (
                  <Check
                    size={14}
                    strokeWidth={2}
                    absoluteStrokeWidth
                    aria-hidden="true"
                    className="ui-select-check"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
