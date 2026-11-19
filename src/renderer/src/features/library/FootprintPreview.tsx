import { isSmdPad, resolvedFootprint } from '@core/pcbFootprint';
import { SilkMarks } from '@/features/board/SilkMarks';
import type { ModuleDef } from '@core/types';
import '@/features/library/library.css';

/** A part's footprint as the board will carry it, to scale: lands, drills, silkscreen and courtyard, seen from the component side. */
export function FootprintPreview({ def }: { def: ModuleDef }) {
  const footprint = resolvedFootprint(def);
  const points = [...footprint.courtyard, ...footprint.pads.flatMap((pad): [number, number][] => [[pad.at[0] - pad.size[0] / 2, pad.at[1] - pad.size[1] / 2], [pad.at[0] + pad.size[0] / 2, pad.at[1] + pad.size[1] / 2]])];
  const x0 = Math.min(...points.map((p) => p[0])), x1 = Math.max(...points.map((p) => p[0])), y0 = Math.min(...points.map((p) => p[1])), y1 = Math.max(...points.map((p) => p[1]));
  const margin = Math.max(x1 - x0, y1 - y0) * 0.08 + 0.2;
  // The footprint's frame is +Y up; the drawing's is +Y down.
  const line = (outline: readonly (readonly number[])[]) => outline.map(([x, y]) => `${x},${-y}`).join(' ');
  const smd = footprint.pads.every(isSmdPad);
  return (
    <svg className="footprint-preview" viewBox={`${x0 - margin} ${-y1 - margin} ${x1 - x0 + 2 * margin} ${y1 - y0 + 2 * margin}`} role="img" aria-label={`Footprint ${footprint.name ?? ''}: ${footprint.pads.length} ${smd ? 'surface-mount lands' : 'drilled pads'}`}>
      <rect className="footprint-preview-board" x={x0 - margin} y={-y1 - margin} width={x1 - x0 + 2 * margin} height={y1 - y0 + 2 * margin} />
      <polygon className="footprint-preview-courtyard" points={line(footprint.courtyard)} />
      {(footprint.silk ?? []).map((outline, i) => <polyline key={i} className="footprint-preview-silk" points={line(outline)} />)}
      {!!footprint.silkMarks?.length && <g transform="scale(1,-1)"><SilkMarks marks={footprint.silkMarks} className="footprint-preview-marks" /></g>}
      {footprint.pads.map((pad) => <g key={pad.number} transform={`translate(${pad.at[0]},${-pad.at[1]})`}>
        {pad.shape === 'circle'
          ? <circle className="footprint-preview-pad" r={pad.size[0] / 2} />
          : <rect className="footprint-preview-pad" x={-pad.size[0] / 2} y={-pad.size[1] / 2} width={pad.size[0]} height={pad.size[1]} rx={pad.shape === 'oval' ? Math.min(...pad.size) / 2 : (pad.corner ?? 0) * Math.min(...pad.size)} />}
        {pad.drill > 0 && <circle className="footprint-preview-drill" r={pad.drill / 2} />}
      </g>)}
    </svg>
  );
}
