import { useId } from 'react';
import type { BoardConfigurationDraft } from '../boardConfigurationDraft';
import { boardLayerColor, boardLayerName } from '../layerPresentation';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import { formatPcbLength, formatPcbValue } from '@core/pcbUnits';
import { DiagramLeader } from './DiagramLeader';

const mask = { green: '#31765b', blue: '#315c91', red: '#913f49', black: '#343b44', purple: '#72518b' };
const points = (values: number[][]) => values.map((point) => point.join(',')).join(' ');

/** The drawing exaggerates only Z; material depths and X/Y proportions follow the draft. */
export function BoardStackPreview({ draft }: { draft: BoardConfigurationDraft }) {
  const id = useId(), { width, height, stackup, holes } = draft;
  const count = stackup.copperLayers, copper = stackup.copperThickness;
  const gap = (stackup.thickness - count * copper) / (count - 1);
  const valid = [width, height, stackup.thickness, copper, gap].every((value) => Number.isFinite(value) && value > 0) && [2, 4, 6].includes(count);
  if (!valid) return <figure className="pcb-setup-stack-preview unavailable" role="status"><span>Enter valid board and stack dimensions to preview the layers.</span></figure>;
  const scale = Math.min(360 / (.88 * width + .75 * height), 128 / (.25 * width + .42 * height));
  const origin = [70, 40 + width * scale * .25], depth = stackup.thickness * 25;
  const at = (x: number, y: number, z = 0) => [origin[0] + scale * (.88 * x + .75 * y), origin[1] + scale * (-.25 * x + .42 * y) + z * 25];
  const face = (z: number) => [at(0, 0, z), at(width, 0, z), at(width, height, z), at(0, height, z)];
  const band = (from: number, to: number) => { const a = face(from), b = face(to); return [a[0], a[3], a[2], b[2], b[3], b[0]]; };
  const layers: PcbCopperLayer[] = ['top', ...Array.from({ length: count - 2 }, (_, index) => `inner${index + 1}` as PcbCopperLayer), 'bottom'];
  const top = face(0), bottom = face(stackup.thickness);
  return <figure className="pcb-setup-stack-preview">
    <svg viewBox={`0 0 720 ${Math.max(335 + depth / 2, 235 + depth)}`} role="img" aria-labelledby={id} data-layer-count={count} data-width={width} data-height={height} data-thickness={stackup.thickness}>
      <title id={id}>{formatPcbLength(width, draft.units)} × {formatPcbLength(height, draft.units)} board, {count} copper layers, {formatPcbLength(stackup.thickness, draft.units)} total thickness</title>
      <polygon className="pcb-setup-dielectric" points={points(band(0, stackup.thickness))} />
      {layers.map((layer, index) => { const z = index * (gap + copper), edge = face(z), labelY = 67 + index * 34; return <g key={layer} data-stack-layer={layer} data-depth-mm={z}>
        <polygon fill={boardLayerColor(layer)} points={points(band(z, z + copper))} />
        <DiagramLeader from={edge[2] as [number, number]} elbow={[471, labelY]} end={[492, labelY]} label={`L${index + 1} · ${boardLayerName(layer)}`} value={formatPcbLength(copper, draft.units)} color={boardLayerColor(layer)} />
      </g>; })}
      <polygon points={points(top)} fill={mask[stackup.solderMaskColor]} className="pcb-setup-mask" />
      {holes.filter((hole) => hole.at.every(Number.isFinite) && Number.isFinite(hole.diameter) && hole.diameter > 0).map((hole) => <circle key={hole.id} cx={hole.at[0]} cy={hole.at[1]} r={hole.diameter / 2} className="pcb-setup-preview-hole" transform={`matrix(${.88 * scale} ${-.25 * scale} ${.75 * scale} ${.42 * scale} ${origin[0]} ${origin[1]})`}><title>{hole.id} · Ø {hole.diameter} mm</title></circle>)}
      <path className="pcb-setup-dimension-line" d={`M${bottom[3][0]},${bottom[3][1] + 23}l${bottom[2][0] - bottom[3][0]},${bottom[2][1] - bottom[3][1]}M${bottom[0][0] - 20},${bottom[0][1] + 12}l${bottom[3][0] - bottom[0][0]},${bottom[3][1] - bottom[0][1]}`} />
      <DiagramLeader from={bottom[3] as [number, number]} elbow={[190, 280 + depth / 2]} end={[208, 280 + depth / 2]} label="Board outline" value={`${formatPcbValue(width, draft.units)} × ${formatPcbLength(height, draft.units)}`} />
      <DiagramLeader from={at(width * .75, height * .2) as [number, number]} elbow={[246, 23]} end={[205, 23]} side="left" label="Solder mask" value={stackup.solderMaskColor} />
      <DiagramLeader from={at(0, height * .5, copper + gap / 2) as [number, number]} elbow={[180, 262 + depth / 2]} end={[155, 262 + depth / 2]} side="left" label="Equal FR4 gaps" value={formatPcbLength(gap, draft.units)} />
      <DiagramLeader from={bottom[2] as [number, number]} elbow={[461, 280 + depth / 2]} end={[492, 280 + depth / 2]} label="Total thickness" value={formatPcbLength(stackup.thickness, draft.units)} />
    </svg>
    <figcaption>Isometric section · thickness enlarged for clarity.<br />Copper and dielectric values below use actual draft dimensions.</figcaption>
  </figure>;
}
