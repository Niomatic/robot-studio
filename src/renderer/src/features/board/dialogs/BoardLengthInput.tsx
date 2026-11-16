import { useState, type InputHTMLAttributes } from 'react';
import { pcbFromDisplay, pcbInputValue, pcbToDisplay, type PcbUnits } from '@core/pcbUnits';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max' | 'step' | 'type'> {
  value: number; units: PcbUnits; min?: number; max?: number; step?: number; change(mm: number): void;
}

/** Edits enter in board units; merely changing units never writes converted geometry. */
export function BoardLengthInput({ value, units, min, max, step, change, onBlur, ...props }: Props) {
  const [edit, setEdit] = useState<{ raw: string; mm: number; units: PcbUnits } | null>(null);
  const displayed = edit && edit.units === units && Object.is(edit.mm, value) ? edit.raw : pcbInputValue(value, units);
  return <input {...props} type="number" value={displayed} min={min === undefined ? undefined : pcbToDisplay(min, units)} max={max === undefined ? undefined : pcbToDisplay(max, units)} step={step === undefined ? 'any' : pcbToDisplay(step, units)} onBlur={(event) => { setEdit(null); onBlur?.(event); }} onChange={(event) => {
    if (event.target.value === displayed) return;
    const raw = event.target.value, mm = raw === '' ? NaN : pcbFromDisplay(event.target.valueAsNumber, units);
    setEdit({ raw, mm, units }); change(mm);
  }} />;
}
