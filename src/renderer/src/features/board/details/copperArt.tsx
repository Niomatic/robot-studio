import { useId } from 'react';
import type { PcbConfiguration } from '@core/pcbConfiguration';
import { MASK_SWATCH } from '../maskColors';
import type { PcbPad } from '@core/pcb';
import type { PcbCopperLayer, PcbStackup } from '@core/pcbConfiguration';
import { formatPcbLength, type PcbUnits } from '@core/pcbUnits';
import type { PcbTrace, PcbVia, Vec2 } from '@core/types';
import { boardLayerColor, boardLayerName } from '../layerPresentation';
import { boxOf, fitBox, type widthScale } from './boardDetailsModel';
import { PadShape } from './pcbArt';

/** The pictures of copper in the PCB's Details panel (brief 153), in pixels at the panel's size. */

const W = 352;
const at = (fit: ReturnType<typeof fitBox>, [x, y]: Vec2) => [x * fit.s + fit.tx, y * fit.s + fit.ty] as Vec2;

/** A track where it lies among its net: its own segments lit, the rest of the net faint, the pads and vias it meets. */
export function TrackArt({ trace, net, pads, vias, height = 168 }: { trace: PcbTrace; net: PcbTrace[]; pads: PcbPad[]; vias: PcbVia[]; height?: number }) {
  const own = boxOf(trace.points), span = Math.max(own.x1 - own.x0, own.y1 - own.y0), grow = Math.max(2, span * .18);
  const fit = fitBox({ x0: own.x0 - grow, y0: own.y0 - grow, x1: own.x1 + grow, y1: own.y1 + grow }, W, height, 10);
  const line = (item: PcbTrace) => item.points.map((point) => at(fit, point).join(',')).join(' ');
  const stroke = (item: PcbTrace) => Math.max(1.6, item.width * fit.s);
  const ends = [trace.points[0], trace.points[trace.points.length - 1]].map((point) => at(fit, point));
  return <svg className="pcbd-art" viewBox={`0 0 ${W} ${height}`} role="img" aria-label="The track where it lies" data-pcbd-art="track">
    {net.filter((item) => item.id !== trace.id).map((item) => <polyline key={item.id} points={line(item)} fill="none" stroke={boardLayerColor(item.layer)} strokeOpacity={.4} strokeWidth={stroke(item)} strokeLinecap="round" strokeLinejoin="round" />)}
    {pads.map((pad) => <PadShape key={pad.key} pad={pad} fit={fit} wiredColor={false} />)}
    {vias.map((via) => { const [x, y] = at(fit, via.at); return <g key={via.id}><circle cx={x} cy={y} r={Math.max(3, via.diameter / 2 * fit.s)} className="pcbd-via" /><circle cx={x} cy={y} r={Math.max(1.2, via.drill / 2 * fit.s)} className="pcbd-drill" /></g>; })}
    <polyline points={line(trace)} fill="none" stroke={boardLayerColor(trace.layer)} strokeWidth={stroke(trace)} strokeLinecap="round" strokeLinejoin="round" />
    <polyline points={line(trace)} className="pcbd-lit" strokeWidth={stroke(trace) + 4} />
    {ends.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3} className="pcbd-end" />)}
  </svg>;
}

/** A width among its net's limits: the allowed stretch, the preferred width as a tick, this width as a marker. */
export function WidthGauge({ scale, width, min, max, preferred, units, classed }: { scale: ReturnType<typeof widthScale>; width: number; min: number; max: number; preferred: number; units: PcbUnits; classed: boolean }) {
  const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
  return <div className={'pcbd-gauge' + (scale.within ? '' : ' out')} data-pcbd-gauge>
    <div className="track">
      <i className="allowed" style={{ left: pct(scale.min), width: pct(scale.max - scale.min) }} />
      <i className="preferred" style={{ left: pct(scale.preferred) }} title={`Preferred ${formatPcbLength(preferred, units)}`} />
      <b style={{ left: pct(scale.value), height: Math.max(4, Math.min(16, 4 + scale.value * 14)) }} title={`This track ${formatPcbLength(width, units)}`} />
    </div>
    <div className="legend"><span>min {formatPcbLength(min, units)}</span><span>preferred {formatPcbLength(preferred, units)}</span><span>{classed ? 'max ' + formatPcbLength(max, units) : 'no upper limit'}</span></div>
  </div>;
}

/** A via seen from above and cut through the board: its land, its hole, its copper ring and the layers its barrel joins. */
export function ViaArt({ via, layers, thickness, units }: { via: Pick<PcbVia, 'diameter' | 'drill'>; layers: { layer: PcbCopperLayer; z: number }[]; thickness: number; units: PcbUnits }) {
  const id = useId(), H = 168, R = 44, r = R * via.drill / via.diameter, cx = 70, cy = 80;
  const top = 40, depth = 84, left = 160, right = 340, mid = (left + right) / 2, land = 34, hole = land * via.drill / via.diameter, wall = 3;
  const copper = `url(#${id}-cu)`;
  return <svg className="pcbd-art" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Via: ${formatPcbLength(via.diameter, units)} land, ${formatPcbLength(via.drill, units)} drill`} data-pcbd-art="via">
    <defs><linearGradient id={`${id}-cu`} x1="0" x2="1"><stop offset="0" stopColor="#9a6a3c" /><stop offset=".5" stopColor="#e0ac6c" /><stop offset="1" stopColor="#a8773f" /></linearGradient></defs>
    <circle cx={cx} cy={cy} r={R} fill={copper} />
    <circle cx={cx} cy={cy} r={r} className="pcbd-drill" />
    <path className="pcbd-dim" d={`M${cx - R},${cy + R + 9}H${cx + R}M${cx - R},${cy + R + 5}v8M${cx + R},${cy + R + 5}v8M${cx - r},${cy - R - 9}H${cx + r}M${cx - r},${cy - R - 13}v8M${cx + r},${cy - R - 13}v8`} />
    <text className="pcbd-label" x={cx} y={cy + R + 23} textAnchor="middle">Ø {formatPcbLength(via.diameter, units)} land</text>
    <text className="pcbd-label" x={cx} y={cy - R - 17} textAnchor="middle">Ø {formatPcbLength(via.drill, units)} drill</text>
    <rect className="pcbd-core" x={left} y={top} width={right - left} height={depth} rx={2} />
    {layers.map(({ layer, z }) => { const y = top + z / thickness * depth; return <g key={layer}><rect x={left} y={y - 1} width={right - left} height={2} fill={boardLayerColor(layer)} opacity={.55} /><rect x={mid - land} y={y - 2.5} width={land * 2} height={5} rx={1} fill={copper}><title>{boardLayerName(layer)}</title></rect></g>; })}
    <rect x={mid - hole - wall} y={top - 2.5} width={wall} height={depth + 5} fill={copper} />
    <rect x={mid + hole} y={top - 2.5} width={wall} height={depth + 5} fill={copper} />
    <rect className="pcbd-bore" x={mid - hole} y={top - 4} width={hole * 2} height={depth + 8} />
    <text className="pcbd-label" x={mid} y={top - 14} textAnchor="middle">{layers.length} copper layers joined</text>
    <text className="pcbd-label" x={mid} y={top + depth + 22} textAnchor="middle">{formatPcbLength(thickness, units)} board · ring {formatPcbLength((via.diameter - via.drill) / 2, units)}</text>
  </svg>;
}


/** The board's layers from top to bottom: mask, copper and the dielectric between, each as thick as it is (the thin ones made visible). */
export function StackArt({ stackup, layers, units }: { stackup: PcbConfiguration['stackup']; layers: PcbCopperLayer[]; units: PcbUnits }) {
  // The stack as it is, layer by layer, each mask its own colour (brief 156).
  const { stack } = stackup;
  const mask = (side: 'top' | 'bottom') => { const item = stack.masks[side]; return item ? [{ name: `${side === 'top' ? 'Top' : 'Bottom'} solder mask`, thick: item.thickness, color: MASK_SWATCH[item.color] ?? MASK_SWATCH.green, kind: 'mask', label: item.color as string }] : []; };
  const rows: { name: string; thick: number; color: string; kind: string; label?: string }[] = [...mask('top')];
  const copper = stack.copper.map((layer, i) => [{ name: boardLayerName(layers[i]), thick: layer.thickness, color: layer.color ?? boardLayerColor(layers[i]), kind: 'copper' }, ...(stack.dielectrics[i] && (layers.length > 1 || i === 0) ? [{ name: `${stack.dielectrics[i].material} ${stack.dielectrics[i].kind}`, thick: stack.dielectrics[i].thickness, color: 'var(--pcb-substrate)', kind: 'dielectric' }] : [])]);
  rows.push(...(layers.length === 1 && layers[0] === 'bottom' ? [copper[0][1], copper[0][0]] : copper.flat()), ...mask('bottom'));
  return <div className="pcbd-stack" data-pcbd-stack={layers.length}>
    {rows.map((row, i) => <div key={i} className={'row ' + row.kind}>
      <i style={{ background: row.color, height: Math.max(5, Math.min(34, row.thick / stackup.thickness * 150)) }} />
      <span>{row.name}</span><b>{row.label ?? formatPcbLength(row.thick, units)}</b>
    </div>)}
  </div>;
}
