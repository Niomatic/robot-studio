import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { OverviewPosition } from '@core/schematicOverview';
import type { Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import type { SheetView } from '@/ui/useSheetView';
import type { OverviewNode } from './overviewLayout';
import { overviewDragConflict, overviewDragPoint, overviewDragSource, type OverviewDragSource } from './overviewDrag';

interface Session { source: OverviewDragSource; origin: OverviewPosition; start: OverviewPosition; screen: OverviewPosition; moved: boolean; point: OverviewPosition }
interface Claim { id: number; key: string; element: Element; cancelled: boolean }

/** Pointer previews are local; one guarded patch is sent when a completed gesture ends. */
export function useOverviewDrag(project: Project, sheet: SheetView) {
  const [preview, setPreview] = useState<{ key: string; point: OverviewPosition } | null>(null);
  const [active, setActive] = useState(false), [saving, setSaving] = useState(false);
  const session = useRef<Session | null>(null), claim = useRef<Claim | null>(null);
  const frame = useRef<number | null>(null), suppress = useRef<string | null>(null), mounted = useRef(true), busy = useRef(false);
  const stopFrame = () => { if (frame.current !== null) cancelAnimationFrame(frame.current); frame.current = null; };
  const cancel = (reason?: string) => {
    if (!session.current) return;
    stopFrame(); session.current = null;
    if (claim.current) claim.current.cancelled = true;
    setPreview(null); setActive(false);
    if (reason) useApp.getState().toast('info', reason);
  };
  useEffect(() => {
    const conflict = session.current && overviewDragConflict(project, session.current.source);
    if (conflict) cancel(conflict);
  }, [project]);
  useEffect(() => {
    mounted.current = true;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && session.current) { event.preventDefault(); event.stopPropagation(); cancel(); } };
    window.addEventListener('keydown', escape, true);
    return () => { mounted.current = false; stopFrame(); window.removeEventListener('keydown', escape, true); };
  }, []);
  const point = (event: PointerEvent) => { const [x, y] = sheet.toSheet(event.clientX, event.clientY); return { x, y }; };
  const release = () => { const held = claim.current; if (held?.element.hasPointerCapture(held.id)) held.element.releasePointerCapture(held.id); claim.current = null; };
  return {
    preview, active, saving, activeKey: session.current?.source.key ?? null,
    begin(node: OverviewNode, event: PointerEvent<SVGGElement>) {
      if (event.button !== 0 || busy.current || claim.current) return;
      suppress.current = null;
      event.stopPropagation(); event.preventDefault();
      const start = point(event);
      session.current = { source: overviewDragSource(project, node.id), origin: { x: node.x, y: node.y }, start, screen: { x: event.clientX, y: event.clientY }, moved: false, point: { x: node.x, y: node.y } };
      claim.current = { id: event.pointerId, key: node.id, element: event.currentTarget, cancelled: false };
      event.currentTarget.setPointerCapture(event.pointerId);
      setActive(true);
    },
    move(event: PointerEvent) {
      if (!claim.current || claim.current.id !== event.pointerId) return false;
      const drag = session.current;
      if (!drag) return true;
      if (Math.hypot(event.clientX - drag.screen.x, event.clientY - drag.screen.y) > 5) drag.moved = true;
      if (drag.moved) {
        drag.point = overviewDragPoint(drag.origin, drag.start, point(event));
        if (frame.current === null) frame.current = requestAnimationFrame(() => { frame.current = null; const current = session.current; if (current?.moved) setPreview({ key: current.source.key, point: current.point }); });
      }
      return true;
    },
    end(event: PointerEvent) {
      const held = claim.current;
      if (!held || held.id !== event.pointerId) return false;
      const drag = session.current;
      if (held.cancelled || drag?.moved) { suppress.current = held.key; setTimeout(() => { suppress.current = null; }, 0); }
      stopFrame(); session.current = null; setActive(false); release();
      if (!drag?.moved || held.cancelled) { setPreview(null); return true; }
      const conflict = overviewDragConflict(useApp.getState().project, drag.source);
      if (conflict) { setPreview(null); useApp.getState().toast('info', conflict); return true; }
      const at = overviewDragPoint(drag.origin, drag.start, point(event));
      if (at.x === drag.origin.x && at.y === drag.origin.y) { setPreview(null); return true; }
      busy.current = true; setSaving(true); setPreview({ key: drag.source.key, point: at });
      void dispatch({ type: 'overview.layout.set', projectId: drag.source.projectId, positions: { [drag.source.key]: at }, expected: { [drag.source.key]: drag.source.stored } }).finally(() => {
        busy.current = false;
        if (mounted.current) { setSaving(false); setPreview(null); }
      });
      return true;
    },
    abort() {
      const held = claim.current;
      if (held && (session.current || held.cancelled)) suppress.current = held.key;
      cancel(); release();
    },
    allowOpen(key: string, event: MouseEvent) { return event.detail === 0 || suppress.current !== key; },
  };
}
