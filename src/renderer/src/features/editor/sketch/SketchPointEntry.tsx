import { Check, CornerDownLeft } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { PlaneName, Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import { CadToolIcon } from '../CadToolIcon';
import { addSketchPoint, closePointChain, enteredPoint, isPointChain, type PointMode } from '../sketchDraft';

const NAMES = { rect: 'Rectangle', circle: 'Circle', polygon: 'Polyline', spline: 'Spline' };
const MODES: Record<PointMode, string> = { coordinates: 'Coordinates', offset: 'Offset', polar: 'Length & angle', radius: 'Radius' };

function Field({ label, name, unit, value, positive }: { label: string; name: string; unit: string; value?: number; positive?: boolean }) {
  return <label className="cad-dimension"><span>{label}</span><span className="cad-number">
    <input name={name} className="input num" type="number" step="any" min={positive ? 0.00001 : undefined} defaultValue={value} required />
    <span>{unit}</span>
  </span></label>;
}

export function SketchPointEntry({ tool, plane, points, onPointsChange, onProfile }: {
  tool: Sketch['type']; plane: PlaneName; points: Vec2[]; onPointsChange(points: Vec2[]): void; onProfile(value: Sketch): void;
}) {
  const [absolute, setAbsolute] = useState(tool === 'spline');
  const [issue, setIssue] = useState<{ points: Vec2[]; message: string } | null>(null);
  const last = points.at(-1);
  const relative: PointMode = isPointChain(tool) ? 'polar' : 'offset';
  const mode: PointMode = last && tool === 'circle' ? 'radius' : last && !absolute ? relative : 'coordinates';
  const [title, label] = {
    rect: last ? ['Opposite corner', 'Create rectangle'] : ['First corner', 'Place corner'],
    circle: last ? ['Circle radius', 'Create circle'] : ['Circle centre', 'Place centre'],
    polygon: [`Vertex ${points.length + 1}`, 'Add vertex'],
    spline: [`Fit point ${points.length + 1}`, 'Add fit point'],
  }[tool];

  function advance(step: ReturnType<typeof addSketchPoint>) {
    if ('error' in step) { setIssue({ points, message: step.error }); return; }
    setIssue(null);
    if ('points' in step) onPointsChange(step.points);
    else onProfile(step.profile);
  }

  function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const p = enteredPoint(mode, Number(data.get('first')), Number(data.get('second')), last ?? [0, 0]);
    advance(addSketchPoint(tool, points, p));
    requestAnimationFrame(() => { const next = form.querySelector('input'); next?.focus(); next?.select(); });
  }
  return <form className="sk-point-entry" aria-label="Place sketch point" onSubmit={enter}>
    <h3><CadToolIcon name={tool} size={24} />{NAMES[tool]}</h3>
    <fieldset className="cad-coordinates"><legend>{title}</legend>
      {last && tool !== 'circle' && <div className="sk-entry-modes" role="group" aria-label="Point entry method">
        {(['coordinates', relative] as const).map((id) => <button type="button" key={id} aria-pressed={mode === id}
          onClick={() => { setAbsolute(id === 'coordinates'); setIssue(null); }}>{MODES[id]}</button>)}
      </div>}
      <div className="sk-entry-fields" key={mode} onInput={() => setIssue(null)}>
        <Field name="first" label={mode === 'radius' ? 'Radius' : mode === 'polar' ? 'Length' : (mode === 'offset' ? 'Δ' : '') + plane[0]}
          value={mode === 'coordinates' ? last?.[0] ?? 0 : undefined} unit="mm" positive={mode === 'polar' || mode === 'radius'} />
        {mode !== 'radius' && <Field name="second" label={mode === 'polar' ? 'Angle' : (mode === 'offset' ? 'Δ' : '') + plane[1]}
          value={mode === 'coordinates' ? last?.[1] ?? 0 : mode === 'polar' ? 0 : undefined} unit={mode === 'polar' ? '°' : 'mm'} />}
      </div>
      {mode === 'polar' && <small>Angle from +{plane[0]}, counterclockwise</small>}
      <button className="btn sm sk-place-point" type="submit"><CornerDownLeft size={14} />{label}</button>
    </fieldset>
    {issue?.points === points && <p className="sk-point-error" role="alert">{issue.message}</p>}
    {isPointChain(tool) && points.length >= 3 && <button className="btn sm sk-entry-close" type="button" onClick={() => advance(closePointChain(tool, points))}><Check size={14} />Close profile</button>}
  </form>;
}
