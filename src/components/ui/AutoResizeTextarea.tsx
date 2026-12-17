import {
  forwardRef,
  useCallback,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type TextareaHTMLAttributes
} from 'react';

interface AutoResizeTextareaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'rows'> {
  value: string;
  onValueChange: (value: string) => void;
  onSubmitShortcut?: () => void;
  /** Preserve line breaks instead of collapsing them to spaces (e.g. checklist item text). Default false. */
  allowNewlines?: boolean;
}

export const AutoResizeTextarea = forwardRef<HTMLTextAreaElement, AutoResizeTextareaProps>(
  function AutoResizeTextarea({ value, onValueChange, onSubmitShortcut, onKeyDown, allowNewlines, ...rest }, ref) {
    const innerRef = useRef<HTMLTextAreaElement | null>(null);

    const setRef = useCallback(
      (node: HTMLTextAreaElement | null) => {
        innerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref]
    );

    const resize = useCallback(() => {
      const el = innerRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    }, []);

    useLayoutEffect(() => {
      resize();
    }, [value, resize]);

    useLayoutEffect(() => {
      const el = innerRef.current;
      if (!el) return;
      const observer = new ResizeObserver(resize);
      observer.observe(el.parentElement ?? el);
      window.addEventListener('resize', resize);
      return () => {
        observer.disconnect();
        window.removeEventListener('resize', resize);
      };
    }, [resize]);

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onSubmitShortcut?.();
        return;
      }
      onKeyDown?.(e);
    };

    return (
      <textarea
        ref={setRef}
        rows={1}
        value={value}
        onChange={(e) => {
          const next = allowNewlines ? e.target.value : e.target.value.replace(/[\r\n]+/g, ' ');
          onValueChange(next);
        }}
        onKeyDown={handleKeyDown}
        {...rest}
      />
    );
  }
);
