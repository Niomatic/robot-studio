import type { PointerEvent } from 'react';
import type { Vec2 } from '@core/types';
import type { DrillHole } from './drillModel';
import type { BoardHolesController } from './useBoardHoles';

interface Props {
  holes: BoardHolesController; scale: number; toBoard(event: { clientX: number; clientY: number }): Vec2;
  /** Mounting holes can be picked and dragged (Select, nothing else under way). */
  interactive: boolean;
  /** The drill layer is the current one: every hole drawn as the drill map shows it (brief 164). */
  map: DrillHole[] | null;
  pick(id: string): void;
}

/**
 * The board's holes over the drawing (brief 164). While the drill layer is current, every hole as a drill map draws it —
 * plated in one colour, not plated in another, with its size at a readable zoom. Mounting holes are picked and dragged here;
 * a double-click (its size) and a right-click (its menu) reach the board under it.
 */
export function BoardHoles({ holes, scale, toBoard, interactive, map, pick }: Props) {
  const k = scale;
  const grab = (event: PointerEvent<SVGElement>, id: string) => {
    if (event.button !== 0) return;
    event.stopPropagation(); event.preventDefault();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* the pointer is already gone */ }
    pick(id); holes.press(id, toBoard(event));
  };
  const done = (event: PointerEvent<SVGElement>) => { event.stopPropagation(); holes.release(); };
  return <g className="pcb-holes">
    {map && <g className="pcb-drill-map" pointerEvents="none">
      {map.map((hole) => <g key={hole.kind + hole.id} className={hole.plated ? 'plated' : 'npth'}>
        <circle cx={hole.at[0]} cy={hole.at[1]} r={hole.diameter / 2} strokeWidth={1 / k} />
        {k * hole.diameter >= 14 && <text x={hole.at[0]} y={hole.at[1]} fontSize={Math.min(hole.diameter * .32, 11 / k)} textAnchor="middle" dominantBaseline="central">{`Ø${+hole.diameter.toFixed(2)}`}</text>}
      </g>)}
    </g>}
    {holes.holes.map((hole) => {
      const at = holes.preview?.id === hole.id ? holes.preview.at : hole.at, selected = holes.selected?.id === hole.id;
      return <g key={hole.id} data-mounting-hole={hole.id}>
        {(selected || holes.preview?.id === hole.id) && <>
          <circle className="pcb-hole-picked" cx={at[0]} cy={at[1]} r={hole.diameter / 2 + 5 / k} strokeWidth={1.5 / k} strokeDasharray={holes.preview?.id === hole.id ? `${4 / k} ${3 / k}` : undefined} pointerEvents="none" />
          <path className="pcb-hole-picked" d={`M${at[0] - hole.diameter / 2 - 8 / k},${at[1]}h${4 / k}M${at[0] + hole.diameter / 2 + 4 / k},${at[1]}h${4 / k}M${at[0]},${at[1] - hole.diameter / 2 - 8 / k}v${4 / k}M${at[0]},${at[1] + hole.diameter / 2 + 4 / k}v${4 / k}`} strokeWidth={1.5 / k} pointerEvents="none" />
        </>}
        {holes.preview?.id === hole.id && <circle className="pcb-hole-moving" cx={at[0]} cy={at[1]} r={hole.diameter / 2} strokeWidth={1 / k} pointerEvents="none" />}
        {interactive && <circle cx={at[0]} cy={at[1]} r={Math.max(hole.diameter / 2 + .3, 6 / k)} fill="transparent" style={{ cursor: 'move' }} onPointerDown={(event) => grab(event, hole.id)} onPointerMove={(event) => holes.move(toBoard(event))} onPointerUp={done} onPointerCancel={done}>
          <title>{`${hole.id} · mounting hole Ø${+hole.diameter.toFixed(2)} mm — drag to move it, double-click for its size, right-click for its menu`}</title>
        </circle>}
      </g>;
    })}
  </g>;
}
