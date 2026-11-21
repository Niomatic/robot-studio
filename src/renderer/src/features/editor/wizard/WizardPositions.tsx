import { Crosshair, Plus, Trash2 } from 'lucide-react';
import type { Vec3 } from '@core/types';
import { Dimension } from '../FeatureInputs';
import type { WizardPanelProps, WizardPosition } from './types';

const AXES = ['X', 'Y', 'Z'] as const;
const display = (v: number) => Number(v.toFixed(3));

function VectorEntry({ title, value, axis = false, onChange }: { title: string; value: Vec3; axis?: boolean; onChange(value: Vec3): void }) {
  return <fieldset className="wizard-vector"><legend>{title}</legend>
    {value.map((n, i) => <Dimension key={i} label={AXES[i]} unit={axis ? '' : 'mm'} value={n} onChange={(next) => {
      const vector: Vec3 = [...value];
      vector[i] = next;
      onChange(vector);
    }} />)}
  </fieldset>;
}

export function WizardPositions(p: WizardPanelProps) {
  const shaft = p.value.op === 'externalThread';
  const selected = p.positions[p.activePosition];
  const patch = (update: Partial<WizardPosition>) => p.onPositionsChange(p.positions.map((item, i) => i === p.activePosition ? { ...item, ...update } : item));
  function remove(index: number) {
    const next = p.positions.filter((_, i) => i !== index);
    p.onPositionsChange(next);
    p.onSelectPosition(Math.max(0, p.activePosition > index ? p.activePosition - 1 : Math.min(p.activePosition, next.length - 1)));
  }
  return <div className="wizard-positions">
    <div className="wizard-picking">
      {p.picking ? <button className="btn sm" type="button" onClick={p.onCancelPick}><Crosshair size={14} />Stop picking</button>
        : <button className="btn sm" type="button" onClick={() => p.onPick(shaft || !p.positions.length ? 'replace' : 'add')}><Crosshair size={14} />{shaft ? 'Pick shaft on model' : 'Add on model'}</button>}
      {(!shaft || !p.positions.length) && <button className="btn sm" type="button" onClick={() => {
        p.onCancelPick();
        const origin = selected ?? { at: p.value.at, axis: p.value.axis ?? [0, 0, -1] };
        p.onPositionsChange([...p.positions, { at: [...origin.at], axis: [...origin.axis] }]);
        p.onSelectPosition(p.positions.length);
      }}><Plus size={14} />Coordinates</button>}
    </div>
    {p.picking && <p className="cad-note" role="status">{shaft ? 'Click the cylindrical face near the end to thread.' : 'Click a face at the hole centre.'}</p>}
    {!shaft && p.positions.length > 0 && <ol className="wizard-position-list" aria-label="Hole positions">
      {p.positions.map((point, i) => <li key={i}>
        <button type="button" className="wizard-point" aria-pressed={i === p.activePosition} onClick={() => p.onSelectPosition(i)} aria-label={`Select position ${i + 1}`}>
          <span>{i + 1}</span><code>{point.at.map(display).join(' , ')}</code>
        </button>
        <button type="button" className="icon-btn" title={`Remove position ${i + 1}`} aria-label={`Remove position ${i + 1}`} onClick={() => remove(i)}><Trash2 size={13} /></button>
      </li>)}
    </ol>}
    {selected && <>
      <VectorEntry title={shaft ? 'Shaft end centre' : `Centre · Position ${p.activePosition + 1}`} value={selected.at} onChange={(at) => patch({ at })} />
      {!shaft && !p.picking && <button type="button" className="btn sm wizard-repick" onClick={() => p.onPick('replace')}><Crosshair size={13} />Reposition on model</button>}
      <details className="wizard-axis-fields"><summary>Inward direction</summary>
        <VectorEntry title="Axis vector" value={selected.axis} axis onChange={(vector) => patch({ axis: vector })} />
        <button type="button" className="btn sm" onClick={() => patch({ axis: selected.axis.map((n) => -n) as Vec3 })}>Reverse direction</button>
      </details>
    </>}
  </div>;
}
