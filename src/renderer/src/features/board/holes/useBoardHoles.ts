import { useRef, useState } from 'react';
import { pcbConfiguration, type PcbMountingHole } from '@core/pcbConfiguration';
import { snapPcbPoint } from '@core/pcbRouteAnchor';
import type { Project, Vec2 } from '@core/types';
import { dispatch } from '@/state/store';
import { moveMountingHole } from './drillModel';

/**
 * The board's mounting holes picked and moved where they lie (brief 164): a press picks one, a drag moves it — shown as it
 * goes, stored when it is let go, snapped to 0.5 mm — and its panel sets its place and size. Every change is one
 * `pcb.configure` of the holes, guarded by the holes it was made from, so it is one Undo step and never overwrites another's.
 */
export function useBoardHoles(project: Project, boardId: string) {
  const holes = pcbConfiguration(project.pcb).holes;
  const [selected, setSelected] = useState<string | null>(null), [preview, setPreview] = useState<{ id: string; at: Vec2 } | null>(null);
  // Refs: a move that comes before the next render still counts.
  const grip = useRef<{ id: string; from: Vec2; start: Vec2 } | null>(null), last = useRef<Vec2 | null>(null);
  const store = (next: PcbMountingHole[]) => dispatch({ type: 'pcb.configure', projectId: project.id, boardId, configuration: { holes: next }, expected: { holes } } as never);
  const hole = holes.find((item) => item.id === selected) ?? null;
  return {
    holes, selected: hole, preview,
    select: (id: string | null) => setSelected(id),
    press: (id: string, at: Vec2) => {
      const found = holes.find((item) => item.id === id);
      if (!found) return;
      grip.current = { id, from: at, start: found.at }; last.current = found.at; setSelected(id);
    },
    move: (at: Vec2) => {
      const held = grip.current;
      if (!held) return;
      const to = snapPcbPoint([held.start[0] + at[0] - held.from[0], held.start[1] + at[1] - held.from[1]], .5);
      last.current = to; setPreview({ id: held.id, at: to });
    },
    release: () => {
      const held = grip.current, to = last.current;
      grip.current = null; setPreview(null);
      if (held && to && (to[0] !== held.start[0] || to[1] !== held.start[1])) void store(moveMountingHole(holes, held.id, to));
    },
    place: (id: string, at: Vec2) => void store(moveMountingHole(holes, id, at)),
    resize: (id: string, diameter: number) => void store(holes.map((item) => item.id === id ? { ...item, diameter } : item)),
    remove: (id: string) => { setSelected(null); void store(holes.filter((item) => item.id !== id)); },
    cancel: () => { grip.current = null; setPreview(null); },
  };
}
export type BoardHolesController = ReturnType<typeof useBoardHoles>;
