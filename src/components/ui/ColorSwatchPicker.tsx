import { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { COLOR_PALETTE } from '../../../shared/types';
import { usePresence } from '../../utils/usePresence';

export interface ColorDefaultOption {
  label: string;
  color: string;
  /** Value passed to onChange when selecting default (defaults to ''). */
  hex?: string;
}

interface ColorSwatchPickerProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel?: string;
  defaultOption?: ColorDefaultOption;
  size?: 'sm' | 'md';
  ariaLabelPrefix?: string;
}

const LONG_PRESS_MS = 350;

export function ColorSwatchPicker({
  value,
  onChange,
  ariaLabel = 'Cor',
  defaultOption,
  size = 'md',
  ariaLabelPrefix = 'Cor'
}: ColorSwatchPickerProps) {
  const [tooltipId, setTooltipId] = useState<string | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearTimers = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const defaultHexLower = defaultOption?.color.toLowerCase();
  const defaultPaletteName = defaultHexLower
    ? COLOR_PALETTE.find((c) => c.hex.toLowerCase() === defaultHexLower)?.name
    : undefined;
  const defaultTooltipName = defaultOption
    ? defaultPaletteName
      ? `${defaultPaletteName} (${defaultOption.label})`
      : defaultOption.label
    : '';

  const options = [
    ...(defaultOption
      ? [
          {
            id: '__default__',
            hex: defaultOption.hex ?? '',
            name: defaultTooltipName,
            displayColor: defaultOption.color,
            isDefault: true
          }
        ]
      : []),
    ...COLOR_PALETTE.filter((c) => !defaultHexLower || c.hex.toLowerCase() !== defaultHexLower).map((c) => ({
      id: c.id,
      hex: c.hex,
      name: c.name,
      displayColor: c.hex,
      isDefault: false
    }))
  ];

  const iconSize = size === 'sm' ? 12 : 14;

  return (
    <div className="event-swatches-row" role="group" aria-label={ariaLabel}>
      {options.map((opt, idx) => {
        const selected =
          value === opt.hex ||
          (opt.isDefault &&
            Boolean(defaultHexLower) &&
            (!value || value.toLowerCase() === defaultHexLower));
        const showTooltip = tooltipId === opt.id;

        return (
          <div key={opt.id} className="color-swatch-item-wrap">
            {defaultOption && idx === 1 && (
              <span className="color-swatch-divider" aria-hidden="true" />
            )}
            <div className="color-swatch-item">
              {showTooltip && (
                <span className="color-swatch-tooltip" role="tooltip">
                  {opt.name}
                </span>
              )}
              <button
                type="button"
                className={`event-swatch ${size === 'sm' ? 'sm' : ''} ${opt.isDefault ? 'is-default' : ''}`}
                aria-label={`${ariaLabelPrefix}: ${opt.name}`}
                aria-pressed={selected}
                style={{ background: opt.displayColor }}
              onPointerEnter={(e) => {
                if (e.pointerType !== 'touch') {
                  clearTimers();
                  setTooltipId(opt.id);
                }
              }}
              onPointerLeave={(e) => {
                if (e.pointerType !== 'touch') {
                  setTooltipId((curr) => (curr === opt.id ? null : curr));
                }
              }}
              onFocus={() => {
                setTooltipId(opt.id);
              }}
              onBlur={() => {
                setTooltipId((curr) => (curr === opt.id ? null : curr));
              }}
              onPointerDown={(e) => {
                if (e.pointerType !== 'touch') return;
                clearTimers();
                longPressTriggeredRef.current = false;
                longPressTimerRef.current = window.setTimeout(() => {
                  longPressTriggeredRef.current = true;
                  setTooltipId(opt.id);
                }, LONG_PRESS_MS);
              }}
              onPointerUp={(e) => {
                if (e.pointerType !== 'touch') return;
                if (longPressTimerRef.current !== null) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
                if (longPressTriggeredRef.current) {
                  hideTimerRef.current = window.setTimeout(() => {
                    setTooltipId((curr) => (curr === opt.id ? null : curr));
                  }, 1200);
                }
              }}
              onPointerCancel={() => {
                clearTimers();
                longPressTriggeredRef.current = false;
                setTooltipId((curr) => (curr === opt.id ? null : curr));
              }}
              onContextMenu={(e) => {
                e.preventDefault();
              }}
              onClick={() => {
                if (longPressTriggeredRef.current) {
                  longPressTriggeredRef.current = false;
                  return;
                }
                onChange(opt.hex);
              }}
            >
              {selected && <Check size={iconSize} strokeWidth={2.75} aria-hidden="true" />}
            </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface ColorDropdownProps {
  value: string;
  onChange: (hex: string) => void;
  ariaLabel?: string;
  defaultOption?: ColorDefaultOption;
  fallbackColor?: string;
}

export function ColorDropdown({
  value,
  onChange,
  ariaLabel = 'Cor',
  defaultOption,
  fallbackColor
}: ColorDropdownProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { mounted, state } = usePresence(open, 140);

  const defaultHexLower = defaultOption?.color.toLowerCase();
  const isDefaultSelected =
    Boolean(defaultOption) && (!value || value.toLowerCase() === defaultHexLower);

  const activeColor =
    value || defaultOption?.color || fallbackColor || COLOR_PALETTE[0]?.hex || '#2563eb';
  const activeColorName = COLOR_PALETTE.find(
    (c) => c.hex.toLowerCase() === activeColor.toLowerCase()
  )?.name;
  const defaultColorName = defaultHexLower
    ? COLOR_PALETTE.find((c) => c.hex.toLowerCase() === defaultHexLower)?.name
    : undefined;
  const activeName = activeColorName || (!value && defaultOption?.label) || 'Cor';

  const toggleMenu = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = wrapRef.current?.getBoundingClientRect();
    if (rect) {
      setOpenUp(rect.bottom + 140 > window.innerHeight - 16 && rect.top > 140);
    }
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

  return (
    <div ref={wrapRef} className="gc-color-dropdown-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="gc-color-dropdown-trigger"
        aria-label={`${ariaLabel}: ${activeName}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={toggleMenu}
      >
        <span className="gc-color-dropdown-value">
          <span
            className="gc-color-dropdown-preview"
            style={{ background: activeColor }}
            aria-hidden="true"
          />
          <span className="gc-native-select-label">{activeName}</span>
          {defaultOption && isDefaultSelected && (
            <span className="gc-color-default-pill">{defaultOption.label}</span>
          )}
        </span>
        <ChevronsUpDown size={16} className="gc-native-select-chev" aria-hidden="true" />
      </button>

      {mounted && (
        <div
          className={`ui-popover gc-color-dropdown-menu ${openUp ? 'up' : ''}`}
          data-state={state}
          role="dialog"
          aria-label={ariaLabel}
        >
          <ColorSwatchPicker
            value={value}
            onChange={(hex) => {
              onChange(hex);
              setOpen(false);
            }}
            ariaLabel={ariaLabel}
            defaultOption={defaultOption}
          />
          {defaultOption && !isDefaultSelected && (
            <div className="gc-color-dropdown-footer">
              <span className="gc-color-dropdown-footer-label">
                <span
                  className="gc-color-default-pill-dot"
                  style={{ background: defaultOption.color }}
                  aria-hidden="true"
                />
                {defaultOption.label}
                {defaultColorName ? `: ${defaultColorName}` : ''}
              </span>
              <button
                type="button"
                className="gc-color-reset-btn"
                onClick={() => {
                  onChange(defaultOption.hex ?? '');
                  setOpen(false);
                }}
              >
                Restaurar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
