import type { EdgeSelector, PlaneName } from '@core/solid';
import type { Vec2, Vec3 } from '@core/types';
import { NumberField } from '@/ui/NumberField';

const AXES = ['X', 'Y', 'Z'] as const;
export const PLANES = ['XY', 'XZ', 'YZ'] as const;

export function Dimension({ label, value, onChange, min, unit = 'mm' }: { label: string; value: number; onChange(value: number): void; min?: number; unit?: string }) {
  return <label className="cad-dimension">
    <span>{label}</span>
    <span className="cad-number"><NumberField value={value} onCommit={onChange} min={min} step={unit === 'mm' ? 0.1 : 1} />{unit && <span>{unit}</span>}</span>
  </label>;
}

export function Coordinates<T extends Vec2 | Vec3>({ label, value, onChange, min, unit }: { label: string; value: T; onChange(value: T): void; min?: number; unit?: string }) {
  return <fieldset className="cad-coordinates">
    <legend>{label}</legend>
    {value.map((n, i) => <Dimension key={i} label={AXES[i]} value={n} min={min} unit={unit} onChange={(v) => onChange(value.map((item, j) => j === i ? v : item) as T)} />)}
  </fieldset>;
}

export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly T[]; onChange(value: T): void }) {
  return <label className="cad-dimension"><span>{label}</span><select className="input" value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map((option) => <option key={option}>{option}</option>)}</select></label>;
}

export function EdgeInputs({ value, onChange }: { value?: EdgeSelector; onChange(value?: EdgeSelector): void }) {
  const edge = value ?? {};
  return <details className="cad-edge-filters"><summary>Edge selection rules</summary><fieldset className="cad-coordinates"><legend>Filters</legend>
    <Choice label="Direction" value={edge.direction ?? 'Any'} options={['Any', ...AXES]} onChange={(direction) => onChange({ ...edge, direction: direction === 'Any' ? undefined : direction })} />
    <Choice label="Plane" value={edge.plane ?? 'Any'} options={['Any', ...PLANES]} onChange={(plane) => onChange({ ...edge, plane: plane === 'Any' ? undefined : plane as PlaneName, at: plane === 'Any' ? undefined : edge.at ?? 0 })} />
    {edge.plane && <Dimension label="Offset" value={edge.at ?? 0} onChange={(at) => onChange({ ...edge, at })} />}
    <label className="cad-check"><input type="checkbox" checked={!!edge.near} onChange={(e) => onChange({ ...edge, near: e.target.checked ? [0, 0, 0] : undefined })} /> Through a point</label>
    {edge.near && <Coordinates label="Point" value={edge.near} onChange={(near) => onChange({ ...edge, near })} />}
  </fieldset></details>;
}
