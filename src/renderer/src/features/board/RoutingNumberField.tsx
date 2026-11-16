import type { PcbUnits } from '@core/pcbUnits';
import { PcbNumberInput } from './PcbNumberInput';

/** Commit complete numbers on blur so a minus sign or empty edit cannot corrupt preferences. */
export function RoutingNumberField({ label, value, change, disabled, min, max, placeholder, units = 'mm' }: { label: string; value: number | null; change(value: number | null): void; disabled?: boolean; min?: number; max?: number; placeholder?: string; units?: PcbUnits }) {
  return <label className="pcb-routing-field"><span>{label}</span><PcbNumberInput label={label} value={value} units={units} min={min} max={max} disabled={disabled} placeholder={placeholder} onCommit={change} /></label>;
}
