import { Plus, Trash2 } from 'lucide-react';
import type { FeatureRef } from '@core/types';
import { NumberField } from '@/ui/NumberField';

export function StepTargets({ targets, onChange }: { targets: FeatureRef[]; onChange(targets: FeatureRef[]): void }) {
  const update = (index: number, ref: FeatureRef) => onChange(targets.map((target, i) => i === index ? ref : target));
  return <details className="cad-making-targets">
    <summary>Target holes or shafts{targets.length ? ` · ${targets.length}` : ''}</summary>
    {targets.map((ref, index) => <div className="cad-making-target" key={index}>
      <div className="cad-making-step-heading">
        <select className="input" aria-label={`Target ${index + 1} type`} value={ref.feature} onChange={(event) => update(index, { ...ref, feature: event.target.value as FeatureRef['feature'] })}>
          <option value="hole">Hole</option><option value="shaft">Shaft</option>
        </select>
        <label className="cad-making-diameter"><span>Ø mm</span><NumberField min={0} step={0.1} value={ref.diameter} onCommit={(diameter) => update(index, { ...ref, diameter })} /></label>
        <button className="icon-btn" type="button" title="Remove target" onClick={() => onChange(targets.filter((_, i) => i !== index))}><Trash2 size={13} /></button>
      </div>
      <label className="cad-making-check"><input type="checkbox" checked={!!ref.near} onChange={(event) => update(index, { ...ref, near: event.target.checked ? [0, 0, 0] : undefined })} /> Specify one position</label>
      {ref.near && <div className="cad-making-numbers">{(['X', 'Y', 'Z'] as const).map((axis, i) => <label className="cad-making-field" key={axis}>
        <span>{axis} (mm)</span>
        <NumberField step={0.1} value={ref.near![i]} onCommit={(position) => {
          const near: NonNullable<FeatureRef['near']> = [...ref.near!];
          near[i] = position;
          update(index, { ...ref, near });
        }} />
      </label>)}</div>}
    </div>)}
    <button className="btn sm" type="button" disabled={targets.length >= 50} onClick={() => onChange([...targets, { feature: 'hole', diameter: 0 }])}><Plus size={12} /> Add target</button>
  </details>;
}
