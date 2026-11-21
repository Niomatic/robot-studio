import type { Feature, Mode } from '@core/solid';
import { MousePointer2, PencilRuler, SlidersHorizontal } from 'lucide-react';
import { Choice, Coordinates, Dimension, EdgeInputs, PLANES } from './FeatureInputs';
import { HoleEditor } from './HoleEditor';
import { WizardSection } from './wizard/WizardSection';
import { ThreadSpecification } from './wizard/HoleSpecification';

const ORIGIN: [number, number, number] = [0, 0, 0];
const Z_UP: [number, number, number] = [0, 0, 1];
const MIN = 0.001;
const MODES: Record<Mode, string> = { add: 'Add material', cut: 'Remove material', intersect: 'Keep intersection' };

export function FeatureEditor({ feature, first, onEditSketch, onEditWizard, onPickEdge, laser, onChange }: { feature: Feature; first: boolean; onEditSketch?(): void; onEditWizard?(): void; onPickEdge?(): void; laser?: boolean; onChange(feature: Feature): void }) {
  if (onEditWizard && !laser && (feature.op === 'hole' || feature.op === 'externalThread')) return <div className="cad-properties">
    <WizardSection value={feature} />
    <p className="cad-note">{feature.op === 'externalThread' ? `${feature.length} mm thread length` : `${feature.depth === undefined ? 'Through all' : feature.depth + ' mm deep'} · ${1 + (feature.positions?.length ?? 0)} position${feature.positions?.length ? 's' : ''}`}</p>
    <button className="btn" type="button" onClick={onEditWizard}><SlidersHorizontal size={15} />{feature.op === 'externalThread' ? 'Edit external thread' : 'Edit in Hole Wizard'}</button>
  </div>;
  return <div className="cad-properties">
    {!laser && ('mode' in feature || ['box', 'cylinder', 'sphere', 'extrude', 'revolve', 'step', 'body'].includes(feature.op)) && !first && (
      <label className="cad-dimension"><span>Material operation</span><select className="input" value={('mode' in feature && feature.mode) || 'add'}
        onChange={(e) => onChange({ ...feature, mode: e.target.value as Mode } as Feature)}>
        {Object.entries(MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    )}
    {(feature.op === 'chamfer' || feature.op === 'fillet') && onPickEdge && <button type="button" className="btn sm" onClick={onPickEdge}><MousePointer2 size={14} />Pick edge on model</button>}
    <Parameters feature={feature} laser={laser} onChange={onChange} />
    {'sketch' in feature && onEditSketch && <button type="button" className="btn cad-edit-profile" onClick={onEditSketch}><PencilRuler size={16} />Edit sketch</button>}
  </div>;
}

function Parameters({ feature: f, laser, onChange }: { feature: Feature; laser?: boolean; onChange(feature: Feature): void }) {
  switch (f.op) {
    case 'box': return <>
      <Coordinates label="Size" value={f.size} min={MIN} onChange={(size) => onChange({ ...f, size })} />
      <Coordinates label="Center" value={f.center ?? ORIGIN} onChange={(center) => onChange({ ...f, center })} />
    </>;
    case 'cylinder': return <>
      <Dimension label="Radius" value={f.radius} min={MIN} onChange={(radius) => onChange({ ...f, radius })} />
      <Dimension label="Height" value={f.height} min={MIN} onChange={(height) => onChange({ ...f, height })} />
      <Coordinates label="Base" value={f.base ?? ORIGIN} onChange={(base) => onChange({ ...f, base })} />
      <Coordinates label="Axis" value={f.axis ?? Z_UP} unit="" onChange={(axis) => onChange({ ...f, axis })} />
    </>;
    case 'sphere': return <>
      <Dimension label="Radius" value={f.radius} min={MIN} onChange={(radius) => onChange({ ...f, radius })} />
      <Coordinates label="Center" value={f.center ?? ORIGIN} onChange={(center) => onChange({ ...f, center })} />
    </>;
    case 'extrude': return <>
      {laser ? <p className="cad-note">XY · Through sheet</p> : <>
        <Choice label="Plane" value={f.plane ?? 'XY'} options={PLANES} onChange={(plane) => onChange({ ...f, plane })} />
        <Dimension label="Plane offset" value={f.offset ?? 0} onChange={(offset) => onChange({ ...f, offset })} />
        <Dimension label="Distance" value={f.height} onChange={(height) => onChange({ ...f, height })} />
      </>}
    </>;
    case 'revolve': return <>
      <Dimension label="Angle about Z" value={f.angle ?? 360} unit="°" onChange={(angle) => onChange({ ...f, angle })} />
    </>;
    case 'hole': return <HoleEditor value={f} laser={laser} onChange={onChange} />;
    case 'externalThread': return <ThreadSpecification value={f} onChange={onChange} />;
    case 'fillet': return <>
      <Dimension label="Radius" value={f.radius} min={MIN} onChange={(radius) => onChange({ ...f, radius })} />
      <EdgeInputs value={f.edges} onChange={(edges) => onChange({ ...f, edges })} />
    </>;
    case 'chamfer': return <>
      <Dimension label="Distance" value={f.distance} min={MIN} onChange={(distance) => onChange({ ...f, distance })} />
      <EdgeInputs value={f.edges} onChange={(edges) => onChange({ ...f, edges })} />
    </>;
    case 'shell': return <>
      <Dimension label="Wall thickness" value={f.thickness} min={MIN} onChange={(thickness) => onChange({ ...f, thickness })} />
      <Choice label="Open face plane" value={f.open} options={PLANES} onChange={(open) => onChange({ ...f, open })} />
      <Dimension label="Face offset" value={f.at} onChange={(at) => onChange({ ...f, at })} />
    </>;
    case 'translate': return <Coordinates label="Displacement" value={f.by} onChange={(by) => onChange({ ...f, by })} />;
    case 'rotate': return <>
      <Dimension label="Angle" value={f.angle} unit="°" onChange={(angle) => onChange({ ...f, angle })} />
      <Coordinates label="Axis" value={f.axis ?? Z_UP} unit="" onChange={(axis) => onChange({ ...f, axis })} />
      <Coordinates label="Pivot" value={f.about ?? ORIGIN} onChange={(about) => onChange({ ...f, about })} />
    </>;
    case 'step': return <p className="cad-note">Imported solid. Add features to the model to modify its shape.</p>;
    case 'body': return <p className="cad-note">Open this sub-body to edit its feature sequence.</p>;
  }
}
