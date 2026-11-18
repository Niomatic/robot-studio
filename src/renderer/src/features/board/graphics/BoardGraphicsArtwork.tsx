import { memo, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { describePcbGraphic, dimensionGeometry, dimensionLabel, graphicSide, isMaskLayer, movePcbGraphic, pcbGraphicBox, pcbGraphicLayerName, textCorners, textLength, type PcbGraphic, type PcbGraphicLayer } from '@core/pcbGraphics';
import type { PcbUnits } from '@core/pcbUnits';
import type { PcbLayerKey } from '@core/pcbView';
import type { Vec2 } from '@core/types';
import { graphicLayerColor } from './graphicsModel';

const line = (points: Vec2[]) => points.map((point) => point.join(',')).join(' ');
/** Bottom first, so the top side is drawn over it; on each side the mask under the print; the fabrication drawing over all. */
const ORDER: PcbGraphicLayer[] = ['bottom-mask', 'bottom-silk', 'top-mask', 'top-silk', 'drawing'];

/** A dimension as KiCad draws it: extension lines, the dimension line with an arrow at each end, its value over it. */
function dimension(graphic: Extract<PcbGraphic, { kind: 'dimension' }>, color: string, units: PcbUnits, extra: { pointerEvents?: 'none' }): ReactNode {
  const { a, b, extensions, text, angle, length } = dimensionGeometry(graphic), arrow = Math.min(1.27, length / 3);
  const u: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], head = (tip: Vec2, sign: number) => [-.35, .35].map((spread) => [tip, [tip[0] + sign * arrow * u[0] - spread * u[1] * arrow, tip[1] + sign * arrow * u[1] + spread * u[0] * arrow]] as [Vec2, Vec2]);
  const lines = [[a, b] as [Vec2, Vec2], ...extensions, ...head(a, 1), ...head(b, -1)];
  return <g {...extra}>
    {lines.map(([p, q], i) => <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={color} strokeWidth={graphic.width} strokeLinecap="round" />)}
    <text transform={`translate(${text[0]},${text[1]}) rotate(${-angle})`} fontSize={graphic.height / .7} fontFamily="var(--font)" fontWeight={500} textAnchor="middle" dominantBaseline="central" fill={color}>{dimensionLabel(length, units)}</text>
  </g>;
}

/** A graphic as SVG: printed ink on a silkscreen layer, a see-through region with a dashed edge where the mask is open. */
function shape(graphic: PcbGraphic, color: string, extra: { pointerEvents?: 'none' } = {}, units: PcbUnits = 'mm'): ReactNode {
  if (graphic.kind === 'dimension') return dimension(graphic, color, units, extra);
  const mask = isMaskLayer(graphic.layer);
  const paint = (filled: boolean) => ({ fill: filled ? color : 'none', fillOpacity: mask ? .32 : 1, stroke: color, strokeWidth: mask && filled ? .06 : graphic.width, strokeDasharray: mask && filled ? '.35 .25' : undefined, ...extra });
  switch (graphic.kind) {
    case 'line': return <polyline points={line(graphic.points)} {...paint(false)} strokeOpacity={mask ? .6 : 1} strokeLinecap="round" strokeLinejoin="round" />;
    case 'rect': return <rect x={graphic.from[0]} y={graphic.from[1]} width={graphic.to[0] - graphic.from[0]} height={graphic.to[1] - graphic.from[1]} {...paint(graphic.filled)} />;
    case 'circle': return <circle cx={graphic.center[0]} cy={graphic.center[1]} r={graphic.radius} {...paint(graphic.filled)} />;
    case 'polygon': return <polygon points={line(graphic.points)} {...paint(graphic.filled)} strokeLinejoin="round" />;
    case 'text': {
      // KiCad's height is a capital letter's; this font's capitals are some 0.7 of its size. Bottom text reads mirrored, as it is printed;
      // it is drawn as long as KiCad's stroke font writes it, so what lines up on the board lines up here.
      const mirror = graphicSide(graphic.layer) === 'bottom' ? ' scale(-1,1)' : '';
      return <text transform={`translate(${graphic.at[0]},${graphic.at[1]}) rotate(${-graphic.rotation})${mirror}`} fontSize={graphic.height / .7} textLength={textLength(graphic)} lengthAdjust="spacingAndGlyphs" fontFamily="var(--font)" fontWeight={graphic.width / graphic.height > .18 ? 700 : 500} textAnchor={graphic.justify === 'left' ? 'start' : 'middle'} dominantBaseline="central" fill={color} fillOpacity={mask ? .55 : 1} {...extra}>{graphic.text}</text>;
    }
  }
}

/** What a click on a graphic takes: the stroke of a line or an outline, a silkscreen shape's area, a text's box — never the copper inside an opening. */
function hit(graphic: PcbGraphic, k: number): ReactNode {
  const wide = Math.max(graphic.width, 6 / k);
  switch (graphic.kind) {
    case 'text': return <polygon points={line(textCorners(graphic))} fill="transparent" />;
    case 'dimension': { const box = pcbGraphicBox(graphic); return <rect x={box[0]} y={box[1]} width={box[2] - box[0]} height={box[3] - box[1]} fill="transparent" />; }
    case 'line': return <polyline points={line(graphic.points)} fill="none" stroke="transparent" strokeWidth={wide} pointerEvents="stroke" />;
    default: {
      const area = graphic.filled && !isMaskLayer(graphic.layer);
      const props = { fill: area ? 'transparent' : 'none', stroke: 'transparent', strokeWidth: wide, pointerEvents: area ? 'all' as const : 'stroke' as const };
      return graphic.kind === 'rect' ? <rect x={graphic.from[0]} y={graphic.from[1]} width={graphic.to[0] - graphic.from[0]} height={graphic.to[1] - graphic.from[1]} {...props} /> : graphic.kind === 'circle' ? <circle cx={graphic.center[0]} cy={graphic.center[1]} r={graphic.radius} {...props} /> : <polygon points={line(graphic.points)} {...props} />;
    }
  }
}

interface Props {
  graphics: PcbGraphic[]; hidden: PcbGraphicLayer[]; selected: string | null; scale: number; units: PcbUnits;
  /** Select can pick and drag them; while drawing or routing they only show. */
  interactive: boolean;
  /** The graphic being drawn, and a drag under way. */
  preview: PcbGraphic | null; drag: { id: string; delta: Vec2 } | null;
  onPress(event: ReactPointerEvent, id: string): void;
  /** The layer the eye is drawn to (briefs 163, 167): drawn as it is; the others with `fade` (faded, or grey and out of reach). */
  single?: PcbLayerKey | null; fade?: string;
}

/** The board's silkscreen and mask openings over its copper (brief 155); memoized like the sheet under it (brief 154). */
export const BoardGraphicsArtwork = memo(function BoardGraphicsArtwork({ graphics, hidden, selected, scale, units, interactive, preview, drag, onPress, single = null, fade = 'pcb-muted' }: Props) {
  const k = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return <g className="pcb-graphics" data-graphic-count={graphics.length}>
    {ORDER.filter((layer) => !hidden.includes(layer)).map((layer) => <g key={layer} data-graphic-layer={layer} className={single && single !== layer ? fade : undefined} opacity={graphicSide(layer) === 'bottom' && single !== layer ? .72 : 1}>
      {graphics.filter((graphic) => graphic.layer === layer).map((stored) => {
        const graphic = drag?.id === stored.id ? movePcbGraphic(stored, drag.delta) : stored, active = selected === graphic.id;
        return <g key={graphic.id} data-graphic={graphic.id} style={interactive ? { cursor: graphic.locked ? 'pointer' : 'move' } : undefined} pointerEvents={interactive ? undefined : 'none'} onPointerDown={interactive ? (event) => { event.stopPropagation(); onPress(event, graphic.id); } : undefined}>
          <title>{[describePcbGraphic(graphic), pcbGraphicLayerName(graphic.layer), graphic.id, graphic.locked ? 'locked' : ''].filter(Boolean).join(' · ')}</title>
          {shape(graphic, graphicLayerColor(layer), { pointerEvents: 'none' }, units)}
          {interactive && hit(graphic, k)}
          {active && ((box) => <rect className="pcb-graphic-selected" x={box[0] - 2 / k} y={box[1] - 2 / k} width={box[2] - box[0] + 4 / k} height={box[3] - box[1] + 4 / k} fill="none" stroke="var(--accent)" strokeWidth={1.4 / k} strokeDasharray={`${4 / k} ${3 / k}`} pointerEvents="none" />)(pcbGraphicBox(graphic))}
        </g>;
      })}
    </g>)}
    {preview && <g className="pcb-graphic-preview" opacity={.85} pointerEvents="none">{shape(preview, graphicLayerColor(preview.layer), {}, units)}</g>}
  </g>;
});
