import { memo, type ReactElement } from 'react';
import { STROKES } from '@core/drawing/svg';
import type { Mark } from '@core/drawing/types';
import type { Vec2 } from '@core/types';

/**
 * A drawing's marks as SVG elements (brief 211), the way the sheet's own SVG writer draws them — line widths and dashes
 * of ISO 128, Helvetica — with y turned down for the screen. One group a thing that is picked as one; each group also
 * has wide, unseen lines to pick it by, so that a thin dimension is not a pixel to hit.
 */

const n = (v: number) => Math.round(v * 1000) / 1000;

function around(c: Vec2, r: number, deg: number): Vec2 {
  return [c[0] + r * Math.cos((deg * Math.PI) / 180), c[1] + r * Math.sin((deg * Math.PI) / 180)];
}

/** The path of a mark with a stroke, in screen coordinates of a sheet `height` mm high. */
export function markPath(m: Exclude<Mark, { kind: 'text' | 'fill' }>, height: number): string {
  const at = (p: Vec2) => `${n(p[0])} ${n(height - p[1])}`;
  if (m.kind === 'line') return `M${at(m.a)}L${at(m.b)}`;
  if (m.kind === 'poly') return `M${m.points.map(at).join('L')}`;
  if (m.to - m.from >= 360) return `M${at(around(m.c, m.r, 0))}A${n(m.r)} ${n(m.r)} 0 1 0 ${at(around(m.c, m.r, 180))}A${n(m.r)} ${n(m.r)} 0 1 0 ${at(around(m.c, m.r, 360))}`;
  return `M${at(around(m.c, m.r, m.from))}A${n(m.r)} ${n(m.r)} 0 ${m.to - m.from > 180 ? 1 : 0} 0 ${at(around(m.c, m.r, m.to))}`;
}

function element(m: Mark, height: number, key: number): ReactElement {
  if (m.kind === 'text') {
    const [x, y] = [n(m.at[0]), n(height - m.at[1])];
    return (
      <text key={key} x={x} y={y} fontSize={n(m.size)} textAnchor={m.anchor ?? 'start'} fontWeight={m.bold ? 700 : undefined} transform={m.turn ? `rotate(${n(-m.turn)} ${x} ${y})` : undefined}>
        {m.text}
      </text>
    );
  }
  if (m.kind === 'fill') return <path key={key} className="dw-fill" d={`M${m.points.map((p) => `${n(p[0])} ${n(height - p[1])}`).join('L')}Z`} />;
  const look = STROKES[m.stroke];
  return <path key={key} className={`dw-${m.stroke}`} d={markPath(m, height)} strokeWidth={look.width} strokeDasharray={look.dash?.join(' ')} />;
}

/** The unseen lines a group is picked by: its strokes, and a box round each of its texts. */
function hitPaths(marks: Mark[], height: number): string {
  const parts: string[] = [];
  for (const m of marks) {
    if (m.kind === 'text') {
      const w = m.text.length * m.size * 0.55;
      const x0 = m.anchor === 'middle' ? m.at[0] - w / 2 : m.anchor === 'end' ? m.at[0] - w : m.at[0];
      if (!m.turn) parts.push(`M${n(x0)} ${n(height - m.at[1] + 0.6)}H${n(x0 + w)}V${n(height - m.at[1] - m.size)}H${n(x0)}Z`);
      else {
        // Turned text: along its baseline, turned with it.
        const t = (m.turn * Math.PI) / 180;
        const [dx, dy] = [Math.cos(t), Math.sin(t)];
        const start = m.anchor === 'middle' ? -w / 2 : m.anchor === 'end' ? -w : 0;
        const a: Vec2 = [m.at[0] + dx * start, m.at[1] + dy * start];
        const b: Vec2 = [a[0] + dx * w, a[1] + dy * w];
        parts.push(`M${n(a[0])} ${n(height - a[1])}L${n(b[0])} ${n(height - b[1])}`);
      }
    } else if (m.kind !== 'fill') parts.push(markPath(m, height));
  }
  return parts.join('');
}

export interface GroupProps {
  owner: string;
  marks: Mark[];
  height: number;
  /** Whether it can be picked: the sheet's frame and title block cannot. */
  pickable: boolean;
  state?: 'selected' | 'hover' | 'dangling';
  /** Drawn moved while it is dragged, sheet mm. */
  shift?: Vec2;
}

export const MarkGroup = memo(function MarkGroup({ owner, marks, height, pickable, state, shift }: GroupProps) {
  return (
    <g data-owner={owner} className={`dw-group ${state ?? ''} ${owner.split(':')[0]}`} transform={shift ? `translate(${n(shift[0])} ${n(-shift[1])})` : undefined}>
      {marks.map((m, i) => element(m, height, i))}
      {pickable && <path className="dw-hit" d={hitPaths(marks, height)} />}
    </g>
  );
});
