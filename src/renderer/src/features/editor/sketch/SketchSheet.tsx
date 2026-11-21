import { memo, useId } from 'react';
import { round } from '@core/math';
import type { PlaneName, Sketch } from '@core/solid';
import type { Vec2 } from '@core/types';
import type { SheetPlace } from '@/ui/useSheetView';
import { handlesOf, rectangleEdgePoints, splinePath, type SketchReference } from './sketchGeometry';

export const SketchGrid = memo(function SketchGrid({ view, plane, step, reference }: { view: SheetPlace; plane: PlaneName; step: number; reference?: SketchReference }) {
  const id = useId();
  const size = view.k * step;
  const grid = (name: string, side: number) => <pattern id={id + name} x={view.x % side} y={view.y % side} width={side} height={side} patternUnits="userSpaceOnUse">
    <path className={'sk-grid-' + name} d={`M 0 ${side} V 0 H ${side}`} />
  </pattern>;
  return <g pointerEvents="none">
    <defs>{grid('minor', size)}{grid('major', size * 5)}</defs>
    <rect width="100%" height="100%" fill={`url(#${id}minor)`} />
    <rect width="100%" height="100%" fill={`url(#${id}major)`} />
    <g className={'sk-axis sk-axis-' + plane[0]}><line x1="0" x2="100%" y1={view.y} y2={view.y} /><text x="98%" y={view.y - 6} textAnchor="end">{plane[0]}</text></g>
    <g className={'sk-axis sk-axis-' + plane[1]}><line x1={view.x} x2={view.x} y1="0" y2="100%" /><text x={view.x + 7} y={20}>{plane[1]}</text></g>
    <circle className="sk-origin" cx={view.x} cy={view.y} r={4} />
    {reference && <path className="sk-reference" d={reference.path} transform={`translate(${view.x} ${view.y}) scale(${view.k} ${-view.k})`} vectorEffect="non-scaling-stroke" />}
  </g>;
});

export const SketchProfile = memo(function SketchProfile({ profile, view, editing, interactive, selectedVertex = 0 }: { profile: Sketch; view: SheetPlace; editing: boolean; interactive: boolean; selectedVertex?: number }) {
  const { k, x, y } = view;
  const [cx, cy] = profile.at ?? [0, 0];
  const center: Vec2 = [x + cx * k, y - cy * k];
  const points = handlesOf(profile).map(([u, v]) => [x + u * k, y - v * k] as Vec2);
  const selected = interactive && (profile.type === 'polygon' || profile.type === 'spline') ? Math.min(selectedVertex, points.length - 1) : -1;
  let shape, dimensions;
  if (profile.type === 'rect') {
    const [left, bottom] = points[0], [right, top] = points[2];
    shape = <rect x={left} y={top} width={right - left} height={bottom - top} rx={(profile.radius ?? 0) * k} />;
    dimensions = <>
      <g transform={`translate(${left} ${top - 17})`}><DimensionMark length={right - left} number={profile.width} /></g>
      <g transform={`translate(${right + 17} ${bottom}) rotate(-90)`}><DimensionMark length={bottom - top} number={profile.height} /></g>
    </>;
  } else if (profile.type === 'circle') {
    const r = profile.radius * k;
    shape = <circle cx={center[0]} cy={center[1]} r={r} />;
    dimensions = <g className="sk-measure" transform={`translate(${center.join(' ')})`}>
      <path d={`M ${r * .7071} ${-r * .7071} l 14 -14 h 12`} />
      <text x={r * .7071 + 29} y={-r * .7071 - 10}>Ø {round(2 * profile.radius)}</text>
    </g>;
  } else if (profile.type === 'spline') {
    shape = <path d={splinePath(points, true)} />;
  } else {
    shape = <polygon points={points.map((p) => p.join(',')).join(' ')} />;
  }
  return <>
    <g className={'sk-profile' + (editing ? ' provisional' : '')}>{shape}</g>
    {selected >= 0 && (profile.type === 'spline' ? <path className="sk-selected-edge" fill="none" d={splinePath(points, true, selected)} />
      : <line className="sk-selected-edge" x1={points[selected][0]} y1={points[selected][1]} x2={points[(selected + 1) % points.length][0]} y2={points[(selected + 1) % points.length][1]} />)}
    {dimensions}
    {interactive && profile.type === 'rect' && rectangleEdgePoints(profile).map(([u, v], side) => {
      const hx = x + u * k, hy = y - v * k, horizontal = side % 2 === 1;
      return <g key={side} className="sk-side-handle" data-handle={side + 5} data-horizontal={horizontal}>
        <title>{horizontal ? 'Drag to change width' : 'Drag to change height'}</title>
        <rect x={hx - 8} y={hy - 8} width={16} height={16} fill="transparent" />
        <rect className="sk-side-dot" x={hx - (horizontal ? 2 : 5)} y={hy - (horizontal ? 5 : 2)} width={horizontal ? 4 : 10} height={horizontal ? 10 : 4} rx={1.5} />
      </g>;
    })}
    {interactive && points.map(([hx, hy], i) => <g key={i} className="sk-handle" data-handle={i} data-selected={i === selected || undefined}>
      <circle cx={hx} cy={hy} r={8} fill="transparent" />
      <circle className="sk-handle-dot" cx={hx} cy={hy} r={3.4} />
      {i === selected && <text className="sk-vertex-number" x={hx + 8} y={hy - 8}>{i + 1}</text>}
    </g>)}
  </>;
});

function DimensionMark({ length, number }: { length: number; number: number }) {
  if (length < 16) return null;
  return <g className="sk-measure">
    <path d={`M 0 -4 v 11 M ${length} -4 v 11 M 0 0 H ${length} M 0 0 l 5 -2 M 0 0 l 5 2 M ${length} 0 l -5 -2 M ${length} 0 l -5 2`} />
    <text x={length / 2} y={-4} textAnchor="middle">{round(number)}</text>
  </g>;
}
