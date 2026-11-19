import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { DrawingItem, FlatView } from '@core/drawing/setup';
import type { Vec2 } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { useSheetView, type SheetPlace } from '@/ui/useSheetView';
import { alongFor, annotationOf, draggedItem, farEnd, groupMarks, meet, offsetFor, pickAt, previewMarks, snapsOf, toSheet, viewAt, type Drawn, type Pick, type Tool } from './drawingModel';
import { MarkGroup } from './SheetMarks';

/**
 * The sheet of a drawing to look at and work on (brief 211): panned with the wheel pressed (or the left button on the
 * paper), zoomed with the wheel; with Select a thing is picked and dragged — a dimension's line, a call-out's text, a
 * view —; with a tool, dimensions, notes and lines are put where the pointer snaps to the part. Every change is one
 * command, kept in the drawing's own history.
 */

/** Where each drawing's sheet was left, by part. */
const places = new Map<string, SheetPlace>();
/** How close the pointer has to come to snap, screen pixels. */
const SNAP_PX = 8;

type Placing = { item: DrawingItem } | null;
type Step =
  | { tool: 'dimension'; first: { view: FlatView; p: Vec2 } }
  | { tool: 'angle'; view: FlatView; line: { a: Vec2; b: Vec2 } }
  | { tool: 'leader'; target: { view: FlatView; p: Vec2 } | { at: Vec2 } }
  | { tool: 'line' | 'rect' | 'circle'; start: Vec2 }
  | null;
type Writing = { at: Vec2; leader?: { view: FlatView; p: Vec2 } | { at: Vec2 }; text: string } | null;

interface Drag {
  owner: string;
  start: Vec2;
  now: Vec2;
}

export interface CanvasProps {
  moduleId: string;
  drawn: Drawn;
  tool: Tool;
  selected: string | null;
  select(owner: string | null): void;
  /** Says what the pointer is over: the view and the point in its plane, or the sheet. */
  onPointer(at: { sheet: Vec2; view?: string; p?: Vec2; snap?: string } | null): void;
  /** Asked to frame the whole sheet: changes when the paper does, or when the person asks. */
  fitKey: string;
}

export function DrawingCanvas({ moduleId, drawn, tool, selected, select, onPointer, fitKey }: CanvasProps) {
  const H = drawn.height;
  const remembered = places.get(moduleId) ?? { x: 0, y: 0, k: 2 };
  places.set(moduleId, remembered);
  const sv = useSheetView(remembered, { min: 0.4, max: 60 });
  const groups = useMemo(() => groupMarks(drawn.marks), [drawn]);
  const snaps = useMemo(() => snapsOf(drawn.curves), [drawn]);
  const dangling = useMemo(() => new Set(drawn.data.items.filter((i) => i.dangling).map((i) => `item:${i.item.id}`)), [drawn]);
  const [pointer, setPointer] = useState<Vec2 | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [step, setStep] = useState<Step>(null);
  const [placing, setPlacing] = useState<Placing>(null);
  const [writing, setWriting] = useState<Writing>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const toast = useApp((s) => s.toast);
  const host = useRef<HTMLDivElement>(null);
  const writer = useRef<HTMLTextAreaElement>(null);
  // The note being written takes the keys as soon as it is there.
  useEffect(() => {
    if (!writing) return;
    const id = requestAnimationFrame(() => writer.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [!!writing]);

  // The whole sheet in view when the drawing opens, and when the paper changes or the person asks.
  useEffect(() => {
    const id = requestAnimationFrame(() => sv.fit(drawn.width, drawn.height, { left: 20, right: 20, top: 20, bottom: 20 }));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  // A tool's half-made thing goes when the tool changes.
  useEffect(() => {
    setStep(null);
    setPlacing(null);
    setWriting(null);
    setPick(null);
  }, [tool]);

  // Escape puts away what is being made, step by step.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (!step && !placing && !writing && !drag)) return;
      e.stopPropagation();
      setStep(null);
      setPlacing(null);
      setWriting(null);
      setDrag(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [step, placing, writing, drag]);

  const sheetOf = (e: { clientX: number; clientY: number }): Vec2 => {
    const [x, y] = sv.toSheet(e.clientX, e.clientY);
    return [x, H - y];
  };
  const tolerance = (factor: number) => SNAP_PX / sv.view.k / factor;
  const viewById = (id: string) => drawn.data.views.find((v) => v.id === id);

  /** The item being placed, following the pointer. */
  const follow = (item: DrawingItem, s: Vec2): DrawingItem => {
    if (!('view' in item)) return item;
    const view = viewById(item.view);
    if (!view) return item;
    const p: Vec2 = [view.corner[0] + (s[0] - view.at[0]) / view.factor, view.corner[1] + (s[1] - view.at[1]) / view.factor];
    if (item.kind === 'distance') {
      const along = item.along === 'aligned' && pick?.kind === 'line' ? 'aligned' : alongFor(item.a, item.b, p);
      return { ...item, along, offset: offsetFor(view, item.a, item.b, along, s) };
    }
    if (item.kind === 'diameter' || item.kind === 'radius') {
      const c = toSheet(view, item.c);
      return { ...item, leader: [s[0] - c[0], s[1] - c[1]] };
    }
    if (item.kind === 'angle') return draggedItem(item, [0, 0], view, s);
    return item;
  };

  const commit = (item: Record<string, unknown>) => void dispatch({ type: 'drawing.item', id: moduleId, item }).then((r) => r === null || r === undefined || select(null));

  /** A point of the sheet a line or a note is put on: a point of the part when one is near, else the sheet's 0.5 mm grid. */
  const sheetPoint = (s: Vec2, hit: ReturnType<typeof viewAt>): Vec2 => {
    if (pick?.kind === 'point' && hit) return toSheet(hit.view, pick.p);
    return [Math.round(s[0] * 2) / 2, Math.round(s[1] * 2) / 2];
  };

  const toolClick = (s: Vec2) => {
    const hit = viewAt(drawn.data, s);
    if (placing) {
      commit(follow(placing.item, s) as unknown as Record<string, unknown>);
      setPlacing(null);
      setStep(null);
      return;
    }
    switch (tool) {
      case 'dimension': {
        if (!pick || !hit) return;
        if (step?.tool === 'dimension') {
          if (pick.kind !== 'point' || pick.view !== step.first.view) return setStep(pick.kind === 'point' ? { tool: 'dimension', first: { view: pick.view, p: pick.p } } : null);
          if (Math.hypot(pick.p[0] - step.first.p[0], pick.p[1] - step.first.p[1]) < 1e-6) return;
          setPlacing({ item: follow({ id: '', kind: 'distance', view: pick.view, a: step.first.p, b: pick.p, along: 'x', offset: 10 }, s) });
          return;
        }
        if (pick.kind === 'point') return setStep({ tool: 'dimension', first: { view: pick.view, p: pick.p } });
        if (pick.kind === 'circle') return setPlacing({ item: follow({ id: '', kind: pick.full ? 'diameter' : 'radius', view: pick.view, c: pick.c, r: pick.r, leader: [10, 10] }, s) });
        const flat = Math.abs(pick.a[1] - pick.b[1]) < 1e-6 ? 'x' : Math.abs(pick.a[0] - pick.b[0]) < 1e-6 ? 'y' : 'aligned';
        setPlacing({ item: follow({ id: '', kind: 'distance', view: pick.view, a: pick.a, b: pick.b, along: flat, offset: 10 }, s) });
        return;
      }
      case 'angle': {
        if (pick?.kind !== 'line') return;
        if (step?.tool !== 'angle' || step.view !== pick.view) return setStep({ tool: 'angle', view: pick.view, line: { a: pick.a, b: pick.b } });
        const vertex = meet(step.line, pick);
        if (!vertex) return toast('info', 'Those two lines are parallel: an angle needs two lines that meet.');
        setPlacing({ item: follow({ id: '', kind: 'angle', view: pick.view, vertex, a: farEnd(step.line, vertex), b: farEnd(pick, vertex), radius: 14 }, s) });
        return;
      }
      case 'centre':
        if (pick?.kind === 'circle') commit({ kind: 'centre', view: pick.view, c: pick.c, r: pick.r });
        return;
      case 'note':
        return setWriting({ at: sheetPoint(s, null), text: '' });
      case 'leader':
        if (step?.tool === 'leader') return setWriting({ at: [Math.round(s[0] * 2) / 2, Math.round(s[1] * 2) / 2], leader: step.target, text: '' });
        return setStep({ tool: 'leader', target: pick?.kind === 'point' && hit ? { view: pick.view, p: pick.p } : { at: s } });
      case 'line':
      case 'rect':
      case 'circle': {
        const at = sheetPoint(s, hit);
        if (step?.tool !== tool) return setStep({ tool, start: at });
        const start = step.start;
        if (Math.hypot(at[0] - start[0], at[1] - start[1]) < 0.5) return;
        commit(tool === 'circle' ? { kind: 'circle', c: start, r: Math.hypot(at[0] - start[0], at[1] - start[1]) } : { kind: tool, a: start, b: at });
        setStep(null);
        return;
      }
    }
  };

  const ownerAt = (target: EventTarget | null): string | null => {
    const g = (target as Element | null)?.closest?.('[data-owner]');
    const owner = g?.getAttribute('data-owner') ?? null;
    return owner && owner !== 'sheet' ? owner : null;
  };

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const s = sheetOf(e);
    if (tool !== 'select') {
      // A press of a tool moves no focus: the note it may open keeps it.
      e.preventDefault();
      return toolClick(s);
    }
    const owner = ownerAt(e.target);
    if (!owner) {
      select(null);
      return sv.beginPan(e);
    }
    select(owner);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a pointer that cannot be captured still drags while it is over the sheet */ }
    setDrag({ owner, start: s, now: s });
  };

  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (sv.movePan(e)) return;
    const s = sheetOf(e);
    setPointer(s);
    if (drag) return setDrag({ ...drag, now: s });
    const hit = viewAt(drawn.data, s);
    const found = hit ? pickAt(hit, snaps, tolerance(hit.view.factor), tool === 'centre' ? 'circle' : 'point') : null;
    setPick(found);
    if (tool === 'select') setHover(ownerAt(e.target));
    onPointer({ sheet: s, ...(hit ? { view: hit.view.id, p: [hit.p[0] - hit.view.corner[0], hit.p[1] - hit.view.corner[1]] as Vec2 } : {}), ...(found?.kind === 'point' ? { snap: found.snap } : found ? { snap: found.kind } : {}) });
    if (placing) setPlacing({ item: follow(placing.item, s) });
  };

  const onUp = () => {
    sv.endPan();
    if (!drag) return;
    const delta: Vec2 = [drag.now[0] - drag.start[0], drag.now[1] - drag.start[1]];
    setDrag(null);
    if (Math.hypot(...delta) < 0.3) return;
    const { owner } = drag;
    if (owner.startsWith('item:')) {
      const item = drawn.data.items.find((i) => i.item.id === owner.slice(5))?.item;
      if (!item) return;
      const view = 'view' in item ? viewById(item.view) : undefined;
      void dispatch({ type: 'drawing.item', id: moduleId, item: draggedItem(item, delta, view, drag.now) });
    } else if (owner.startsWith('auto:')) {
      const key = owner.slice(5);
      const a = annotationOf(drawn.data, key);
      if (!a) return;
      const from = a.kind === 'ordinates' || a.kind === 'size' ? (a.moved ?? [0, 0]) : (a.elbow ?? [0, 0]);
      void dispatch({ type: 'drawing.annotation', id: moduleId, key, moved: [from[0] + delta[0], from[1] + delta[1]] });
    } else if (owner.startsWith('view:')) {
      const id = owner.slice(5);
      // The projected views keep in line with the main view: the main view takes them along, the plan moves up and down, the side across.
      const moved = id === 'main' ? ['main', 'plan', 'side', 'section'] : [id];
      const d: Vec2 = id === 'plan' ? [0, delta[1]] : id === 'side' ? [delta[0], 0] : delta;
      const at: Record<string, Vec2> = Object.fromEntries(drawn.data.views.filter((v) => moved.includes(v.id)).map((v) => [v.id, [Math.round((v.at[0] + d[0]) * 10) / 10, Math.round((v.at[1] + d[1]) * 10) / 10] as Vec2]));
      void dispatch({ type: 'drawing.sheet', id: moduleId, at });
    }
  };

  const shiftOf = (owner: string): Vec2 | undefined => {
    if (!drag) return undefined;
    const d: Vec2 = [drag.now[0] - drag.start[0], drag.now[1] - drag.start[1]];
    if (drag.owner === owner) return drag.owner === 'view:plan' ? [0, d[1]] : drag.owner === 'view:side' ? [d[0], 0] : d;
    if (drag.owner === 'view:main' && ['view:plan', 'view:side', 'view:section'].includes(owner)) return d;
    return undefined;
  };

  // What a tool shows before it is used: the point or the circle it would take.
  const preview = useMemo(() => (placing ? previewMarks(placing.item, drawn) : []), [placing, drawn]);
  const marker = (() => {
    if (tool === 'select' || !pick) return null;
    const view = viewById(pick.view);
    if (!view) return null;
    if (pick.kind === 'point') {
      const p = toSheet(view, pick.p);
      return <rect className="dw-snap" x={p[0] - 0.9} y={H - p[1] - 0.9} width={1.8} height={1.8} />;
    }
    if (pick.kind === 'circle') {
      const c = toSheet(view, pick.c);
      return <circle className="dw-snap-shape" cx={c[0]} cy={H - c[1]} r={pick.r * view.factor} />;
    }
    const [a, b] = [toSheet(view, pick.a), toSheet(view, pick.b)];
    return <line className="dw-snap-shape" x1={a[0]} y1={H - a[1]} x2={b[0]} y2={H - b[1]} />;
  })();
  const firstMark = (() => {
    if (step?.tool === 'dimension') {
      const view = viewById(step.first.view);
      if (!view) return null;
      const p = toSheet(view, step.first.p);
      return <circle className="dw-first" cx={p[0]} cy={H - p[1]} r={1.1} />;
    }
    if (step?.tool === 'angle') {
      const view = viewById(step.view);
      if (!view) return null;
      const [a, b] = [toSheet(view, step.line.a), toSheet(view, step.line.b)];
      return <line className="dw-first-line" x1={a[0]} y1={H - a[1]} x2={b[0]} y2={H - b[1]} />;
    }
    if ((step?.tool === 'line' || step?.tool === 'rect' || step?.tool === 'circle') && pointer) {
      const [a, b] = [step.start, pointer];
      if (step.tool === 'line') return <line className="dw-rubber" x1={a[0]} y1={H - a[1]} x2={b[0]} y2={H - b[1]} />;
      if (step.tool === 'rect') return <rect className="dw-rubber" x={Math.min(a[0], b[0])} y={H - Math.max(a[1], b[1])} width={Math.abs(b[0] - a[0])} height={Math.abs(b[1] - a[1])} />;
      return <circle className="dw-rubber" cx={a[0]} cy={H - a[1]} r={Math.hypot(b[0] - a[0], b[1] - a[1])} />;
    }
    if (step?.tool === 'leader' && pointer) {
      const view = 'view' in step.target ? viewById(step.target.view) : undefined;
      const t = 'view' in step.target ? (view ? toSheet(view, step.target.p) : null) : step.target.at;
      return t ? <line className="dw-rubber" x1={t[0]} y1={H - t[1]} x2={pointer[0]} y2={H - pointer[1]} /> : null;
    }
    return null;
  })();

  const k = sv.view.k;
  return (
    <div ref={host} className={`dw-canvas tool-${tool}`}>
      <svg
        ref={sv.ref}
        onWheel={sv.onWheel}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => {
          setPick(null);
          setHover(null);
          onPointer(null);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={sv.transform}>
          <rect className="dw-paper" width={drawn.width} height={drawn.height} />
          {/* A view is picked by its area, behind everything drawn on it. */}
          {tool === 'select' &&
            drawn.data.views
              .map((v) => <rect key={v.id} data-owner={`view:${v.id}`} className="dw-viewbox" x={v.at[0]} y={H - v.at[1] - v.size[1] * v.factor} width={v.size[0] * v.factor} height={v.size[1] * v.factor} transform={shiftOf(`view:${v.id}`) ? `translate(${shiftOf(`view:${v.id}`)![0]} ${-shiftOf(`view:${v.id}`)![1]})` : undefined} />)}
          {[...groups.entries()].map(([owner, marks]) => (
            <MarkGroup key={owner} owner={owner} marks={marks} height={H} pickable={owner !== 'sheet'} state={selected === owner ? 'selected' : hover === owner ? 'hover' : dangling.has(owner) ? 'dangling' : undefined} shift={shiftOf(owner)} />
          ))}
          {preview.length > 0 && <MarkGroup owner="preview" marks={preview} height={H} pickable={false} state="selected" />}
          {firstMark}
          {marker}
        </g>
      </svg>
      {writing && (
        <textarea
          ref={writer}
          className="dw-writing"
          rows={Math.max(1, writing.text.split('\n').length)}
          placeholder="Write the note — Enter to place it, Shift+Enter for a new line"
          style={{ left: sv.view.x + writing.at[0] * k, top: sv.view.y + (H - writing.at[1]) * k - 3.5 * k, fontSize: Math.max(11, 3.5 * k * 0.9) }}
          value={writing.text}
          onChange={(e) => setWriting({ ...writing, text: e.target.value })}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (writing.text.trim()) commit({ kind: 'note', at: writing.at, text: writing.text.trim(), ...(writing.leader ? { leader: writing.leader } : {}) });
              setWriting(null);
              setStep(null);
            }
            if (e.key === 'Escape') {
              setWriting(null);
              setStep(null);
            }
          }}
          onBlur={() => setWriting(null)}
        />
      )}
    </div>
  );
}
