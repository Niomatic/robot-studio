import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { WirePoint } from '@core/schematicRouting';
import type { SchematicWire } from '@core/schematicWires';
import { dispatch } from '@/state/store';
import type { NetView } from '@/features/wiring/wiringModel';
import { breakSegment, isHorizontal, moveBend, moveSegment, snapToGrid, wiresOf } from '@/features/wiring/wireEdit';

/** A segment dragged across itself, or a bend dragged anywhere (`points` holds the bend a break put in). */
type Grab = { netId: string; view: NetView; link: number; clientX: number; clientY: number } & ({ segment: number } | { bend: number; points: WirePoint[] });

/**
 * Dragging the selected net's wires: a segment across itself (brief 114), a bend anywhere, and with Shift a segment broken
 * where it is taken, its new bend dragged (brief 166, S2). The sheet previews it on the grid; the net is stored as drawn on release.
 */
export function useWireDrag(scale: number) {
  const [preview, setPreview] = useState<{ netId: string; wires: SchematicWire[] } | null>(null);
  const grab = useRef<Grab | null>(null);
  const start = (e: ReactPointerEvent, value: Grab) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    grab.current = value;
  };
  return {
    preview,
    cancel() { grab.current = null; setPreview(null); },
    begin(e: ReactPointerEvent, view: NetView, link: number, segment: number) {
      start(e, { netId: view.net.id, view, link, segment, clientX: e.clientX, clientY: e.clientY });
    },
    /** A bend taken by itself. */
    beginBend(e: ReactPointerEvent, view: NetView, link: number, bend: number) {
      start(e, { netId: view.net.id, view, link, bend, points: view.links[link].points, clientX: e.clientX, clientY: e.clientY });
    },
    /** A segment broken where it is taken (`at`, sheet units): its new bend is what is dragged. */
    beginBreak(e: ReactPointerEvent, view: NetView, link: number, segment: number, at: WirePoint) {
      const broken = breakSegment(view.links[link].points, segment, at);
      start(e, { netId: view.net.id, view, link, bend: broken.bend, points: broken.points, clientX: e.clientX, clientY: e.clientY });
    },
    /** True while a wire is being dragged. */
    move(e: ReactPointerEvent): boolean {
      const g = grab.current;
      if (!g) return false;
      if ('bend' in g) {
        const at = g.points[g.bend], to = { x: snapToGrid(at.x + (e.clientX - g.clientX) / scale), y: snapToGrid(at.y + (e.clientY - g.clientY) / scale) };
        setPreview(to.x === at.x && to.y === at.y ? null : { netId: g.netId, wires: wiresOf(g.view.links, { index: g.link, points: moveBend(g.points, g.bend, to) }) });
        return true;
      }
      const points = g.view.links[g.link].points;
      const [a, b] = [points[g.segment], points[g.segment + 1]];
      const to = isHorizontal(a, b) ? snapToGrid(a.y + (e.clientY - g.clientY) / scale) : snapToGrid(a.x + (e.clientX - g.clientX) / scale);
      const from = isHorizontal(a, b) ? a.y : a.x;
      setPreview(to === from ? null : { netId: g.netId, wires: wiresOf(g.view.links, { index: g.link, points: moveSegment(points, g.segment, to) }) });
      return true;
    },
    end(): boolean {
      const g = grab.current;
      grab.current = null;
      if (!g) return false;
      if (preview?.netId === g.netId) void dispatch({ type: 'schematic.wires.set', net: g.netId, wires: preview.wires });
      setPreview(null);
      return true;
    },
  };
}
