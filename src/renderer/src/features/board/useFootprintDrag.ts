import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Project } from '@core/types';
import { dispatch } from '@/state/store';

/** Footprints land on a 0.5 mm grid. */
const GRID = 0.5;
const snap = (v: number) => Math.round(v / GRID) * GRID;

interface Dragged {
  id: string;
  x: number;
  y: number;
}

/**
 * Dragging a part across the board. While it is dragged the project is shown with the
 * part at its temporary place (pads, open connections and all); the move is stored on release.
 */
export function useFootprintDrag(project: Project, scale: number) {
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const start = useRef<{ clientX: number; clientY: number; x: number; y: number } | null>(null);

  const live = useMemo(() => {
    const at = dragged && project.pcb.placements[dragged.id];
    return dragged && at ? { ...project, pcb: { ...project.pcb, placements: { ...project.pcb.placements, [dragged.id]: { ...at, x: dragged.x, y: dragged.y } } } } : project;
  }, [project, dragged]);

  return {
    live,
    begin(e: ReactPointerEvent, id: string) {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      const at = project.pcb.placements[id];
      start.current = { clientX: e.clientX, clientY: e.clientY, x: at.x, y: at.y };
      setDragged({ id, x: at.x, y: at.y });
    },
    /** True while a part is being dragged. */
    move(e: ReactPointerEvent): boolean {
      const s = start.current;
      if (!s || !dragged) return false;
      setDragged({ id: dragged.id, x: snap(s.x + (e.clientX - s.clientX) / scale), y: snap(s.y + (e.clientY - s.clientY) / scale) });
      return true;
    },
    end(): boolean {
      const s = start.current;
      start.current = null;
      if (!s || !dragged) return false;
      setDragged(null);
      if (dragged.x !== s.x || dragged.y !== s.y) void dispatch({ type: 'pcb.place', partId: dragged.id, x: dragged.x, y: dragged.y });
      return true;
    },
  };
}
