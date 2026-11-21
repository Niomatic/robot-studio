import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

interface NumberFieldProps {
  value: number;
  onCommit(v: number): void;
  step?: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  className?: string;
  title?: string;
}

/** Numeric input that commits on Enter or blur and reverts on Escape. */
export function NumberField({ value, onCommit, step = 1, min, max, disabled, className = '', title }: NumberFieldProps) {
  const [text, setText] = useState(String(value));
  const cancelled = useRef(false);
  useEffect(() => setText(String(value)), [value]);

  const commit = () => {
    if (cancelled.current) { cancelled.current = false; setText(String(value)); return; }
    const n = Number(text);
    if (text.trim() === '' || !Number.isFinite(n)) {
      setText(String(value));
      return;
    }
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    setText(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
    else if (e.key === 'Escape') {
      cancelled.current = true;
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const n = Number(text);
      if (!Number.isFinite(n)) return;
      const d = (e.shiftKey ? step * 10 : step) * (e.key === 'ArrowUp' ? 1 : -1);
      const next = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, Math.round((n + d) * 1000) / 1000));
      setText(String(next));
      if (next !== value) onCommit(next);
    }
    e.stopPropagation();
  };

  return (
    <input
      className={`input num ${className}`}
      value={text}
      disabled={disabled}
      title={title}
      spellCheck={false}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={onKey}
      onFocus={(e) => e.target.select()}
    />
  );
}
