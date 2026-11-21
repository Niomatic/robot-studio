import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { MAKING_OP, MAKING_OPS, shapingOperations } from '@core/making';
import type { MakingOp, MakingStep, ManufacturingProcess } from '@core/types';
import { StepTargets } from './StepTargets';

const OP_GROUPS: [string, MakingOp[]][] = [
  ['Stock and forming', ['print', 'laser', 'saw', 'bend']],
  ['Machining', ['mill', 'turn']],
  ['Hole making', ['drill', 'ream', 'bore', 'countersink', 'counterbore']],
  ['Threading', ['thread']],
  ['Finishing', ['insert', 'deburr', 'finish', 'other']],
];
const TARGETABLE: MakingOp[] = ['drill', 'ream', 'bore', 'thread', 'countersink', 'counterbore', 'insert', 'mill', 'turn'];

function OperationOptions({ allowed }: { allowed: readonly MakingOp[] }) {
  return OP_GROUPS.map(([title, ops]) => {
    const choices = ops.filter((op) => allowed.includes(op));
    return choices.length > 0 && <optgroup key={title} label={title}>{choices.map((op) => <option key={op} value={op}>{MAKING_OP[op].label}</option>)}</optgroup>;
  });
}

function BendFields({ value, onChange }: { value?: MakingStep['bend']; onChange(bend: MakingStep['bend']): void }) {
  const fields = [ ['angle_deg', 'Bend angle (°)'], ['inside_radius_mm', 'Inside radius (mm)'] ] as const;
  return <div className="cad-making-numbers">{fields.map(([field, label]) => <label className="cad-making-field" key={field}>
    <span>{label}</span>
    <input className="input" type="number" step="any" value={value?.[field] ?? ''} onChange={(event) => onChange({ ...value, [field]: event.target.value === '' ? undefined : Number(event.target.value) })} />
  </label>)}</div>;
}

export function OperationRoute({ process, steps, onChange }: {
  process: ManufacturingProcess;
  steps: MakingStep[];
  onChange(steps: MakingStep[]): void;
}) {
  const firstOperations = shapingOperations(process);
  const update = (index: number, step: MakingStep) => onChange(steps.map((current, i) => i === index ? step : current));
  const move = (from: number, to: number) => {
    const reordered = [...steps];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
    onChange(reordered);
  };
  return <fieldset className="cad-making-route">
    <legend>Manufacturing route</legend>
    <ol>{steps.map((step, index) => {
      const mismatchedFirst = index === 0 && !firstOperations.includes(step.op);
      const allowed = index > 0 ? MAKING_OPS : mismatchedFirst ? [step.op, ...firstOperations] : firstOperations;
      return <li className="cad-making-step" key={index}>
        <div className="cad-making-step-heading">
          <span className="mono">{index + 1}</span>
          <select className="input" aria-label={`Operation ${index + 1}`} value={step.op} onChange={(event) => {
            const op = event.target.value as MakingOp;
            update(index, { ...step, op, bend: op === 'bend' ? step.bend : undefined });
          }}><OperationOptions allowed={allowed} /></select>
          <button className="icon-btn" type="button" title="Move step up" disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={13} /></button>
          <button className="icon-btn" type="button" title="Move step down" disabled={index === steps.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={13} /></button>
          <button className="icon-btn" type="button" title="Remove step" onClick={() => onChange(steps.filter((_, i) => i !== index))}><Trash2 size={13} /></button>
        </div>
        {mismatchedFirst && <p className="cad-making-message">Choose a first operation for this primary process.</p>}
        {step.op === 'bend' && <BendFields value={step.bend} onChange={(bend) => update(index, { ...step, bend })} />}
        <label className="cad-making-field"><span>Step note</span><textarea className="input" rows={2} value={step.note ?? ''} maxLength={300} onChange={(event) => update(index, { ...step, note: event.target.value || undefined })} /></label>
        {(TARGETABLE.includes(step.op) || !!step.on?.length) && <StepTargets targets={step.on ?? []} onChange={(on) => update(index, { ...step, on })} />}
      </li>;
    })}</ol>
    <div className="cad-making-field">
      <select className="input" aria-label="Add operation" value="" disabled={steps.length >= 40} onChange={(event) => {
        if (event.target.value) onChange([...steps, { op: event.target.value as MakingOp }]);
      }}>
        <option value="">{steps.length ? 'Add operation…' : 'Add first operation…'}</option>
        <OperationOptions allowed={steps.length ? MAKING_OPS : firstOperations} />
      </select>
    </div>
  </fieldset>;
}
