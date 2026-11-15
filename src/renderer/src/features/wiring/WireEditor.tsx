import type { PointerEvent as ReactPointerEvent } from 'react';
import type { WirePoint } from '@core/schematicRouting';
import type { NetView } from '@/features/wiring/wiringModel';

/** Room left at a pin, so a click there still starts a connection rather than a drag. */
const PIN_ROOM = 9;

function shortened(a: WirePoint, b: WirePoint, fromPin: boolean, toPin: boolean): [WirePoint, WirePoint] {
  const length = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  const dx = (b.x - a.x) / (length || 1), dy = (b.y - a.y) / (length || 1);
  const [s, e] = [fromPin ? Math.min(PIN_ROOM, length / 3) : 0, toPin ? Math.min(PIN_ROOM, length / 3) : 0];
  return [{ x: a.x + dx * s, y: a.y + dy * s }, { x: b.x - dx * e, y: b.y - dy * e }];
}

/**
 * The selected net's wires in edit state (brief 114): every segment can be grabbed and dragged across
 * itself; a handle marks its middle and a square each bend, as an EDA editor shows them.
 */
export function WireEditor({ view, onGrab }: { view: NetView; onGrab(e: ReactPointerEvent, link: number, segment: number): void }) {
  return <g className="wire-editor" data-net-id={view.net.id} style={{ color: view.color }}>
    {view.links.map((link, l) => link.points.slice(1).map((b, s) => {
      const a = link.points[s];
      const horizontal = a.y === b.y;
      const [p, q] = shortened(a, b, s === 0, s === link.points.length - 2);
      const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
      return <g key={`${l}:${s}`}>
        <line className={`wire-edit-hit ${horizontal ? 'moves-y' : 'moves-x'}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} onPointerDown={(e) => onGrab(e, l, s)}>
          <title>{`Drag to move this wire of ${view.net.name} ${horizontal ? 'up or down' : 'left or right'}`}</title>
        </line>
        <rect className="wire-edit-handle" x={mx - 3.5} y={my - 3.5} width={7} height={7} pointerEvents="none" />
      </g>;
    }))}
    {view.links.flatMap((link, l) => link.points.slice(1, -1).map((p, i) => <rect key={`v${l}:${i}`} className="wire-edit-vertex" x={p.x - 2.5} y={p.y - 2.5} width={5} height={5} pointerEvents="none" />))}
  </g>;
}
