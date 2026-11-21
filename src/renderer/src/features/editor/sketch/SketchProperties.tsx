import { Circle, Pentagon, Plus, RectangleHorizontal, Spline, Trash2 } from 'lucide-react';
import { MAX_SPLINE_POINTS, splineSegments } from '@core/geometry2d/spline';
import { round } from '@core/math';
import type { PlaneName, Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import { Dimension } from '../FeatureInputs';

const SHAPES = {
  rect: { name: 'Rectangle', Icon: RectangleHorizontal },
  circle: { name: 'Circle', Icon: Circle },
  polygon: { name: 'Closed polyline', Icon: Pentagon },
  spline: { name: 'Closed spline', Icon: Spline },
};

export function SketchProperties({ value, plane, onChange, selectedVertex, onSelectVertex }: { value: Sketch | null; plane: PlaneName; onChange(value: Sketch): void; selectedVertex: number; onSelectVertex(index: number): void }) {
  if (!value) return <p className="sk-props-empty">Profile dimensions appear after you close the outline.</p>;
  const { name, Icon } = SHAPES[value.type];
  const origin = value.at ?? [0, 0];
  const sides = (width: number, height: number) => {
    if (value.type === 'rect') onChange({ ...value, width, height, radius: Math.min(value.radius ?? 0, width / 2, height / 2) });
  };
  const location = <>
    <Dimension label={plane[0]} value={origin[0]} onChange={(u) => onChange({ ...value, at: [u, origin[1]] })} />
    <Dimension label={plane[1]} value={origin[1]} onChange={(v) => onChange({ ...value, at: [origin[0], v] })} />
  </>;
  return <section className="sk-properties" aria-label="Sketch dimensions">
    <h3><Icon size={16} />{name}</h3>
    {value.type === 'rect' && <>
      <Dimension label="Width" value={value.width} min={0.001} onChange={(width) => sides(width, value.height)} />
      <Dimension label="Height" value={value.height} min={0.001} onChange={(height) => sides(value.width, height)} />
      <Dimension label="Corner radius" value={value.radius ?? 0} min={0} onChange={(r) => onChange({ ...value, radius: Math.min(r, value.width / 2, value.height / 2) })} />
    </>}
    {value.type === 'circle' && <Dimension label="Radius" value={value.radius} min={0.001} onChange={(radius) => onChange({ ...value, radius })} />}
    {value.type === 'polygon' || value.type === 'spline' ? <>
      <Vertices value={value} plane={plane} onChange={onChange} selected={selectedVertex} setSelected={onSelectVertex} />
      <details className="sk-profile-origin"><summary>Profile origin</summary>{location}</details>
    </> : <fieldset className="cad-coordinates"><legend>Centre</legend>{location}</fieldset>}
  </section>;
}

function Vertices({ value, plane, onChange, selected, setSelected }: { value: Extract<Sketch, { type: 'polygon' | 'spline' }>; plane: PlaneName; onChange(value: Sketch): void; selected: number; setSelected(index: number): void }) {
  const points = value.points;
  const i = Math.min(selected, points.length - 1);
  const [x, y] = points[i], [u, v] = value.at ?? [0, 0];
  const nextIndex = (i + 1) % points.length;
  const next = points[nextIndex];
  const spline = value.type === 'spline';
  const change = (point: Vec2) => onChange({ ...value, points: points.map((p, j) => i === j ? point : p) });
  return <fieldset className="cad-coordinates"><legend>{spline ? 'Fit points' : 'Vertices'}</legend>
    <label className="cad-dimension"><span>{spline ? 'Fit point' : 'Vertex'}</span><select value={i} className="input" onChange={(e) => setSelected(Number(e.target.value))}>
      {points.map((_, j) => <option key={j} value={j}>{j + 1} of {points.length}</option>)}
    </select></label>
    <Dimension label={plane[0]} value={round(x + u, 5)} onChange={(a) => change([round(a - u, 5), y])} />
    <Dimension label={plane[1]} value={round(y + v, 5)} onChange={(b) => change([x, round(b - v, 5)])} />
    <div className="sk-edge-length"><span>{spline ? 'Chord' : 'Edge'} {i + 1} → {nextIndex + 1}</span><output>{round(Math.hypot(next[0] - x, next[1] - y), 3)} mm</output></div>
    <div className="sk-vertex-actions">
      <button type="button" className="btn sm" disabled={points.length >= (spline ? MAX_SPLINE_POINTS : 4000)} onClick={() => {
        let midpoint: Vec2 = [(x + next[0]) / 2, (y + next[1]) / 2];
        if (spline) {
          const { c1, c2 } = splineSegments(points)[i];
          midpoint = [(x + 3 * c1[0] + 3 * c2[0] + next[0]) / 8, (y + 3 * c1[1] + 3 * c2[1] + next[1]) / 8];
        }
        onChange({ ...value, points: [...points.slice(0, i + 1), midpoint, ...points.slice(i + 1)] });
        setSelected(i + 1);
      }}><Plus size={13} /> {spline ? 'Insert fit point' : 'Split edge'}</button>
      <button type="button" className="btn sm" disabled={points.length <= 3} onClick={() => onChange({ ...value, points: points.filter((_, j) => i !== j) })}><Trash2 size={13} /> Remove</button>
    </div>
  </fieldset>;
}
