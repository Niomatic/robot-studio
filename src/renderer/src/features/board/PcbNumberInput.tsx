import { useEffect, useRef, useState } from 'react';
import { pcbFromDisplay, pcbInputValue, pcbToDisplay, type PcbUnits } from '@core/pcbUnits';

interface Props { value: number | null; units: PcbUnits; dimension?: 1 | 2; onCommit(value: number | null): void; min?: number; max?: number; step?: number; disabled?: boolean; required?: boolean; title?: string; label?: string; placeholder?: string; className?: string }

/** Edit board units, commit canonical mm; an untouched rounded representation never changes geometry. */
export function PcbNumberInput({ value, units, dimension = 1, onCommit, min, max, step, disabled, required, title, label, placeholder, className }: Props) {
  const original = value === null ? '' : pcbInputValue(value, units, dimension);
  const [text, setText] = useState(original), skipBlur = useRef(false);
  useEffect(() => setText(original), [original, units]);
  const commit = () => {
    if (skipBlur.current) { skipBlur.current = false; return; }
    if (text === original) return;
    if (!text.trim() && !required) { if (value !== null) onCommit(null); return; }
    let number = pcbFromDisplay(Number(text), units, dimension);
    if (!text.trim() || !Number.isFinite(number) || min !== undefined && number < min - 1e-9 || max !== undefined && number > max + 1e-9) { setText(original); return; }
    number = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, number));
    if (number !== value) onCommit(number);
  };
  return <input className={className} type="number" step={step === undefined ? 'any' : pcbToDisplay(step, units, dimension)} min={min === undefined ? undefined : pcbToDisplay(min, units, dimension)} max={max === undefined ? undefined : pcbToDisplay(max, units, dimension)} aria-label={label} title={title} required={required} disabled={disabled} value={text} placeholder={placeholder} onChange={(event) => setText(event.target.value)} onBlur={commit} onKeyDown={(event) => {
    event.stopPropagation();
    if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
    else if (event.key === 'Escape') { event.preventDefault(); skipBlur.current = true; setText(original); event.currentTarget.blur(); }
  }} />;
}
