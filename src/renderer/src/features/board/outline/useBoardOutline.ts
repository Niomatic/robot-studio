import { useEffect, useRef, useState } from 'react';
import { fitPcbOutline, normalizePcbOutline, type PcbCutout } from '@core/pcbOutline';
import { snapPcbPoint } from '@core/pcbRouteAnchor';
import type { Project, Vec2 } from '@core/types';
import { dispatch } from '@/state/store';
import { insertCorner, moveCorner, moveCutout, outlineDraft, outlineOf, removeCorner, roundCorner, type OutlineDraft } from './outlineModel';

/** What a press on the outline holds while it is dragged. */
type Grip = { kind: 'corner'; index: number } | { kind: 'cutout'; index: number };

/**
 * The board's outline edited where it lies (brief 161): a corner dragged, a corner pulled out of the middle of a side, a
 * cutout moved, a corner rounded, a new outline or cutout drawn by its corners. A drag is shown as it goes and stored when
 * it is let go; every change is one `pcb.outline.set` — one Undo step, guarded by the outline it was made from.
 * `shifted` is told how far the board's origin moved, so the view can keep the board where it was on screen.
 */
export function useBoardOutline(project: Project, boardId: string, shifted: (shift: Vec2) => void) {
  const pcb = project.pcb;
  const [draft, setDraft] = useState<OutlineDraft | null>(null);
  // What is held, and where it is now, as the pointer reports it: refs, so a move that comes before the next render counts.
  const grip = useRef<(Grip & { from: Vec2; start: OutlineDraft }) | null>(null), held = useRef<OutlineDraft | null>(null);
  const show = (next: OutlineDraft | null) => { held.current = next; setDraft(next); };
  const [corner, setCorner] = useState<number | null>(null), [cutout, setCutout] = useState<number | null>(null);
  const [drawing, setDrawing] = useState<{ target: 'outline' | 'cutout'; points: Vec2[] } | null>(null), [hover, setHover] = useState<Vec2 | null>(null);
  const [saving, setSaving] = useState(false), [error, setError] = useState(''), busy = useRef(false);
  const current = draft ?? outlineDraft(pcb);
  // What was selected may be gone after an edit from elsewhere.
  useEffect(() => { if (corner !== null && corner >= current.points.length) setCorner(null); if (cutout !== null && cutout >= current.cutouts.length) setCutout(null); });

  const store = async (next: OutlineDraft): Promise<boolean> => {
    if (busy.current) return false;
    const outline = outlineOf(next, pcb.width, pcb.height);
    try { if (outline?.points) fitPcbOutline(outline); else if (outline) normalizePcbOutline(outline, pcb.width, pcb.height); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); show(null); return false; }
    busy.current = true; setSaving(true);
    try {
      const done = await dispatch<{ shift?: Vec2 }>({ type: 'pcb.outline.set', projectId: project.id, boardId, outline, expected: pcb.outline ?? null } as never);
      if (!done) return false;
      setError('');
      if (done.shift && (done.shift[0] || done.shift[1])) shifted(done.shift);
      return true;
    } finally { busy.current = false; setSaving(false); show(null); }
  };
  const snap = (at: Vec2) => snapPcbPoint(at, .5);

  return {
    draft: current, editing: !!draft, corner, cutout, drawing, hover, saving, error,
    selectCorner: (index: number | null) => { setCorner(index); setCutout(null); },
    selectCutout: (index: number | null) => { setCutout(index); setCorner(null); },
    /** A corner, or the middle of a side (a new corner after `side`), or a cutout pressed: dragged from here. */
    press: (what: Grip | { kind: 'side'; index: number }, at: Vec2) => {
      if (saving || drawing) return;
      setError('');
      const point = snap(at), start = outlineDraft(pcb);
      if (what.kind === 'side') { const made = insertCorner(start, what.index, point); grip.current = { kind: 'corner', index: what.index + 1, from: point, start: made }; show(made); setCorner(what.index + 1); setCutout(null); return; }
      grip.current = { ...what, from: point, start }; show(start);
      if (what.kind === 'corner') { setCorner(what.index); setCutout(null); } else { setCutout(what.index); setCorner(null); }
    },
    move: (at: Vec2) => {
      const holding = grip.current;
      if (!holding) return;
      const point = snap(at);
      if (holding.kind === 'corner') show(moveCorner(holding.start, holding.index, point));
      else show({ ...holding.start, cutouts: holding.start.cutouts.map((item, i) => i === holding.index ? moveCutout(item, [point[0] - holding.from[0], point[1] - holding.from[1]]) : item) });
    },
    release: () => {
      const next = held.current;
      if (!grip.current || !next) { grip.current = null; return; }
      grip.current = null;
      if (JSON.stringify(next) !== JSON.stringify(outlineDraft(pcb))) void store(next); else show(null);
    },
    /** A radius for one corner, or for all of them (`index` null). */
    round: (index: number | null, radius: number) => void store(roundCorner(outlineDraft(pcb), index, radius)),
    placeCorner: (index: number, at: Vec2) => void store(moveCorner(outlineDraft(pcb), index, at)),
    removeCorner: (index: number) => { try { const next = removeCorner(outlineDraft(pcb), index); setCorner(null); void store(next); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } },
    /** The plain rectangle of the board's box again, its cutouts kept. */
    rectangle: () => { const now = outlineDraft(pcb); setCorner(null); void store({ points: [[0, 0], [pcb.width, 0], [pcb.width, pcb.height], [0, pcb.height]], radii: [0, 0, 0, 0], cutouts: now.cutouts }); },
    setCutout: (index: number, next: PcbCutout) => { const now = outlineDraft(pcb); void store({ ...now, cutouts: now.cutouts.map((item, i) => i === index ? next : item) }); },
    addCutout: (next: PcbCutout) => { const now = outlineDraft(pcb); void store({ ...now, cutouts: [...now.cutouts, next] }).then((done) => { if (done) { setCutout(now.cutouts.length); setCorner(null); } }); },
    removeCutout: (index: number) => { const now = outlineDraft(pcb); setCutout(null); void store({ ...now, cutouts: now.cutouts.filter((_, i) => i !== index) }); },
    /** Drawing a new outline, or a cutout, by its corners: a click each, Enter or a click on the first to close it. */
    startDrawing: (target: 'outline' | 'cutout') => { setError(''); setCorner(null); setCutout(null); setDrawing({ target, points: [] }); },
    hoverAt: (at: Vec2) => setHover(snap(at)),
    click: (at: Vec2) => {
      if (!drawing) return;
      const point = snap(at), first = drawing.points[0];
      if (first && drawing.points.length >= 3 && Math.hypot(point[0] - first[0], point[1] - first[1]) < .3) { finishDrawing(); return; }
      if (drawing.points.some((item) => item[0] === point[0] && item[1] === point[1])) return;
      setDrawing({ ...drawing, points: [...drawing.points, point] });
    },
    back: () => { if (drawing) setDrawing({ ...drawing, points: drawing.points.slice(0, -1) }); },
    finish: () => finishDrawing(),
    cancel: () => { setDrawing(null); grip.current = null; show(null); setCorner(null); setCutout(null); setHover(null); },
    /** Delete takes the selected corner or cutout away. */
    removeSelected: (): boolean => {
      if (corner !== null) { try { const next = removeCorner(outlineDraft(pcb), corner); setCorner(null); void store(next); } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); } return true; }
      if (cutout !== null) { const now = outlineDraft(pcb); setCutout(null); void store({ ...now, cutouts: now.cutouts.filter((_, i) => i !== cutout) }); return true; }
      return false;
    },
  };

  function finishDrawing() {
    if (!drawing) return;
    if (drawing.points.length < 3) { setError('Click at least three corners, then Enter.'); return; }
    const now = outlineDraft(pcb), points = drawing.points;
    setDrawing(null);
    if (drawing.target === 'cutout') void store({ ...now, cutouts: [...now.cutouts, { kind: 'polygon', points }] }).then((done) => { if (done) setCutout(now.cutouts.length); });
    else void store({ points, radii: points.map(() => 0), cutouts: now.cutouts });
  }
}
export type BoardOutlineController = ReturnType<typeof useBoardOutline>;
