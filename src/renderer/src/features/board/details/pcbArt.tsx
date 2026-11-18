import type { PcbPad } from '@core/pcb';
import type { PcbPlacement, PcbTrace, Vec2 } from '@core/types';
import { formatPcbLength, formatPcbValue, type PcbUnits } from '@core/pcbUnits';
import { netColor } from '@/ui/netColor';
import { boardLayerColor } from '../layerPresentation';
import type { PcbSilkMark } from '@core/pcbFootprint';
import { placementTransform, SilkMarks } from '../SilkMarks';
import { boxOf, fitBox } from './boardDetailsModel';

/** The pictures of the PCB's Details panel (brief 153), drawn in pixels at the panel's own size so their writing reads 1 : 1. */

const W = 352;
type Fit = ReturnType<typeof fitBox>;
const at = (fit: Fit, [x, y]: Vec2) => [x * fit.s + fit.tx, y * fit.s + fit.ty] as Vec2;
const points = (fit: Fit, list: Vec2[]) => list.map((point) => at(fit, point).join(',')).join(' ');

/** One pad as it lies on the board, in its net's colour; pad 1 is ringed. */
export function PadShape({ pad, fit, wiredColor = true }: { pad: PcbPad; fit: Fit; wiredColor?: boolean }) {
  const [x, y] = at(fit, [pad.x, pad.y]), w = pad.size[0] * fit.s, h = pad.size[1] * fit.s;
  const fill = wiredColor && pad.net ? netColor(pad.net) : 'var(--pcb-2d-pad)';
  const first = pad.number === '1' ? { stroke: 'var(--accent)', strokeWidth: 1.6 } : {};
  return <g transform={`translate(${x},${y}) rotate(${-pad.rotation})`} data-pad={pad.key}>
    <title>{`Pad ${pad.number} · ${pad.pinId}${pad.net ? ' · ' + pad.net : ' · not wired'}`}</title>
    {pad.shape === 'circle' ? <circle r={w / 2} fill={fill} {...first} /> : <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={pad.shape === 'oval' ? Math.min(w, h) / 2 : (pad.corner ?? 0) * Math.min(w, h)} fill={fill} {...first} />}
    {pad.drill > 0 && <circle r={Math.max(.8, pad.drill / 2 * fit.s)} className="pcbd-drill" />}
  </g>;
}

const padBox = (pads: PcbPad[]): Vec2[] => pads.flatMap((pad) => { const r = Math.max(...pad.size) / 2; return [[pad.x - r, pad.y - r], [pad.x + r, pad.y + r]] as Vec2[]; });

/** A component's footprint as it lies on the board: its body, silkscreen, holes and every pad in the colour of its net. */
export function FootprintArt({ pads, outline, silk, marks = [], placement, holes, height = 188 }: { pads: PcbPad[]; outline: Vec2[]; silk: Vec2[][]; marks?: PcbSilkMark[]; placement?: PcbPlacement; holes: { at: Vec2; diameter: number }[]; height?: number }) {
  const fit = fitBox(boxOf([...outline, ...padBox(pads)]), W, height, 18);
  return <svg className="pcbd-art" viewBox={`0 0 ${W} ${height}`} role="img" aria-label="Footprint as placed on the board" data-pcbd-art="footprint">
    <polygon className="pcbd-body" points={points(fit, outline)} />
    {silk.map((line, i) => <polyline key={i} className="pcbd-silk" points={points(fit, line)} />)}
    {marks.length > 0 && placement && <g transform={`translate(${fit.tx},${fit.ty}) scale(${fit.s}) ${placementTransform(placement)}`}><SilkMarks marks={marks} placement={placement} className="pcbd-marks" /></g>}
    {holes.map((hole, i) => { const [x, y] = at(fit, hole.at); return <circle key={i} cx={x} cy={y} r={hole.diameter / 2 * fit.s} className="pcbd-hole" />; })}
    {pads.map((pad) => <PadShape key={pad.key} pad={pad} fit={fit} />)}
  </svg>;
}

interface Placed { id: string; outline: Vec2[] }
/** The board as a small map: every placed part faint, this one lit, and lines to where its centre is. */
export function PlacementArt({ width, height, parts, part, centre, rotation, side, units }: { width: number; height: number; parts: Placed[]; part: string; centre: Vec2; rotation: number; side: 'top' | 'bottom'; units: PcbUnits }) {
  const H = Math.round(Math.min(210, Math.max(120, W * height / width))), fit = fitBox({ x0: 0, y0: 0, x1: width, y1: height }, W, H, 22);
  const [cx, cy] = at(fit, centre), [x0, y0] = at(fit, [0, 0]), [x1, y1] = at(fit, [width, height]);
  const dial = [x1 - 20, y1 - 20] as Vec2, a = -rotation * Math.PI / 180;
  return <svg className="pcbd-art" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Where the component is on the board" data-pcbd-art="placement">
    <rect className="pcbd-board" x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={3} />
    {parts.map((item) => <polygon key={item.id} className={item.id === part ? 'pcbd-part on' : 'pcbd-part'} points={points(fit, item.outline)} />)}
    <path className="pcbd-guide" d={`M${x0},${cy}H${cx}M${cx},${y0}V${cy}`} />
    <circle cx={cx} cy={cy} r={3.5} className="pcbd-centre" />
    <text className="pcbd-label" x={cx + 5} y={y0 - 6}>x {formatPcbValue(centre[0], units)}</text>
    <text className="pcbd-label" x={x0 + 4} y={cy - 5}>y {formatPcbValue(centre[1], units)}</text>
    <g className="pcbd-dial" transform={`translate(${dial.join(',')})`}><circle r={13} /><path d={`M0,0L${(Math.cos(a) * 11).toFixed(2)},${(Math.sin(a) * 11).toFixed(2)}`} /><text x={-17} y={4} textAnchor="end">{rotation}° · {side === 'top' ? 'Top' : 'Bottom'}</text></g>
  </svg>;
}

/** The whole board: its outline with its size, its mounting holes, its parts and copper faint. */
export function BoardArt({ width, height, parts, traces, holes, units }: { width: number; height: number; parts: Placed[]; traces: PcbTrace[]; holes: { at: Vec2; diameter: number }[]; units: PcbUnits }) {
  const H = Math.round(Math.min(220, Math.max(130, (W - 40) * height / width + 44))), fit = fitBox({ x0: 0, y0: 0, x1: width, y1: height }, W, H, 26);
  const [x0, y0] = at(fit, [0, 0]), [x1, y1] = at(fit, [width, height]);
  return <svg className="pcbd-art" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Board ${width} by ${height} mm`} data-pcbd-art="board">
    <rect className="pcbd-board" x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={3} />
    {traces.map((trace) => <polyline key={trace.id} points={points(fit, trace.points)} fill="none" stroke={boardLayerColor(trace.layer)} strokeOpacity={.55} strokeWidth={Math.max(.8, trace.width * fit.s)} strokeLinecap="round" strokeLinejoin="round" />)}
    {parts.map((item) => <polygon key={item.id} className="pcbd-part" points={points(fit, item.outline)} />)}
    {holes.map((hole, i) => { const [x, y] = at(fit, hole.at); return <circle key={i} cx={x} cy={y} r={Math.max(1.5, hole.diameter / 2 * fit.s)} className="pcbd-hole" />; })}
    <path className="pcbd-dim" d={`M${x0},${y0 - 9}H${x1}M${x0},${y0 - 13}v8M${x1},${y0 - 13}v8M${x0 - 9},${y0}V${y1}M${x0 - 13},${y0}h8M${x0 - 13},${y1}h8`} />
    <text className="pcbd-label" x={(x0 + x1) / 2} y={y0 - 13} textAnchor="middle">{formatPcbLength(width, units)}</text>
    <text className="pcbd-label" x={x0 - 13} y={(y0 + y1) / 2} textAnchor="middle" transform={`rotate(-90 ${x0 - 13} ${(y0 + y1) / 2})`} dy={-3}>{formatPcbLength(height, units)}</text>
  </svg>;
}

