import { Layers } from 'lucide-react';
import { layerAt, layerEnd, lineText, segmentAt, startOf, type Toolpath } from '@core/gcode';
import { useClock, type PlayClock } from './clock';

const decoder = new TextDecoder();
const mm = (v: number, d = 2) => `${v.toFixed(d)} mm`;

/** What the machine is doing right now: the layer and its height, the feature, how fast. */
export function Readout({ tp, clock, colors }: { tp: Toolpath; clock: PlayClock; colors: string[] }) {
  useClock(clock);
  if (!tp.count) return null;
  const seg = segmentAt(tp, clock.t);
  const feature = tp.features[tp.feature[seg]];
  const len = Math.hypot(tp.points[3 * seg + 3] - tp.points[3 * seg], tp.points[3 * seg + 4] - tp.points[3 * seg + 1], tp.points[3 * seg + 5] - tp.points[3 * seg + 2]);
  const dt = tp.time[seg] - startOf(tp, seg);
  const speed = dt > 0 ? len / dt : 0;
  const z = tp.points[3 * seg + 5];
  const additive = tp.process === 'additive';
  return (
    <div className="tp-readout" aria-live="off">
      {additive && (
        <span className="tp-chip strong">
          <Layers size={13} />
          Layer {tp.layer[seg] + 1} <i>of {tp.layerZ.length}</i>
        </span>
      )}
      <span className="tp-chip">Z {mm(additive ? tp.layerZ[tp.layer[seg]] : z)}</span>
      <span className="tp-chip">
        <span className="tp-sw" style={{ background: colors[tp.feature[seg]] }} />
        {feature.name}
      </span>
      {tp.process === 'subtractive' && (tp.tools.length > 1 || tp.toolDiameters[tp.tool[seg]]) && (
        <span className="tp-chip">
          T{tp.tool[seg]}
          {tp.toolDiameters[tp.tool[seg]] ? <i>Ø{tp.toolDiameters[tp.tool[seg]]} mm</i> : null}
        </span>
      )}
      {speed > 0 && <span className="tp-chip">{additive ? `${Math.round(speed)} mm/s` : `${Math.round(speed * 60)} mm/min`}</span>}
    </div>
  );
}

/** The lines of the program round the one the machine is on. */
export function CodeStrip({ tp, bytes, clock }: { tp: Toolpath; bytes: Uint8Array; clock: PlayClock }) {
  useClock(clock);
  if (!tp.count) return null;
  const line = tp.line[segmentAt(tp, clock.t)];
  const lines = [];
  for (let n = Math.max(0, line - 3); n <= Math.min(tp.lineStart.length - 2, line + 3); n++) lines.push(n);
  return (
    <div className="tp-code" title="The program, at the line the machine is on">
      {lines.map((n) => (
        <div key={n} className={n === line ? 'on' : ''}>
          <span className="tp-code-n">{n + 1}</span>
          <span className="tp-code-t">{lineText(tp, bytes, n, decoder) || ' '}</span>
        </div>
      ))}
    </div>
  );
}

/** A printer's layers, from the first at the bottom to the last at the top: dragged, the print is shown up to that layer. */
export function LayerSlider({ tp, clock }: { tp: Toolpath; clock: PlayClock }) {
  useClock(clock);
  const layers = tp.layerZ.length;
  const layer = layerAt(tp, clock.t);
  return (
    <div className="tp-layers" title="The print up to a layer (↑ ↓)">
      <span className="tp-layers-end">{layers}</span>
      <input type="range" min={0} max={layers - 1} step={1} value={layer} aria-label="Layer" style={{ ['--done' as string]: `${layers > 1 ? (layer / (layers - 1)) * 100 : 100}%` }} onChange={(e) => clock.set({ t: layerEnd(tp, Number(e.target.value)), playing: false })} />
      <span className="tp-layers-end">1</span>
    </div>
  );
}
