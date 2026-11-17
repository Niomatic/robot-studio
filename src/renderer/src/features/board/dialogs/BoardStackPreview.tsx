import { useId } from 'react';
import type { BoardConfigurationDraft } from '../boardConfigurationDraft';
import { boardLayerColor, boardLayerName } from '../layerPresentation';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import { copperLayerNames } from '@core/pcbStack';
import { formatPcbLength, formatPcbValue } from '@core/pcbUnits';
import { DiagramLeader } from './DiagramLeader';
import { MASK_SWATCH as mask } from '../maskColors';

const points = (values: number[][]) => values.map((point) => point.join(',')).join(' ');

/** The drawing exaggerates only Z; material depths and X/Y proportions follow the draft. */
export function BoardStackPreview({ draft }: { draft: BoardConfigurationDraft }) {
  const id = useId(), { width, height, stackup, holes } = draft;
  // The stack as drafted, layer by layer (brief 156): each copper layer at its depth, each mask its colour.
  const count = stackup.copper.length, single = count === 1, flip = single && stackup.side === 'bottom';
  const thicknesses = [...stackup.copper.map((layer) => layer.thickness), ...stackup.dielectrics.map((item) => item.thickness)];
  const valid = [width, height, stackup.thickness, ...thicknesses].every((value) => Number.isFinite(value) && value > 0) && count >= 1 && count <= 10;
  if (!valid) return <figure className="pcb-setup-stack-preview unavailable" role="status"><span>Enter valid board and stack dimensions to preview the layers.</span></figure>;
  const scale = Math.min(360 / (.88 * width + .75 * height), 128 / (.25 * width + .42 * height));
  const origin = [70, 40 + width * scale * .25], depth = stackup.thickness * 25;
  const at = (x: number, y: number, z = 0) => [origin[0] + scale * (.88 * x + .75 * y), origin[1] + scale * (-.25 * x + .42 * y) + z * 25];
  const face = (z: number) => [at(0, 0, z), at(width, 0, z), at(width, height, z), at(0, height, z)];
  const band = (from: number, to: number) => { const a = face(from), b = face(to); return [a[0], a[3], a[2], b[2], b[3], b[0]]; };
  const layers: PcbCopperLayer[] = copperLayerNames(count, stackup.side);
  const depths = stackup.copper.map((_, index) => single ? (flip ? stackup.thickness - stackup.copper[0].thickness : 0) : stackup.copper.slice(0, index).reduce((sum, layer) => sum + layer.thickness, 0) + stackup.dielectrics.slice(0, index).reduce((sum, item) => sum + item.thickness, 0));
  // Every copper layer keeps a label of two lines; with eight or ten the figure grows downward and the total goes under them.
  const step = 34, first = stackup.dielectrics[0], totalY = Math.max(280 + depth / 2, 67 + (count - 1) * step + 42);
  const top = face(0), bottom = face(stackup.thickness);
  return <figure className="pcb-setup-stack-preview">
    <svg viewBox={`0 0 720 ${Math.max(335 + depth / 2, 235 + depth, totalY + 36)}`} role="img" aria-labelledby={id} data-layer-count={count} data-width={width} data-height={height} data-thickness={stackup.thickness}>
      <title id={id}>{formatPcbLength(width, draft.units)} × {formatPcbLength(height, draft.units)} board, {count} copper layers, {formatPcbLength(stackup.thickness, draft.units)} total thickness</title>
      <polygon className="pcb-setup-dielectric" points={points(band(0, stackup.thickness))} />
      {layers.map((layer, index) => { const z = depths[index], copper = stackup.copper[index].thickness, color = stackup.copper[index].color ?? boardLayerColor(layer), edge = face(z), labelY = 67 + index * step; return <g key={layer} data-stack-layer={layer} data-depth-mm={z}>
        <polygon fill={color} points={points(band(z, z + copper))} />
        <DiagramLeader from={edge[2] as [number, number]} elbow={[471, labelY]} end={[492, labelY]} label={`L${index + 1} · ${boardLayerName(layer)}`} value={formatPcbLength(copper, draft.units)} color={color} />
      </g>; })}
      {stackup.masks.top && <polygon points={points(top)} fill={mask[stackup.masks.top.color]} className="pcb-setup-mask" />}
      {holes.filter((hole) => hole.at.every(Number.isFinite) && Number.isFinite(hole.diameter) && hole.diameter > 0).map((hole) => <circle key={hole.id} cx={hole.at[0]} cy={hole.at[1]} r={hole.diameter / 2} className="pcb-setup-preview-hole" transform={`matrix(${.88 * scale} ${-.25 * scale} ${.75 * scale} ${.42 * scale} ${origin[0]} ${origin[1]})`}><title>{hole.id} · Ø {hole.diameter} mm</title></circle>)}
      <path className="pcb-setup-dimension-line" d={`M${bottom[3][0]},${bottom[3][1] + 23}l${bottom[2][0] - bottom[3][0]},${bottom[2][1] - bottom[3][1]}M${bottom[0][0] - 20},${bottom[0][1] + 12}l${bottom[3][0] - bottom[0][0]},${bottom[3][1] - bottom[0][1]}`} />
      <DiagramLeader from={bottom[3] as [number, number]} elbow={[190, 280 + depth / 2]} end={[208, 280 + depth / 2]} label="Board outline" value={`${formatPcbValue(width, draft.units)} × ${formatPcbLength(height, draft.units)}`} />
      <DiagramLeader from={at(width * .75, height * .2) as [number, number]} elbow={[246, 23]} end={[205, 23]} side="left" label="Solder mask" value={`${stackup.masks.top ? stackup.masks.top.color : 'none'} / ${stackup.masks.bottom ? stackup.masks.bottom.color : 'none'}`} />
      <DiagramLeader from={at(0, height * .5, (single ? (flip ? 0 : stackup.copper[0].thickness) : stackup.copper[0].thickness) + first.thickness / 2) as [number, number]} elbow={[180, 262 + depth / 2]} end={[155, 262 + depth / 2]} side="left" label={stackup.dielectrics.length > 1 ? `${stackup.dielectrics.length} dielectrics` : `${first.material ?? 'FR4'} ${first.kind ?? 'core'}`} value={formatPcbLength(first.thickness, draft.units)} />
      <DiagramLeader from={bottom[2] as [number, number]} elbow={[461, totalY]} end={[492, totalY]} label="Total thickness" value={formatPcbLength(stackup.thickness, draft.units)} />
    </svg>
    <figcaption>Isometric section · thickness enlarged for clarity.<br />Copper and dielectric values below use actual draft dimensions.</figcaption>
  </figure>;
}
