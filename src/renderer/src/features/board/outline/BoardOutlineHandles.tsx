import type { PointerEvent } from 'react';
import { cutoutRing, roundedRing } from '@core/pcbOutline';
import type { Vec2 } from '@core/types';
import { cutoutCentre, sideMiddles } from './outlineModel';
import type { BoardOutlineController } from './useBoardOutline';

interface Props { outline: BoardOutlineController; scale: number; toBoard(event: { clientX: number; clientY: number }): Vec2; menu(corner: number, x: number, y: number): void }

const path = (points: Vec2[], closed = true) => points.length ? 'M' + points.map((point) => point.join(',')).join('L') + (closed ? 'Z' : '') : '';

/**
 * The outline on the board while its layer is the one edited (brief 161): the cut as it will be routed, the corners it is
 * drawn through as squares to drag, a + in the middle of each side to pull a new corner out of, each cutout with a
 * diamond to move it by. A press is taken here and never reaches the board under it; the wheel pressed still pans.
 */
export function BoardOutlineHandles({ outline, scale, toBoard, menu }: Props) {
  const { draft, drawing, hover } = outline, k = scale, size = 9 / k;
  // A corner's radius is written outside it, away from the middle of the outline, clear of what lies on the board.
  const middle = draft.points.reduce((sum, [x, y]) => [sum[0] + x / draft.points.length, sum[1] + y / draft.points.length], [0, 0]);
  const outward = ([x, y]: Vec2): Vec2 => { const dx = x - middle[0], dy = y - middle[1], d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; };
  const grab = (event: PointerEvent<SVGElement>, what: Parameters<BoardOutlineController['press']>[0]) => {
    if (event.button !== 0) return;
    event.stopPropagation(); event.preventDefault();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* the pointer is already gone */ }
    outline.press(what, toBoard(event));
  };
  const follow = (event: PointerEvent<SVGElement>) => outline.move(toBoard(event));
  const done = (event: PointerEvent<SVGElement>) => { event.stopPropagation(); outline.release(); };
  const handlers = { onPointerMove: follow, onPointerUp: done, onPointerCancel: done };
  return <g className="pcb-outline-edit">
    <path className="pcb-outline-cut" d={path(roundedRing(draft.points, draft.radii)) + draft.cutouts.map((cutout) => path(cutoutRing(cutout))).join('')} strokeWidth={2 / k} fill="none" pointerEvents="none" />
    {draft.radii.some((radius) => radius > 0) && <path className="pcb-outline-frame" d={path(draft.points)} strokeWidth={1 / k} strokeDasharray={`${4 / k} ${3 / k}`} fill="none" pointerEvents="none" />}
    {!drawing && sideMiddles(draft.points).map(([x, y], i) => <g key={'side' + i} className="pcb-outline-side" transform={`translate(${x},${y})`} onPointerDown={(event) => grab(event, { kind: 'side', index: i })} {...handlers}>
      <title>Drag to add a corner here</title>
      <circle r={5 / k} strokeWidth={1 / k} /><path d={`M${-2.5 / k},0H${2.5 / k}M0,${-2.5 / k}V${2.5 / k}`} strokeWidth={1.2 / k} />
    </g>)}
    {!drawing && draft.points.map(([x, y], i) => <g key={'corner' + i}>
      <rect className={'pcb-outline-corner' + (outline.corner === i ? ' on' : '')} x={x - size / 2} y={y - size / 2} width={size} height={size} strokeWidth={1.2 / k} onPointerDown={(event) => grab(event, { kind: 'corner', index: i })} onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); outline.selectCorner(i); menu(i, event.clientX, event.clientY); }} {...handlers}>
        <title>{`Corner ${i + 1}${draft.radii[i] ? ` · R${+draft.radii[i].toFixed(2)} mm` : ''} — drag to move it, right-click to round it or take it away`}</title>
      </rect>
      {draft.radii[i] > 0 && (() => { const [ox, oy] = outward([x, y]); return <text className="pcb-outline-radius" x={x + ox * 16 / k} y={y + oy * 16 / k} dominantBaseline="middle" textAnchor={ox > .3 ? 'start' : ox < -.3 ? 'end' : 'middle'} fontSize={11 / k} pointerEvents="none">{`R${+draft.radii[i].toFixed(2)}`}</text>; })()}
    </g>)}
    {!drawing && draft.cutouts.map((cutout, i) => { const [x, y] = cutoutCentre(cutout); return <path key={'cut' + i} className={'pcb-outline-cutout' + (outline.cutout === i ? ' on' : '')} d={`M${x},${y - 6 / k}L${x + 6 / k},${y}L${x},${y + 6 / k}L${x - 6 / k},${y}Z`} strokeWidth={1.2 / k} onPointerDown={(event) => grab(event, { kind: 'cutout', index: i })} {...handlers}><title>{`Cutout ${i + 1} — drag to move it`}</title></path>; })}
    {drawing && <>
      {/* While drawing, a press anywhere places a corner; the wheel pressed and the right button still pan. */}
      <rect x={-1e5} y={-1e5} width={2e5} height={2e5} fill="transparent" style={{ cursor: 'crosshair' }} onPointerDown={(event) => { if (event.button === 0) { event.stopPropagation(); event.preventDefault(); } }} onPointerMove={(event) => outline.hoverAt(toBoard(event))} onPointerUp={(event) => { if (event.button !== 0) return; event.stopPropagation(); outline.click(toBoard(event)); }} onDoubleClick={(event) => { event.stopPropagation(); outline.finish(); }} />
      <path className="pcb-outline-cut drawing" d={path([...drawing.points, ...(hover ? [hover] : [])], false)} strokeWidth={2 / k} fill="none" pointerEvents="none" />
      {drawing.points.map(([x, y], i) => <rect key={i} className={'pcb-outline-corner' + (i === 0 ? ' on' : '')} x={x - size / 2} y={y - size / 2} width={size} height={size} strokeWidth={1.2 / k} pointerEvents="none" />)}
    </>}
  </g>;
}
