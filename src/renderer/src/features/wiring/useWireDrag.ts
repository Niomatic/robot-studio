import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { SchematicWire } from '@core/schematicWires';
import { dispatch } from '@/state/store';
import type { NetView } from '@/features/wiring/wiringModel';
import { isHorizontal, moveSegment, snapToGrid, wiresOf } from '@/features/wiring/wireEdit';

interface Grab { netId: string; view: NetView; link: number; segment: number; clientX: number; clientY: number }

/** Dragging a segment of the selected net's wires: the sheet previews it on the grid, and the net is stored as drawn on release. */
export function useWireDrag(scale: number) {
  const [preview, setPreview] = useState<{ netId: string; wires: SchematicWire[] } | null>(null);
  const grab = useRef<Grab | null>(null);
  return {
    preview,
    cancel() { grab.current = null; setPreview(null); },
    begin(e: ReactPointerEvent, view: NetView, link: number, segment: number) {
      e.stopPropagation();
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      grab.current = { netId: view.net.id, view, link, segment, clientX: e.clientX, clientY: e.clientY };
    },
    /** True while a wire is being dragged. */
    move(e: ReactPointerEvent): boolean {
      const g = grab.current;
      if (!g) return false;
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
