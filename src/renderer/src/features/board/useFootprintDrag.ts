import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { boardLayout } from '@core/boards';
import type { PcbPlacement, Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { boardInteractionConflict, placementBoardIdentity, placementEditConflict, type BoardEditSource } from './boardEditSource';

interface Preview { id: string; x: number; y: number }
/** The other selected components a drag takes along (brief 159), with where each was. */
interface Member { id: string; before: PcbPlacement }
interface Session { id: string; source: BoardEditSource; before: PcbPlacement; others: Member[]; config: string; clientX: number; clientY: number; pointer: number; element: Element; point: Preview; moved: boolean }
const snap = (n: number) => Math.max(-100000, Math.min(100000, Math.round(n * 2) / 2));

/** Local placement preview, with one raw-placement CAS command on a completed drag. */
export function useFootprintDrag(project: Project, scale: number, boardId: string) {
  const full = useApp((s) => s.project);
  const [preview, setPreview] = useState<Preview | null>(null), [others, setOthers] = useState<Member[]>([]), [active, setActive] = useState(false), [saving, setSaving] = useState(false);
  const session = useRef<Session | null>(null), frame = useRef<number | null>(null), busy = useRef(false), mounted = useRef(true);
  const stopFrame = () => { if (frame.current !== null) cancelAnimationFrame(frame.current); frame.current = null; };
  const release = (s: Session) => { if (s.element.hasPointerCapture(s.pointer)) s.element.releasePointerCapture(s.pointer); };
  const cancel = (message?: string) => { const s = session.current; if (!s) return; session.current = null; stopFrame(); setPreview(null); setActive(false); release(s); if (message) useApp.getState().toast('info', message); };
  const conflict = (s: Session, current: Project | null) => placementEditConflict(current, s.source, s.id, s.before) ?? (current && placementBoardIdentity(current, boardId) !== s.config ? 'The board configuration changed. The placement move was cancelled.' : null);
  useEffect(() => { const s = session.current; if (s) { const message = conflict(s, full); if (message) cancel(message); } }, [full]);
  useEffect(() => {
    mounted.current = true;
    const escape = () => cancel();
    window.addEventListener('rs:escape', escape);
    return () => { mounted.current = false; stopFrame(); const s = session.current; session.current = null; if (s) release(s); window.removeEventListener('rs:escape', escape); };
  }, []);
  const live = useMemo(() => {
    const at = preview && project.pcb.placements[preview.id];
    if (!preview || !at) return project;
    // The others move by as much as the one under the pointer.
    const dx = preview.x - at.x, dy = preview.y - at.y, placements = { ...project.pcb.placements, [preview.id]: { ...at, x: preview.x, y: preview.y } };
    for (const member of others) { const there = project.pcb.placements[member.id]; if (there) placements[member.id] = { ...there, x: snap(there.x + dx), y: snap(there.y + dy) }; }
    return { ...project, pcb: { ...project.pcb, placements } };
  }, [project, preview, others]);
  const movePoint = (s: Session, e: ReactPointerEvent) => ({ id: s.id, x: snap(s.before.x + (e.clientX - s.clientX) / scale), y: snap(s.before.y + (e.clientY - s.clientY) / scale) });
  return {
    live, active, saving, cancel,
    /** Starts a drag of `id`, taking along the other components of `group` that are placed and not locked. */
    begin(e: ReactPointerEvent, id: string, group: readonly string[] = []) {
      const current = useApp.getState().project;
      if (!current || current.id !== project.id || busy.current || session.current || e.button !== 0) return;
      const state = useApp.getState(), source = { projectId: project.id, boardId };
      const stale = boardInteractionConflict(current, source, state.boardId, state.pcbView.mode) ?? placementEditConflict(current, source, id, project.pcb.placements[id] ?? null);
      if (stale) return useApp.getState().toast('info', stale);
      const before = boardLayout(current, boardId).placements[id];
      if (!before || before.locked) return;
      const layout = boardLayout(current, boardId), members = group.filter((other) => other !== id && layout.placements[other] && !layout.placements[other].locked).map((other) => ({ id: other, before: { ...layout.placements[other] } }));
      setOthers(members);
      e.preventDefault();
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      session.current = { id, source: { projectId: current.id, boardId }, before: { ...before }, others: members, config: placementBoardIdentity(current, boardId), clientX: e.clientX, clientY: e.clientY, pointer: e.pointerId, element: e.currentTarget, point: { id, x: before.x, y: before.y }, moved: false };
      setActive(true);
    },
    move(e: ReactPointerEvent): boolean {
      const s = session.current;
      if (!s || e.pointerId !== s.pointer) return false;
      if (Math.hypot(e.clientX - s.clientX, e.clientY - s.clientY) > 3) s.moved = true;
      if (s.moved) {
        s.point = movePoint(s, e);
        if (frame.current === null) frame.current = requestAnimationFrame(() => { frame.current = null; if (session.current) setPreview(session.current.point); });
      }
      return true;
    },
    end(e?: ReactPointerEvent): boolean {
      const s = session.current;
      if (!s) return false;
      if (e && e.pointerId !== s.pointer) return false;
      session.current = null; stopFrame(); setActive(false); release(s);
      const at = e && s.moved ? movePoint(s, e) : s.point;
      const state = useApp.getState();
      const message = boardInteractionConflict(state.project, s.source, state.boardId, state.pcbView.mode) ?? conflict(s, state.project);
      if (message || !s.moved || at.x === s.before.x && at.y === s.before.y) { setPreview(null); if (message) useApp.getState().toast('info', message); return true; }
      busy.current = true; setSaving(true); setPreview(at);
      const dx = at.x - s.before.x, dy = at.y - s.before.y;
      // A group is one step: every member moved by the same amount, each guarded by where it was.
      void (s.others.length ? dispatch({ type: 'pcb.place.many', ...s.source, placements: [{ partId: s.id, x: at.x, y: at.y }, ...s.others.map((member) => ({ partId: member.id, x: snap(member.before.x + dx), y: snap(member.before.y + dy) }))], expected: Object.fromEntries([[s.id, s.before], ...s.others.map((member) => [member.id, member.before])]) })
        : dispatch({ type: 'pcb.place', ...s.source, partId: s.id, x: at.x, y: at.y, rotation: s.before.rotation, side: s.before.side, expected: s.before })).finally(() => { busy.current = false; if (mounted.current) { setSaving(false); setPreview(null); } });
      return true;
    },
  };
}
